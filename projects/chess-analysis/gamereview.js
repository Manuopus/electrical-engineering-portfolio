/* =========================================================
   gamereview.js: the game review (Phase 5). Pure functions:
   accuracy, game phases, turning points and short notes.
   Like classify.js it has no page code, so it is tested on its own
   (tests/gamereview.test.mjs).
   ========================================================= */

import { formatEvaluation, winPercent } from "./classify.js";

/* ---------- Accuracy ---------- */

/* How accurate one move was, from 0 to 100 %, from the winning chance it lost.
   The curve is the one Lichess publishes:
       accuracy = 103.1668 · e^(−0.04354 · loss) − 3.1669
   loss 0 → 100 %, loss 5 → 79.8 %, loss 10 → 63.6 %, loss 20 → 40.0 %. */
export function moveAccuracy(loss) {
  const value = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, value));
}

/* One player's accuracy for the whole game (or one phase of it).
   A plain average hides blunders: 39 perfect moves and one blunder still average 98 %.
   The harmonic mean is pulled down hard by low values. Taking the middle of both
   gives an estimate that notices blunders without being ruled by one of them.
   Forced moves (only one legal move) are left out. Returns null if there is nothing to rate. */
export function accuracyOf(reviews) {
  const values = reviews.filter((r) => r && r.category !== "forced").map((r) => moveAccuracy(r.loss));
  if (!values.length) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const harmonic = values.length / values.reduce((sum, v) => sum + 1 / Math.max(v, 1), 0);
  return (mean + harmonic) / 2;
}

/* ---------- Game phases ---------- */

const PIECE_VALUES = { q: 9, r: 5, b: 3, n: 3 };

/* The material on the board without pawns and kings, both sides together.
   At the start: 2 · (9 + 5 + 5 + 3 + 3 + 3 + 3) = 2 · 31 = 62. */
export function pieceMaterial(fen) {
  let total = 0;
  for (const char of fen.split(" ")[0].toLowerCase()) total += PIECE_VALUES[char] || 0;
  return total;
}

export const OPENING_PLIES = 20; // the first 10 moves of each side
export const ENDGAME_MATERIAL = 26; // e.g. each side has a rook, a bishop and a knight (13 + 13)

/* Splits a game into opening, middlegame and endgame.
   positions[0] is the start, positions[n] the position after move n.
   - opening: moves 1 to 10 (plies 1–20), or less if the endgame starts earlier
   - endgame: from the first position where the piece material is 26 or less
   - middlegame: everything in between
   Returns { endgameFrom } = the first ply that belongs to the endgame, or null. */
export function findPhases(positions) {
  const index = positions.findIndex((fen) => pieceMaterial(fen) <= ENDGAME_MATERIAL);
  return { endgameFrom: index === -1 ? null : Math.max(1, index + 1) };
}

// "opening", "middlegame" or "endgame" for move number `ply` (1 = the first move).
export function phaseOf(ply, phases) {
  if (phases.endgameFrom !== null && ply >= phases.endgameFrom) return "endgame";
  if (ply <= OPENING_PLIES) return "opening";
  return "middlegame";
}

/* Accuracy of one player in each phase: { opening, middlegame, endgame } (null where they made no move). */
export function phaseAccuracy(reviews, player, phases) {
  const result = {};
  for (const phase of ["opening", "middlegame", "endgame"]) {
    result[phase] = accuracyOf(reviews.filter((r, i) => r && r.mover === player && phaseOf(i + 1, phases) === phase));
  }
  return result;
}

/* ---------- Turning points ---------- */

/* Who stood better: "white" (60 % or more), "black" (40 % or less) or "balanced". */
export function standing(white) {
  if (white >= 60) return "white";
  if (white <= 40) return "black";
  return "balanced";
}

/* A turning point is a move after which the expected result changed:
   the standing moved to another band AND White's chance changed by at least 15 points.
   whiteChances[n] = White's winning chance after move n (index 0 = start).
   Returns up to `limit` points, the biggest swings, in the order they happened. */
export function turningPoints(whiteChances, limit = 4) {
  const points = [];
  for (let ply = 1; ply < whiteChances.length; ply++) {
    const from = whiteChances[ply - 1];
    const to = whiteChances[ply];
    if (from == null || to == null) continue;
    if (standing(from) !== standing(to) && Math.abs(to - from) >= 15) {
      points.push({ ply, from, to, swing: to - from });
    }
  }
  return points
    .sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing))
    .slice(0, limit)
    .sort((a, b) => a.ply - b.ply);
}

/* ---------- Notes in words ---------- */

export function describeAdvantage(white) {
  if (white >= 97) return "White was winning";
  if (white >= 75) return "White was clearly better";
  if (white >= 57) return "White was slightly better";
  if (white > 43) return "the position was about equal";
  if (white > 25) return "Black was slightly better";
  if (white > 3) return "Black was clearly better";
  return "Black was winning";
}

const fullMove = (ply) => Math.ceil(ply / 2);

/* Short sentences about the opening and the endgame.
     evaluations[n]  evaluation after move n, White's view (index 0 = start)
     phases          from findPhases()
     result          "1-0", "0-1", "1/2-1/2" or "*" */
export function phaseNotes(evaluations, phases, result) {
  const notes = [];
  const last = evaluations.length - 1;

  // Opening: how did each side come out of it?
  const openingEnd = Math.min(OPENING_PLIES, phases.endgameFrom ? phases.endgameFrom - 1 : OPENING_PLIES, last);
  if (openingEnd >= 1 && evaluations[openingEnd]) {
    const evaluation = evaluations[openingEnd];
    notes.push({
      phase: "opening",
      text: `After the opening (move ${fullMove(openingEnd)}) ${describeAdvantage(winPercent(evaluation))} (${formatEvaluation(evaluation)}).`,
    });
  }

  // Endgame: was it reached, and was the advantage turned into the result?
  if (phases.endgameFrom === null) {
    notes.push({ phase: "endgame", text: "The game ended before an endgame was reached." });
    return notes;
  }
  const startPly = phases.endgameFrom - 1;
  const evaluation = evaluations[startPly];
  if (!evaluation) return notes;

  const white = winPercent(evaluation);
  const leader = standing(white);
  let ending;
  if (leader === "white") {
    ending = result === "1-0" ? "White turned this into a win." : "White did not manage to win from there.";
  } else if (leader === "black") {
    ending = result === "0-1" ? "Black turned this into a win." : "Black did not manage to win from there.";
  } else if (result === "1/2-1/2") {
    ending = "The balanced endgame ended in a draw.";
  } else if (result === "1-0" || result === "0-1") {
    ending = `${result === "1-0" ? "White" : "Black"} won the game in the endgame.`;
  } else {
    ending = "The game was not finished.";
  }
  notes.push({
    phase: "endgame",
    text: `The endgame started after move ${fullMove(Math.max(startPly, 1))}; ${describeAdvantage(white)} (${formatEvaluation(evaluation)}). ${ending}`,
  });
  return notes;
}
