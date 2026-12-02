/* =========================================================
   classify.js: judging moves (Phase 4). Pure functions only:
   no page, no engine. That makes every rule testable on its own
   (see tests/classify.test.mjs, run with: node --test tests/).

   THE IDEA
   Stockfish says how good a position is in centipawns (cp).
   Comparing centipawns directly is misleading: going from +8 to +5
   loses 3 pawns, but White still wins easily, while going from +1
   to -2 turns a better position into a worse one. What matters is
   how much the CHANCE OF WINNING changed.

   So every evaluation is first turned into White's winning chance
   in percent (0 to 100), with the curve used by Lichess:

       W(cp) = 50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)

   Then a move is judged by how many percentage points of winning
   chance the player who moved gave away compared with the best move.
   ========================================================= */

// The categories, from best to worst, with the symbol shown next to the move.
export const CATEGORIES = {
  // "Brilliant" is decided in explain.js: a best or excellent move that sacrifices material
  brilliant: { label: "Brilliant", symbol: "!!" },
  best: { label: "Best move", symbol: "★" },
  excellent: { label: "Excellent", symbol: "!" },
  good: { label: "Good", symbol: "✓" },
  inaccuracy: { label: "Inaccuracy", symbol: "?!" },
  mistake: { label: "Mistake", symbol: "?" },
  blunder: { label: "Blunder", symbol: "??" },
  forced: { label: "Only move", symbol: "□" },
};

/* The limits, in percentage points of winning chance lost.
   Why these numbers: in an equal position (50 %), losing
     5 points  ≈ losing half a pawn   (W = 45 % at about −55 cp)
     10 points ≈ losing one pawn      (W = 40 % at about −110 cp)
     20 points ≈ losing over two pawns (W = 30 % at about −230 cp)
   These match what chess players usually call an inaccuracy (½ pawn),
   a mistake (1 pawn) and a blunder (a piece or more), but they shrink
   automatically when the game is already decided. */
export const LIMITS = {
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
};

/* White's winning chance in percent for an evaluation from White's point of view.
     { cp: 34 }    → 53.1
     { mate: 3 }   → 100  (White mates in 3)
     { mate: -2 }  → 0    (Black mates in 2)
     { mate: 0, winner: "w" } → 100 (the position on the board is already checkmate) */
export function winPercent(evaluation) {
  if ("mate" in evaluation) {
    if (evaluation.mate === 0) return evaluation.winner === "w" ? 100 : 0;
    return evaluation.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, evaluation.cp)); // beyond ±10 pawns nothing changes
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

// The same chance seen by one player: "w" or "b".
export function winPercentFor(player, evaluation) {
  const white = winPercent(evaluation);
  return player === "w" ? white : 100 - white;
}

// Does this evaluation mean that `player` can force checkmate?
function hasMate(player, evaluation) {
  if (!("mate" in evaluation)) return false;
  if (evaluation.mate === 0) return evaluation.winner === player;
  return player === "w" ? evaluation.mate > 0 : evaluation.mate < 0;
}

/* Judges one move.
     mover        "w" or "b": who played the move
     before       evaluation of the position before the move (best play), White's view
     after        evaluation of the position after the move, White's view
     played       the move played, in UCI form ("e2e4", "e7e8q")
     best         the engine's best move in the position before, UCI form
     legalMoves   how many legal moves the mover had
   Returns { category, loss, winBefore, winAfter, notes: [...] } */
export function classifyMove({ mover, before, after, played, best, legalMoves }) {
  const opponent = mover === "w" ? "b" : "w";
  const winBefore = winPercentFor(mover, before);
  const winAfter = winPercentFor(mover, after);
  // Engines at a limited depth are not perfectly consistent, so a move can look
  // a little "better than best". That is not a gain; it counts as no loss.
  const loss = Math.max(0, winBefore - winAfter);
  const notes = [];

  let category;
  if (legalMoves === 1) {
    category = "forced"; // nothing to judge: there was only one legal move
  } else if (played === best || ("mate" in after && after.mate === 0 && after.winner === mover)) {
    category = "best"; // the engine's own choice, or a move that checkmates
  } else if (loss < LIMITS.excellent) {
    category = "excellent";
  } else if (loss < LIMITS.good) {
    category = "good";
  } else if (loss < LIMITS.inaccuracy) {
    category = "inaccuracy";
  } else if (loss < LIMITS.mistake) {
    category = "mistake";
  } else {
    category = "blunder";
  }

  // Context the winning chance alone does not show:
  if (hasMate(mover, before) && !hasMate(mover, after) && category !== "forced") {
    notes.push("missed-mate"); // a forced checkmate was available and is now gone
  }
  if (!hasMate(opponent, before) && hasMate(opponent, after) && legalMoves > 1) {
    notes.push("allows-mate");
    // Even in a lost position, allowing a forced mate is at least a mistake.
    if (["best", "excellent", "good", "inaccuracy"].includes(category)) category = "mistake";
  }
  if (winBefore >= 80 && winAfter <= 60) {
    notes.push("missed-win"); // a winning position turned into an unclear or worse one
  }

  return { category, loss, winBefore, winAfter, notes };
}

/* "+0.34", "−1.20", "M3" (White mates in 3), "−M2" (Black mates in 2), "1–0" (checkmate on the board).
   Evaluations are always shown from White's point of view, like on most chess sites. */
export function formatEvaluation(evaluation) {
  if ("mate" in evaluation) {
    if (evaluation.mate === 0) return evaluation.winner === "w" ? "1–0" : "0–1";
    return `${evaluation.mate > 0 ? "" : "−"}M${Math.abs(evaluation.mate)}`;
  }
  const pawns = evaluation.cp / 100;
  if (Math.abs(pawns) < 0.005) return "0.00";
  return `${pawns > 0 ? "+" : "−"}${Math.abs(pawns).toFixed(2)}`;
}

/* Counts the categories of one player's moves: { best: 12, mistake: 2, ... } */
export function countCategories(reviews, player) {
  const counts = Object.fromEntries(Object.keys(CATEGORIES).map((key) => [key, 0]));
  for (const review of reviews) {
    if (review && review.mover === player) counts[review.category] += 1;
  }
  return counts;
}
