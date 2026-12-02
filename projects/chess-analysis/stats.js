/* =========================================================
   stats.js: statistics across saved games (Phase 6).
   Pure functions: saved records in, numbers out
   (tests/stats.test.mjs).

   A saved record (made in chess.js) looks like:
     { id, username, userColor: "white" | "black" | null, outcome: "win" | "loss" | "draw" | ...,
       timeClass, accuracy: { w, b }, phaseAccuracy: { w: {...}, b: {...} },
       counts: { w: { blunder, mistake, ... }, b: {...} }, ... }
   Statistics are always about ONE player, seen from their side of the board.
   ========================================================= */

const mean = (values) => {
  const numbers = values.filter((v) => typeof v === "number");
  return numbers.length ? numbers.reduce((sum, v) => sum + v, 0) / numbers.length : null;
};

// The players who have saved games, with how many: [{ username, games }], most games first.
export function playersIn(records) {
  const counts = new Map();
  for (const record of records) {
    if (record.username && record.userColor) counts.set(record.username, (counts.get(record.username) || 0) + 1);
  }
  return [...counts].map(([username, games]) => ({ username, games })).sort((a, b) => b.games - a.games);
}

// The player's own side in one record: "w" or "b".
const side = (record) => (record.userColor === "white" ? "w" : "b");

/* Everything the statistics panel shows for one player:
     games, accuracy (average of the game accuracies), results { win, loss, draw },
     perGame { blunder, mistake, inaccuracy } (average per game),
     phases { opening, middlegame, endgame } (average accuracy),
     byFormat [{ label, games, accuracy }], byColor [{ label, games, accuracy }] */
export function playerStats(records, username) {
  const games = records.filter((r) => r.username === username && r.userColor);
  const own = (r) => r.accuracy?.[side(r)];

  const results = { win: 0, loss: 0, draw: 0 };
  for (const r of games) if (r.outcome in results) results[r.outcome] += 1;

  const perGame = {};
  for (const kind of ["blunder", "mistake", "inaccuracy"]) {
    const total = games.reduce((sum, r) => sum + (r.counts?.[side(r)]?.[kind] || 0), 0);
    perGame[kind] = games.length ? total / games.length : null;
  }

  const phases = {};
  for (const phase of ["opening", "middlegame", "endgame"]) {
    phases[phase] = mean(games.map((r) => r.phaseAccuracy?.[side(r)]?.[phase]));
  }

  const group = (keyOf, labelOf, order) => {
    const groups = new Map();
    for (const r of games) {
      const key = keyOf(r);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    return order
      .filter((key) => groups.has(key))
      .map((key) => ({ label: labelOf(key), games: groups.get(key).length, accuracy: mean(groups.get(key).map(own)) }));
  };

  return {
    games: games.length,
    accuracy: mean(games.map(own)),
    results,
    perGame,
    phases,
    byFormat: group((r) => r.timeClass, (k) => k.charAt(0).toUpperCase() + k.slice(1), ["bullet", "blitz", "rapid", "daily"]),
    byColor: group((r) => r.userColor, (k) => `As ${k === "white" ? "White" : "Black"}`, ["white", "black"]),
  };
}

/* The weakest phase: the one with the lowest average accuracy, if at least two phases have data.
   That is where practice helps most. Returns "opening", "middlegame", "endgame" or null. */
export function weakestPhase(phases) {
  const known = Object.entries(phases).filter(([, value]) => value != null);
  if (known.length < 2) return null;
  return known.sort((a, b) => a[1] - b[1])[0][0];
}
