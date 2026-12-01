/* Tests for classify.js. Run them from the project folder with:
     node --test projects/chess-analysis/tests/
   Each test states one rule and checks it with numbers worked out by hand. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyMove, formatEvaluation, LIMITS, winPercent, winPercentFor } from "../classify.js";

const near = (actual, expected, tolerance = 0.1) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ≈${expected}, got ${actual}`);

/* ---------- The winning-chance curve ---------- */

test("an equal position is a 50 % chance", () => {
  near(winPercent({ cp: 0 }), 50);
});

test("one pawn up is about 59 %", () => {
  // W = 50 + 50·(2 / (1 + e^−0.368208) − 1) = 50 + 50·(2 / 1.6920 − 1) = 50 + 50·0.1820 = 59.10
  near(winPercent({ cp: 100 }), 59.1);
});

test("the curve is symmetrical: −1 pawn for White is +1 pawn for Black", () => {
  near(winPercent({ cp: -100 }), 100 - winPercent({ cp: 100 }), 0.001);
  near(winPercentFor("b", { cp: -100 }), winPercent({ cp: 100 }), 0.001);
});

test("forced mate counts as 100 % or 0 %", () => {
  assert.equal(winPercent({ mate: 3 }), 100);
  assert.equal(winPercent({ mate: -2 }), 0);
  assert.equal(winPercent({ mate: 0, winner: "w" }), 100);
  assert.equal(winPercent({ mate: 0, winner: "b" }), 0);
});

test("the limits match ½, 1 and 2.3 pawns lost from an equal position", () => {
  near(50 - winPercent({ cp: -55 }), LIMITS.good, 0.1);
  near(50 - winPercent({ cp: -110 }), LIMITS.inaccuracy, 0.1);
  near(50 - winPercent({ cp: -230 }), LIMITS.mistake, 0.1);
});

/* ---------- Categories ---------- */

const move = (overrides) =>
  classifyMove({ mover: "w", played: "e2e4", best: "d2d4", legalMoves: 20, ...overrides });

test("the engine's own move is 'best'", () => {
  assert.equal(move({ before: { cp: 30 }, after: { cp: 25 }, played: "d2d4" }).category, "best");
});

test("losing 0.3 pawns in an equal position is 'good'", () => {
  // 50.0 % → 47.2 %: a loss of 2.8 points, between 2 and 5
  assert.equal(move({ before: { cp: 0 }, after: { cp: -30 } }).category, "good");
});

test("losing one pawn in an equal position is an 'inaccuracy'", () => {
  // 50.0 % → 40.9 %: a loss of 9.1 points, just under 10
  assert.equal(move({ before: { cp: 0 }, after: { cp: -100 } }).category, "inaccuracy");
});

test("losing three pawns in an equal position is a 'blunder'", () => {
  // 50.0 % → 25.0 %: a loss of 25 points
  assert.equal(move({ before: { cp: 0 }, after: { cp: -300 } }).category, "blunder");
});

test("the same loss matters less when the game is already won", () => {
  // +8 → +6 is two pawns lost, but 95.0 % → 90.1 % is only 4.9 points: 'good'
  const result = move({ before: { cp: 800 }, after: { cp: 600 } });
  near(result.loss, 4.9, 0.15);
  assert.equal(result.category, "good");
});

test("Black's moves are judged from Black's side", () => {
  // White's view goes from 0 to +2: Black's chance falls from 50 % to 32.4 %, a loss of 17.6: 'mistake'
  const result = classifyMove({ mover: "b", before: { cp: 0 }, after: { cp: 200 }, played: "e7e5", best: "c7c5", legalMoves: 20 });
  near(result.loss, 17.6, 0.15);
  assert.equal(result.category, "mistake");
});

test("a move that looks slightly better than 'best' counts as no loss", () => {
  const result = move({ before: { cp: 20 }, after: { cp: 45 } });
  assert.equal(result.loss, 0);
  assert.equal(result.category, "excellent");
});

/* ---------- Special situations ---------- */

test("with only one legal move, the move is 'forced', not judged", () => {
  assert.equal(move({ before: { cp: -500 }, after: { cp: -900 }, legalMoves: 1 }).category, "forced");
});

test("a move that checkmates is 'best'", () => {
  assert.equal(move({ before: { mate: 1 }, after: { mate: 0, winner: "w" }, played: "h5f7" }).category, "best");
});

test("missing a forced mate is noted, even if the position stays winning", () => {
  // Mate in 2 → +9: 100 % → 96.5 %, a loss of 3.5 ('good'), but the mate is gone
  const result = move({ before: { mate: 2 }, after: { cp: 900 } });
  assert.equal(result.category, "good");
  assert.ok(result.notes.includes("missed-mate"));
});

test("allowing a forced mate from an equal position is a 'blunder'", () => {
  const result = move({ before: { cp: -100 }, after: { mate: -3 } });
  assert.equal(result.category, "blunder");
  assert.ok(result.notes.includes("allows-mate"));
});

test("allowing a forced mate in a lost position is still at least a 'mistake'", () => {
  // −9 → mated in 3: only 3.6 points lost, but walking into mate is a real error
  const result = move({ before: { cp: -900 }, after: { mate: -3 } });
  assert.equal(result.category, "mistake");
});

test("throwing away a winning position is noted as a missed win", () => {
  // +4 (81.3 %) → 0 (50 %): a blunder, and the win is gone
  const result = move({ before: { cp: 400 }, after: { cp: 0 } });
  assert.equal(result.category, "blunder");
  assert.ok(result.notes.includes("missed-win"));
});

/* ---------- Showing evaluations ---------- */

test("evaluations are written like on chess sites, from White's view", () => {
  assert.equal(formatEvaluation({ cp: 34 }), "+0.34");
  assert.equal(formatEvaluation({ cp: -120 }), "−1.20");
  assert.equal(formatEvaluation({ cp: 0 }), "0.00");
  assert.equal(formatEvaluation({ mate: 3 }), "M3");
  assert.equal(formatEvaluation({ mate: -2 }), "−M2");
  assert.equal(formatEvaluation({ mate: 0, winner: "b" }), "0–1");
});
