/* Tests for gamereview.js (Phase 5). Run with:
     node --test projects/chess-analysis/tests/ */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accuracyOf,
  findPhases,
  moveAccuracy,
  phaseNotes,
  phaseOf,
  pieceMaterial,
  turningPoints,
} from "../gamereview.js";

const near = (actual, expected, tolerance = 0.1) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ≈${expected}, got ${actual}`);

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/* ---------- Accuracy ---------- */

test("a move that loses nothing is 100 % accurate", () => {
  near(moveAccuracy(0), 100, 0.01);
});

test("move accuracy follows the curve: 5 → 79.8 %, 10 → 63.6 %, 20 → 40.0 %", () => {
  // 103.1668 · e^(−0.04354 · 10) − 3.1669 = 103.1668 · 0.64702 − 3.1669 = 63.58
  near(moveAccuracy(5), 79.8);
  near(moveAccuracy(10), 63.6);
  near(moveAccuracy(20), 40.0);
});

test("move accuracy never goes below 0 %", () => {
  assert.equal(moveAccuracy(100), 0);
});

test("a game without errors is 100 % accurate", () => {
  const reviews = Array.from({ length: 30 }, () => ({ loss: 0, category: "best" }));
  near(accuracyOf(reviews), 100, 0.01);
});

test("one blunder lowers the game accuracy more than a plain average would", () => {
  const reviews = [...Array.from({ length: 29 }, () => ({ loss: 0, category: "best" })), { loss: 40, category: "blunder" }];
  const plainAverage = (29 * 100 + moveAccuracy(40)) / 30; // ≈ 97.0
  const accuracy = accuracyOf(reviews);
  assert.ok(accuracy < plainAverage - 3, `accuracy ${accuracy} should be well under ${plainAverage}`);
  assert.ok(accuracy > 50, "but one blunder must not ruin a whole game");
});

test("forced moves are not counted", () => {
  const reviews = [{ loss: 0, category: "best" }, { loss: 30, category: "forced" }];
  near(accuracyOf(reviews), 100, 0.01);
  assert.equal(accuracyOf([{ loss: 3, category: "forced" }]), null);
});

/* ---------- Phases ---------- */

test("the piece material at the start is 62 (2 · 31)", () => {
  assert.equal(pieceMaterial(START), 62);
});

test("pawns and kings do not count as piece material", () => {
  assert.equal(pieceMaterial("4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1"), 0);
});

test("the endgame starts at the first position with 26 or less", () => {
  // Two rooks + bishop each = 2 · 13 = 26 → endgame; with queens = 44 → not yet
  const middle = "r1bqk2r/pppp1ppp/8/8/8/8/PPPP1PPP/R1BQK2R w - - 0 15"; // 2 · (9 + 10 + 3) = 44
  const ending = "r1b1k2r/pppp1ppp/8/8/8/8/PPPP1PPP/R1B1K2R w - - 0 25"; // 2 · 13 = 26
  // Position 3 (after move 3) is the first endgame position, so the moves played FROM it,
  // move 4 onwards, are endgame moves.
  const phases = findPhases([START, middle, middle, ending, ending]);
  assert.equal(phases.endgameFrom, 4);
});

test("moves are sorted into opening, middlegame and endgame", () => {
  const phases = { endgameFrom: 50 };
  assert.equal(phaseOf(1, phases), "opening");
  assert.equal(phaseOf(20, phases), "opening");
  assert.equal(phaseOf(21, phases), "middlegame");
  assert.equal(phaseOf(50, phases), "endgame");
  assert.equal(phaseOf(30, { endgameFrom: null }), "middlegame");
});

/* ---------- Turning points ---------- */

test("a swing from one side's advantage to the other is a turning point", () => {
  // move 1: 50 → 55  still balanced                          → no
  // move 2: 55 → 70  balanced → White better, swing +15       → yes (15 is the minimum)
  // move 3: 70 → 20  White better → Black better, swing −50   → yes
  // move 4: 20 → 22  still Black better                       → no
  const points = turningPoints([50, 55, 70, 20, 22]);
  assert.deepEqual(points.map((p) => p.ply), [2, 3]);
});

test("a big swing inside the same band is not a turning point", () => {
  // White goes from 75 % to 99 %: a swing of 24, but White was better before and after
  assert.deepEqual(turningPoints([75, 99]), []);
});

test("only the biggest swings are kept, in game order", () => {
  // Every move here changes the band. The swings are:
  //   move 1: +30   move 2: −50   move 3: +40   move 4: −20   move 5: −40   move 6: +80
  // The two biggest are move 6 (80) and move 2 (50); shown in game order: 2, then 6.
  const chances = [50, 80, 30, 70, 50, 10, 90];
  const points = turningPoints(chances, 2);
  assert.deepEqual(points.map((p) => p.ply), [2, 6]);
});

/* ---------- Notes ---------- */

test("the notes say how the opening ended and whether the endgame was converted", () => {
  // +1.00 → W = 59.1 % ("slightly better": 57–75 %); +5.00 → W = 86.3 % ("clearly better": 75–97 %).
  // (+0.40 would only be 53.7 %, which counts as "about equal".)
  const evaluations = Array.from({ length: 41 }, (_, ply) => ({ cp: ply < 30 ? 100 : 500 }));
  const notes = phaseNotes(evaluations, { endgameFrom: 31 }, "1-0");
  assert.match(notes[0].text, /After the opening \(move 10\) White was slightly better \(\+1\.00\)/);
  assert.match(notes[1].text, /The endgame started after move 15; White was clearly better \(\+5\.00\)\. White turned this into a win\./);
});

test("a game without an endgame says so", () => {
  const notes = phaseNotes([{ cp: 0 }, { cp: 0 }], { endgameFrom: null }, "0-1");
  assert.equal(notes.at(-1).text, "The game ended before an endgame was reached.");
});
