/* =========================================================
   importer.js: the "Your Chess.com games" panel.
   Username form → list of months → list of games → pick one.

   It uses chesscom.js for the data and tells the app which game was picked
   through a callback (onGameSelected). It knows nothing about the board.
   ========================================================= */

import { ChessComError, cleanUsername, clearMemoryCache, fetchArchives, fetchMonth, summarizeGame } from "./chesscom.js";

const PAGE_SIZE = 50; // long lists are shown 50 games at a time, so the page stays fast
const FORMATS = ["all", "bullet", "blitz", "rapid", "daily"];
const STORAGE_KEY = "chess-analysis:username";

const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

export function setupImporter({ onGameSelected }) {
  const form = document.getElementById("import-form");
  if (!form) return { forget() {} };

  const ui = {
    form,
    input: document.getElementById("username"),
    submit: form.querySelector('button[type="submit"]'),
    error: document.getElementById("import-error"),
    results: document.getElementById("import-results"),
    month: document.getElementById("month-select"),
    filters: document.getElementById("format-filters"),
    refresh: document.getElementById("refresh-games"),
    status: document.getElementById("import-status"),
    list: document.getElementById("game-list"),
    more: document.getElementById("show-more"),
  };

  // Everything the importer knows, in one place (same idea as the app's state).
  const state = {
    username: "",
    archives: [],
    archive: null,
    games: [], // summaries of the playable games of the chosen month
    skipped: 0, // variant games (Chess960...) that chess.js cannot replay
    format: "all",
    shown: PAGE_SIZE,
    selectedId: null,
    busy: false,
  };

  /* ---------- Loading ---------- */

  async function loadPlayer(rawUsername) {
    let username;
    try {
      username = cleanUsername(rawUsername);
    } catch (error) {
      return showError(error.message);
    }

    setBusy(true, "Looking up the player…");
    try {
      const archives = await fetchArchives(username);
      state.username = username;
      state.archives = archives;
      remember(username);
      updateUrl(username);

      if (!archives.length) {
        ui.results.hidden = false;
        fillMonths();
        state.games = [];
        renderList();
        setStatus(`${username} has no public games on Chess.com yet.`);
        return;
      }
      ui.results.hidden = false;
      fillMonths();
      await loadMonth(archives[0]);
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function loadMonth(archive, { refresh = false } = {}) {
    setBusy(true, `Loading the games of ${monthName(archive)}…`);
    try {
      const raw = await fetchMonth(archive, { refresh });
      const all = raw.map((game) => summarizeGame(game, state.username));

      state.archive = archive;
      state.games = all.filter((game) => game.rules === "chess").reverse(); // newest first
      state.skipped = all.length - state.games.length;
      state.shown = PAGE_SIZE;
      ui.month.value = archive.url;
      renderList();
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- Showing ---------- */

  function fillMonths() {
    ui.month.replaceChildren(
      ...state.archives.map((archive) => new Option(monthName(archive), archive.url)),
    );
    ui.month.disabled = !state.archives.length;
  }

  function renderFilters() {
    const counts = { all: state.games.length };
    for (const game of state.games) counts[game.timeClass] = (counts[game.timeClass] || 0) + 1;

    ui.filters.replaceChildren(
      ...FORMATS.map((format) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "filter-button";
        button.dataset.format = format;
        button.setAttribute("aria-pressed", String(format === state.format));
        button.textContent = `${format === "all" ? "All" : capitalize(format)} ${counts[format] || 0}`;
        button.disabled = format !== "all" && !counts[format];
        return button;
      }),
    );
  }

  function renderList() {
    renderFilters();
    const visible = state.games.filter((game) => state.format === "all" || game.timeClass === state.format);
    const page = visible.slice(0, state.shown);

    ui.list.replaceChildren(...page.map(gameRow));
    ui.more.hidden = visible.length <= state.shown;
    ui.more.textContent = `Show ${Math.min(PAGE_SIZE, visible.length - state.shown)} more games`;

    if (!state.archive) return;
    let text = `${visible.length} ${visible.length === 1 ? "game" : "games"} in ${monthName(state.archive)}.`;
    if (!visible.length) text = `No ${state.format === "all" ? "" : `${state.format} `}games in ${monthName(state.archive)}.`;
    if (state.skipped) text += ` ${state.skipped} variant ${state.skipped === 1 ? "game" : "games"} (such as Chess960) not shown.`;
    setStatus(text);
  }

  // One row in the list: a button showing result, opponent, date, format and opening.
  function gameRow(game) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "game-row";
    button.dataset.id = game.id;
    if (game.id === state.selectedId) button.setAttribute("aria-current", "true");

    const outcomeText = { win: "Won", loss: "Lost", draw: "Draw", other: "Ended" }[game.outcome];
    button.innerHTML = `
      <span class="game-outcome is-${game.outcome}" aria-hidden="true">${outcomeText.charAt(0)}</span>
      <span class="game-main">
        <span class="game-opponent"></span>
        <span class="game-opening"></span>
      </span>
      <span class="game-meta">
        <span class="game-date"></span>
        <span class="game-format"></span>
      </span>`;

    // Usernames and openings come from Chess.com, so they are inserted as text, never as HTML.
    const opponent = `${game.opponent.username} (${game.opponent.rating})`;
    button.querySelector(".game-opponent").textContent = `vs ${opponent}`;
    button.querySelector(".game-opening").textContent = game.opening || "Opening unknown";
    button.querySelector(".game-date").textContent = dateFormat.format(game.endTime);
    button.querySelector(".game-format").textContent = `${capitalize(game.timeClass)} · ${game.timeControl}`;
    button.setAttribute(
      "aria-label",
      `${outcomeText} with ${game.userColor} against ${opponent}, ${dateFormat.format(game.endTime)}, ` +
        `${game.timeClass} ${game.timeControl}${game.opening ? `, ${game.opening}` : ""}`,
    );

    const swatch = document.createElement("span");
    swatch.className = `player-swatch is-${game.userColor}`;
    swatch.setAttribute("aria-hidden", "true");
    button.prepend(swatch);

    item.append(button);
    return item;
  }

  /* ---------- Small helpers ---------- */

  function setBusy(busy, message) {
    state.busy = busy;
    ui.submit.disabled = busy;
    ui.refresh.disabled = busy;
    ui.month.disabled = busy || !state.archives.length;
    ui.form.setAttribute("aria-busy", String(busy));
    if (busy) {
      hideError();
      setStatus(message);
    }
  }

  function setStatus(text) {
    ui.status.textContent = text;
  }

  // Errors appear right under the field, and the field gets the focus so it can be corrected.
  function showError(message) {
    ui.error.textContent = message;
    ui.error.hidden = false;
    ui.input.setAttribute("aria-invalid", "true");
    ui.input.focus();
  }

  function hideError() {
    ui.error.hidden = true;
    ui.input.removeAttribute("aria-invalid");
  }

  function handleError(error) {
    if (!(error instanceof ChessComError)) console.error(error);
    const message = error instanceof ChessComError ? error.message : "Something went wrong while loading the games. Try again.";
    if (error.kind === "not-found" || error.kind === "invalid" || !state.username) {
      ui.results.hidden = !state.username;
      showError(message);
      if (state.archive) renderList(); // the previous player's list stays, with its normal status line
    } else {
      setStatus(message);
    }
  }

  function monthName(archive) {
    return monthFormat.format(new Date(Date.UTC(archive.year, archive.month - 1, 1)));
  }

  function capitalize(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // The last username is remembered in this browser only, as a convenience.
  // localStorage can be blocked (private mode), so every use is wrapped in try/catch.
  function remember(username) {
    try {
      localStorage.setItem(STORAGE_KEY, username);
    } catch {
      /* not important if it fails */
    }
  }

  function recall() {
    try {
      return localStorage.getItem(STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }

  // ?user=name in the address bar, so a link can open someone's games directly.
  function updateUrl(username) {
    const url = new URL(window.location.href);
    url.searchParams.set("user", username);
    history.replaceState(null, "", url);
  }

  /* ---------- Events ---------- */

  ui.form.addEventListener("submit", (event) => {
    event.preventDefault(); // stay on the page instead of sending the form
    if (!state.busy) loadPlayer(ui.input.value);
  });

  ui.input.addEventListener("input", hideError);

  ui.month.addEventListener("change", () => {
    const archive = state.archives.find((a) => a.url === ui.month.value);
    if (archive) loadMonth(archive);
  });

  ui.refresh.addEventListener("click", async () => {
    if (!state.username || state.busy) return;
    // Checking again for new months as well as new games in the newest month.
    setBusy(true, "Checking Chess.com for new games…");
    try {
      state.archives = await fetchArchives(state.username);
      fillMonths();
    } catch (error) {
      handleError(error);
      setBusy(false);
      return;
    }
    setBusy(false);
    await loadMonth(state.archives[0], { refresh: true });
  });

  ui.filters.addEventListener("click", (event) => {
    const button = event.target.closest(".filter-button");
    if (!button || button.disabled) return;
    state.format = button.dataset.format;
    state.shown = PAGE_SIZE;
    renderList();
  });

  ui.more.addEventListener("click", () => {
    state.shown += PAGE_SIZE;
    renderList();
  });

  ui.list.addEventListener("click", (event) => {
    const button = event.target.closest(".game-row");
    if (!button) return;
    const game = state.games.find((g) => g.id === button.dataset.id);
    if (!game) return;

    state.selectedId = game.id;
    ui.list.querySelectorAll(".game-row").forEach((row) => {
      if (row === button) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
    onGameSelected(game);
  });

  /* ---------- Start ---------- */
  // A link with ?user=name loads that player at once; otherwise the last username is filled in.
  const fromUrl = new URL(window.location.href).searchParams.get("user");
  if (fromUrl) {
    ui.input.value = fromUrl;
    loadPlayer(fromUrl);
  } else {
    ui.input.value = recall();
  }

  /* "Forget my data": removes the saved username, the downloaded games in memory,
     the game list and ?user= from the address bar. */
  function forget() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nothing was saved */
    }
    clearMemoryCache();
    Object.assign(state, { username: "", archives: [], archive: null, games: [], skipped: 0, selectedId: null });
    ui.input.value = "";
    ui.list.replaceChildren();
    ui.month.replaceChildren();
    ui.results.hidden = true;
    hideError();
    setStatus("");

    const url = new URL(window.location.href);
    url.searchParams.delete("user");
    history.replaceState(null, "", url);
  }

  return { forget };
}
