/* Tests for the pure helpers in chesscom.js (opening names and time controls).
   Run with: node --test projects/chess-analysis/tests/ */

import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTimeControl, openingFromUrl } from "../chesscom.js";

const url = (slug) => `https://www.chess.com/openings/${slug}`;

test("the opening name stops where the moves start", () => {
  assert.equal(openingFromUrl(url("Italian-Game-Two-Knights-Defense-4.d3")), "Italian Game Two Knights Defense");
  assert.equal(openingFromUrl(url("Modern-Defense-with-1-d4-2.Nf3-Bg7-3.e3-d6")), "Modern Defense");
});

test("a move glued to the last word is cut off", () => {
  // Found in a real game: "Defense...5.Bb2" is one word in Chess.com's URL
  assert.equal(openingFromUrl(url("English-Opening-Agincourt-Defense...5.Bb2-Nc6")), "English Opening Agincourt Defense");
});

test("no URL gives an empty name", () => {
  assert.equal(openingFromUrl(undefined), "");
});

test("time controls are written in minutes and seconds", () => {
  assert.equal(formatTimeControl("180"), "3 min");
  assert.equal(formatTimeControl("180+2"), "3 min + 2 s");
  assert.equal(formatTimeControl("30"), "30 s");
  assert.equal(formatTimeControl("1/86400"), "1 day per move");
  assert.equal(formatTimeControl("1/259200"), "3 days per move");
});
