/* Tests for stats.js (Phase 6). Run with:
     node --test projects/chess-analysis/tests/ */

import { test } from "node:test";
import assert from "node:assert/strict";
import { playersIn, playerStats, weakestPhase } from "../stats.js";

const record = (overrides) => ({
  username: "anna",
  userColor: "white",
  outcome: "win",
  timeClass: "blitz",
  accuracy: { w: 80, b: 60 },
  phaseAccuracy: { w: { opening: 90, middlegame: 70, endgame: null }, b: { opening: 50, middlegame: 60, endgame: null } },
  counts: { w: { blunder: 0, mistake: 1, inaccuracy: 2 }, b: { blunder: 2, mistake: 0, inaccuracy: 0 } },
  ...overrides,
});

test("players are listed with their number of games, most first", () => {
  const records = [record({}), record({ username: "ben" }), record({}), record({ username: null, userColor: null })];
  assert.deepEqual(playersIn(records), [
    { username: "anna", games: 2 },
    { username: "ben", games: 1 },
  ]);
});

test("statistics use the player's own side of the board", () => {
  // Game 1: anna is White → her accuracy is w = 80. Game 2: anna is Black → b = 60.
  // Average: (80 + 60) / 2 = 70
  const stats = playerStats([record({}), record({ userColor: "black", outcome: "loss" })], "anna");
  assert.equal(stats.games, 2);
  assert.equal(stats.accuracy, 70);
  assert.deepEqual(stats.results, { win: 1, loss: 1, draw: 0 });
});

test("errors are averaged per game", () => {
  // As White: 0 blunders, 1 mistake, 2 inaccuracies. As Black: 2 blunders, 0, 0.
  // Per game: blunders (0 + 2) / 2 = 1, mistakes (1 + 0) / 2 = 0.5, inaccuracies (2 + 0) / 2 = 1
  const stats = playerStats([record({}), record({ userColor: "black" })], "anna");
  assert.deepEqual(stats.perGame, { blunder: 1, mistake: 0.5, inaccuracy: 1 });
});

test("phase accuracy ignores phases a game never reached", () => {
  // Opening: (90 + 50) / 2 = 70. Middlegame: (70 + 60) / 2 = 65. Endgame: never reached → null.
  const stats = playerStats([record({}), record({ userColor: "black" })], "anna");
  assert.deepEqual(stats.phases, { opening: 70, middlegame: 65, endgame: null });
});

test("games are grouped by format and by colour", () => {
  const stats = playerStats(
    [record({}), record({ timeClass: "rapid", userColor: "black" }), record({ timeClass: "rapid" })],
    "anna",
  );
  assert.deepEqual(stats.byFormat, [
    { label: "Blitz", games: 1, accuracy: 80 },
    { label: "Rapid", games: 2, accuracy: 70 },
  ]);
  assert.deepEqual(stats.byColor, [
    { label: "As White", games: 2, accuracy: 80 },
    { label: "As Black", games: 1, accuracy: 60 },
  ]);
});

test("other players' games are not mixed in", () => {
  const stats = playerStats([record({}), record({ username: "ben", accuracy: { w: 10, b: 10 } })], "anna");
  assert.equal(stats.games, 1);
  assert.equal(stats.accuracy, 80);
});

test("the weakest phase is the one with the lowest accuracy", () => {
  assert.equal(weakestPhase({ opening: 85, middlegame: 62, endgame: 70 }), "middlegame");
  assert.equal(weakestPhase({ opening: 85, middlegame: null, endgame: null }), null); // one phase: nothing to compare
});
