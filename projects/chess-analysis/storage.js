/* =========================================================
   storage.js: saving analysed games in this browser (Phase 6).

   OFF by default. Only when the visitor switches "Remember analysed
   games" on is anything written. Everything stays in localStorage:
   a small key-value store inside the browser, separate for every
   website, never sent anywhere. "Forget my data" deletes it.

   localStorage only stores text, so the games are turned into JSON
   (JSON.stringify) when saving and back (JSON.parse) when loading.
   It can be full or blocked (private windows), so every access is
   wrapped in try/catch and the app keeps working without it.
   ========================================================= */

const GAMES_KEY = "chess-analysis:saved-games";
const ENABLED_KEY = "chess-analysis:save-enabled";
export const LIMIT = 100; // the oldest games are dropped beyond this (one game is about 5–10 KB)

export function isSavingEnabled() {
  try {
    return localStorage.getItem(ENABLED_KEY) === "yes";
  } catch {
    return false;
  }
}

export function setSavingEnabled(enabled) {
  try {
    if (enabled) localStorage.setItem(ENABLED_KEY, "yes");
    else localStorage.removeItem(ENABLED_KEY);
    return true;
  } catch {
    return false; // storage blocked: saving stays off
  }
}

// All saved games, newest first. Broken or missing data gives an empty list.
export function loadGames() {
  try {
    const games = JSON.parse(localStorage.getItem(GAMES_KEY) || "[]");
    return Array.isArray(games) ? games : [];
  } catch {
    return [];
  }
}

function writeGames(games) {
  try {
    localStorage.setItem(GAMES_KEY, JSON.stringify(games));
    return true;
  } catch {
    return false; // full (quota exceeded) or blocked
  }
}

/* Saves one game. A game that is already saved (same id) is replaced and moves to the top.
   If the storage is full, the oldest games are dropped until it fits. */
export function saveGame(record) {
  let games = [record, ...loadGames().filter((game) => game.id !== record.id)].slice(0, LIMIT);
  while (games.length && !writeGames(games)) games = games.slice(0, -1);
  return games.length > 0;
}

export function deleteGame(id) {
  writeGames(loadGames().filter((game) => game.id !== id));
}

// "Forget my data": removes every saved game and switches saving off.
export function deleteAll() {
  try {
    localStorage.removeItem(GAMES_KEY);
    localStorage.removeItem(ENABLED_KEY);
  } catch {
    /* nothing could be saved in the first place */
  }
}
