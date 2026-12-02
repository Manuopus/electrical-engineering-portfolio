/* =========================================================
   chesscom.js: talking to the Chess.com Published Data API.

   This file only fetches and prepares data. It never touches the page,
   so it is easy to test and could be reused anywhere.

   How the API works (https://www.chess.com/news/view/published-data-api):
     1. /pub/player/{username}/games/archives
          → a list of URLs, one per month in which the player played
     2. /pub/player/{username}/games/{YYYY}/{MM}
          → all games of that month as JSON, each with its PGN
   Everything is public data: no login, no password, no API key.
   ========================================================= */

const API = "https://api.chess.com/pub";

/* An Error with a "kind", so the page can react differently to
   "user not found", "too many requests" and "no internet". */
export class ChessComError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind;
  }
}

/* Chess.com usernames are 3–25 characters: letters, digits, _ and -.
   Checking this first saves a request that could only fail. */
export function cleanUsername(input) {
  const username = input.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,25}$/.test(username)) {
    throw new ChessComError(
      "Enter a Chess.com username: 3 to 25 letters, digits, _ or -.",
      "invalid",
    );
  }
  return username;
}

/* ---------- Requests ---------- */

/* Months that are over never change, so the browser may keep them in its cache
   ("force-cache"): opening the same month again downloads nothing.
   The current month still gets new games, so we always ask Chess.com whether it
   changed ("no-cache" means: check with the server before using the cached copy).
   A second, in-memory cache avoids even asking twice during one visit. */
const memoryCache = new Map();

async function getJson(url, cacheMode) {
  let response;
  try {
    response = await fetch(url, { cache: cacheMode, headers: { Accept: "application/json" } });
  } catch {
    // fetch only throws when there is no answer at all (offline, blocked, DNS...)
    throw new ChessComError("Chess.com could not be reached. Check your internet connection and try again.", "network");
  }

  if (response.status === 404) {
    throw new ChessComError("No Chess.com player with that username was found. Check the spelling.", "not-found");
  }
  if (response.status === 410) {
    throw new ChessComError("Chess.com has no data for this player any more (the account may be closed).", "gone");
  }
  if (response.status === 429) {
    throw new ChessComError("Chess.com received too many requests. Wait a minute, then try again.", "rate-limit");
  }
  if (!response.ok) {
    throw new ChessComError(`Chess.com answered with error ${response.status}. Try again later.`, "server");
  }
  return response.json();
}

/* Returns the months with games, newest first:
   [{ year: 2026, month: 12, url: "https://api.chess.com/pub/player/.../games/2026/12" }, ...] */
export async function fetchArchives(username) {
  const data = await getJson(`${API}/player/${username}/games/archives`, "no-cache");
  return (data.archives || [])
    .map((url) => {
      const [year, month] = url.split("/").slice(-2).map(Number);
      return { year, month, url };
    })
    .reverse();
}

// Empties the in-memory copy of downloaded months ("Forget my data").
// The browser's own cache cannot be emptied from a web page; only the browser can do that.
export function clearMemoryCache() {
  memoryCache.clear();
}

// Is this archive the month we are in now? (Chess.com uses UTC dates.)
function isCurrentMonth(archive) {
  const now = new Date();
  return archive.year === now.getUTCFullYear() && archive.month === now.getUTCMonth() + 1;
}

/* Returns the raw games of one month. refresh: true asks Chess.com for
   new games even if this month is already in memory (the "Check for new games" button). */
export async function fetchMonth(archive, { refresh = false } = {}) {
  const current = isCurrentMonth(archive);
  if (!refresh && memoryCache.has(archive.url)) return memoryCache.get(archive.url);

  const data = await getJson(archive.url, current ? "no-cache" : "force-cache");
  const games = data.games || [];
  memoryCache.set(archive.url, games);
  return games;
}

/* ---------- Preparing a game for the page ---------- */

// Chess.com's result codes, grouped into the three outcomes that matter here.
const DRAW_RESULTS = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);

/* "Modern-Defense-with-1-d4-2.Nf3-Bg7"              → "Modern Defense"
   "English-Opening-Agincourt-Defense...5.Bb2-Nc6"   → "English Opening Agincourt Defense"
   Chess.com puts the opening in a URL. The words before the first move
   number are the name; the rest are the moves. A move can also be glued
   to the last word ("Defense...5.Bb2"), so a word is cut where "..." or a
   digit starts. */
export function openingFromUrl(url) {
  if (!url) return "";
  const slug = decodeURIComponent(url.split("/openings/")[1] || "");
  const words = [];
  for (const word of slug.split("-")) {
    const movesStart = word.search(/\.\.\.|\d/);
    if (movesStart === 0) break; // "1", "2.Nf3", "3...e6" start the move part
    if (movesStart > 0) {
      words.push(word.slice(0, movesStart)); // "Defense...5.Bb2" → "Defense"
      break;
    }
    words.push(word);
  }
  while (["with", "and", "the"].includes(words.at(-1))) words.pop();
  return words.join(" ");
}

/* "180" → "3 min", "180+2" → "3 min + 2 s", "1/86400" → "1 day per move" */
export function formatTimeControl(value) {
  if (!value || value === "-") return "–";
  if (value.includes("/")) {
    const seconds = Number(value.split("/")[1]);
    const days = Math.round(seconds / 86400);
    return `${days} ${days === 1 ? "day" : "days"} per move`;
  }
  const [base, increment] = value.split("+").map(Number);
  const baseText = base >= 60 ? `${Math.round(base / 60)} min` : `${base} s`;
  return increment ? `${baseText} + ${increment} s` : baseText;
}

/* Turns one raw Chess.com game into what the game list needs, seen from the
   player whose username was entered: their colour, the opponent, win/loss/draw. */
export function summarizeGame(raw, username) {
  const userIsWhite = raw.white.username.toLowerCase() === username;
  const user = userIsWhite ? raw.white : raw.black;
  const opponent = userIsWhite ? raw.black : raw.white;

  let outcome = "draw";
  if (user.result === "win") outcome = "win";
  else if (opponent.result === "win") outcome = "loss";
  else if (!DRAW_RESULTS.has(user.result)) outcome = "other";

  return {
    id: raw.uuid || raw.url,
    username, // whose games these are: the statistics are about this player (Phase 6)
    url: raw.url,
    pgn: raw.pgn,
    rules: raw.rules, // "chess" for normal games; "chess960", "bughouse"... for variants
    timeClass: raw.time_class, // "bullet", "blitz", "rapid" or "daily"
    timeControl: formatTimeControl(raw.time_control),
    endTime: new Date(raw.end_time * 1000),
    rated: raw.rated,
    userColor: userIsWhite ? "white" : "black",
    userRating: user.rating,
    opponent: { username: opponent.username, rating: opponent.rating },
    outcome,
    opening: openingFromUrl(raw.eco),
  };
}
