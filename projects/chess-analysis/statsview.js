/* =========================================================
   statsview.js: the "Your statistics" panel (Phase 6).
   The switch that turns saving on and off, the statistics for one
   player, and the list of saved games (open or delete each one).
   Data comes from storage.js, numbers from stats.js.
   ========================================================= */

import { deleteGame, isSavingEnabled, loadGames, setSavingEnabled } from "./storage.js";
import { playerStats, playersIn, weakestPhase } from "./stats.js";

const percent = (value) => (value == null ? "–" : `${value.toFixed(1)} %`);
const perGame = (value) => (value == null ? "–" : value.toFixed(1));
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/* onToggle(on) is called when saving is switched on or off.
   onOpen(record) is called when a saved game should be shown on the board.
   Returns { refresh(preferredUsername), reset() }. */
export function setupStatsView({ onToggle, onOpen }) {
  const ui = {
    toggle: document.getElementById("save-toggle"),
    hint: document.getElementById("save-hint"),
    content: document.getElementById("stats-content"),
    empty: document.getElementById("stats-empty"),
    player: document.getElementById("stats-player"),
    tiles: document.getElementById("stat-tiles"),
    bars: document.getElementById("phase-bars"),
    formats: document.getElementById("format-table"),
    list: document.getElementById("saved-list"),
  };
  if (!ui.toggle) return { refresh() {}, reset() {} };

  let preferred = null;
  ui.toggle.checked = isSavingEnabled();

  ui.toggle.addEventListener("change", () => {
    const ok = setSavingEnabled(ui.toggle.checked);
    if (!ok) {
      ui.toggle.checked = false;
      ui.empty.textContent = "This browser does not allow saving (for example in a private window).";
      ui.empty.hidden = false;
      return;
    }
    onToggle(ui.toggle.checked);
    refresh();
  });

  ui.player.addEventListener("change", () => {
    preferred = ui.player.value;
    refresh();
  });

  // Open and Delete buttons in the saved list: one listener for all of them.
  ui.list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    const record = loadGames().find((game) => game.id === button.dataset.id);
    if (button.dataset.action === "delete") {
      deleteGame(button.dataset.id);
      refresh();
    } else if (record) {
      onOpen(record);
    }
  });

  function refresh(preferredUsername) {
    if (preferredUsername) preferred = preferredUsername;
    const records = loadGames();
    const enabled = isSavingEnabled();

    if (!records.length) {
      ui.content.hidden = true;
      ui.empty.hidden = !enabled;
      ui.empty.textContent = "No saved games yet. Analyse a game and it appears here.";
      return;
    }
    ui.empty.hidden = true;
    ui.content.hidden = false;

    const players = playersIn(records);
    fillPlayers(players);
    const username = ui.player.value;
    showPlayer(username ? playerStats(records, username) : null);
    showSavedList(records);
  }

  function fillPlayers(players) {
    const choice = players.find((p) => p.username === preferred) ? preferred : players[0]?.username;
    ui.player.replaceChildren(
      ...players.map((p) => new Option(`${p.username} (${p.games} ${p.games === 1 ? "game" : "games"})`, p.username)),
    );
    ui.player.value = choice || "";
    ui.player.closest(".field").hidden = !players.length;
  }

  function showPlayer(stats) {
    if (!stats || !stats.games) {
      ui.tiles.replaceChildren(note("Statistics need games loaded from Chess.com, so the app knows which side is yours."));
      ui.bars.replaceChildren();
      ui.formats.tBodies[0].replaceChildren();
      return;
    }

    const { win, loss, draw } = stats.results;
    ui.tiles.replaceChildren(
      tile("Games analysed", String(stats.games)),
      tile("Average accuracy", percent(stats.accuracy)),
      tile("Won / lost / drawn", `${win} / ${loss} / ${draw}`),
      tile("Blunders per game", perGame(stats.perGame.blunder)),
      tile("Mistakes per game", perGame(stats.perGame.mistake)),
    );

    // One thin bar per phase; its length is the accuracy (0–100 %).
    const weakest = weakestPhase(stats.phases);
    const bars = Object.entries(stats.phases).map(([phase, value]) => {
      const row = document.createElement("div");
      row.className = `bar-row${phase === weakest ? " is-weakest" : ""}`;
      const label = document.createElement("span");
      label.className = "bar-label";
      label.textContent = phase.charAt(0).toUpperCase() + phase.slice(1);
      const track = document.createElement("span");
      track.className = "bar-track";
      const fill = document.createElement("span");
      fill.className = "bar-fill";
      fill.style.width = `${value ?? 0}%`;
      track.append(fill);
      const number = document.createElement("span");
      number.className = "bar-value";
      number.textContent = percent(value);
      row.append(label, track, number);
      return row;
    });
    if (weakest) bars.push(note(`Weakest phase: ${weakest}. That is where practice helps most.`));
    ui.bars.replaceChildren(...bars);

    const rows = [...stats.byFormat, ...stats.byColor].map((group) => {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.scope = "row";
      name.textContent = group.label;
      const count = document.createElement("td");
      count.textContent = group.games;
      const accuracy = document.createElement("td");
      accuracy.textContent = percent(group.accuracy);
      row.append(name, count, accuracy);
      return row;
    });
    ui.formats.tBodies[0].replaceChildren(...rows);
  }

  function showSavedList(records) {
    ui.list.replaceChildren(
      ...records.map((record) => {
        const item = document.createElement("li");
        item.className = "saved-row";

        const text = document.createElement("span");
        text.className = "saved-text";
        const players = document.createElement("span");
        players.className = "saved-players";
        players.textContent = `${record.white} – ${record.black}`;
        const meta = document.createElement("span");
        meta.className = "saved-meta";
        const own = record.userColor ? record.accuracy?.[record.userColor === "white" ? "w" : "b"] : null;
        meta.textContent = [
          record.result,
          record.timeClass ? record.timeClass : null,
          dateFormat.format(new Date(record.savedAt)),
          own != null ? `your accuracy ${percent(own)}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        text.append(players, meta);

        const open = button("Open", record.id, "open", `Open ${record.white} – ${record.black}`);
        const remove = button("Delete", record.id, "delete", `Delete ${record.white} – ${record.black}`);
        item.append(text, open, remove);
        return item;
      }),
    );
  }

  // "Forget my data": the switch goes off and the panel empties.
  function reset() {
    ui.toggle.checked = false;
    preferred = null;
    refresh();
  }

  refresh();
  return { refresh, reset };
}

function tile(label, value) {
  const box = document.createElement("p");
  box.className = "stat-tile";
  const name = document.createElement("span");
  name.className = "stat-label";
  name.textContent = label;
  const number = document.createElement("span");
  number.className = "stat-value";
  number.textContent = value;
  box.append(name, number);
  return box;
}

function note(text) {
  const p = document.createElement("p");
  p.className = "panel-note";
  p.textContent = text;
  return p;
}

function button(text, id, action, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = action === "delete" ? "text-button" : "button button-secondary saved-open";
  b.dataset.id = id;
  b.dataset.action = action;
  b.textContent = text;
  b.setAttribute("aria-label", label);
  return b;
}
