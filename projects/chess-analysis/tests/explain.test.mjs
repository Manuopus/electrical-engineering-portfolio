/* Tests for explain.js. Each test uses a real, legal position and a short engine line
   written by hand, then checks that the reason in words matches what happens on the board.
   Run with: node --test projects/chess-analysis/tests/ */

import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../vendor/chess.js";
import { explainMove, isSacrifice, materialBalance } from "../explain.js";
import { SAMPLE_GAME } from "../sample-game.js";

// Plays one move (in normal notation) and returns the chess.js move object.
const play = (fen, san) => new Chess(fen).move(san);

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("material balance at the start is 0 for both sides", () => {
  assert.equal(materialBalance(START, "w"), 0);
  assert.equal(materialBalance(START, "b"), 0);
});

test("material balance counts a missing queen as −9", () => {
  const noWhiteQueen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1";
  assert.equal(materialBalance(noWhiteQueen, "w"), -9);
  assert.equal(materialBalance(noWhiteQueen, "b"), 9);
});

test("a move that leaves the queen to be taken is explained as losing the queen", () => {
  // 1. e4 e5 2. Nf3 and Black plays 2...Qg5??, which the knight on f3 simply takes.
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
  const move = play(fen, "Qg5");
  const text = explainMove({
    fen,
    move,
    before: { score: { cp: -40 }, bestMove: "b8c6", pv: ["b8c6", "f1b5"] },
    after: { score: { cp: 900 }, pv: ["f3g5", "g8f6"] },
    review: { category: "blunder", notes: [], winBefore: 46, winAfter: 3, loss: 43 },
  });
  assert.match(text, /^It loses a queen: White answers Nxg5\. Better was Nc6\./);
  assert.match(text, /Black's winning chance goes from 46 % to 3 %/);
});

test("a move that allows a forced mate says so, with the mating line", () => {
  // The same 2...Qg5 position, but pretend the engine found a mate for White.
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
  const move = play(fen, "Qg5");
  const text = explainMove({
    fen,
    move,
    before: { score: { cp: -40 }, bestMove: "b8c6", pv: ["b8c6"] },
    after: { score: { mate: 5 }, pv: ["f3g5", "g8f6"] },
    review: { category: "blunder", notes: ["allows-mate"], winBefore: 46, winAfter: 0, loss: 46 },
  });
  assert.match(text, /^After Qg5, White can force checkmate: Nxg5 Nf6\./);
});

test("an error where the best move would have won material names the piece", () => {
  // White's knight on f3 can take an undefended black queen on g5 (Nxg5); White plays 3. a3 instead.
  const fen = "rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
  const move = play(fen, "a3");
  const text = explainMove({
    fen,
    move,
    before: { score: { cp: 900 }, bestMove: "f3g5", pv: ["f3g5", "g8f6", "d2d3"] },
    after: { score: { cp: 40 }, pv: ["g5g6", "d2d3"] },
    review: { category: "blunder", notes: ["missed-win"], winBefore: 97, winAfter: 54, loss: 43 },
  });
  assert.match(text, /^Nxg5 would have won a queen \(Nxg5 Nf6 d3\)\./);
});

test("a piece sacrifice that keeps a good position is brilliant", () => {
  // The classic bishop sacrifice on h7: Bxh7+ Kxh7 Ng5+ (White gives a bishop for a pawn).
  const fen = "r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8";
  const move = play(fen, "Bxh7+");
  const after = { score: { cp: 150 }, pv: ["g8h7", "f3g5"] };
  const review = { category: "best", notes: [], winBefore: 62, winAfter: 63, loss: 0 };
  // Material: +1 (pawn) − 3 (bishop) = −2 after Kxh7 and Ng5+ → a real sacrifice
  assert.equal(isSacrifice({ fen, move, after, review }), true);

  const text = explainMove({ fen, move, before: { score: { cp: 150 }, bestMove: "d3h7", pv: [] }, after, review: { ...review, category: "brilliant" } });
  assert.match(text, /^A sacrifice that works: Bxh7\+ gives up a bishop \(Black can take with Kxh7\), but White keeps a 63 % winning chance\./);
});

test("Morphy's queen sacrifice 16. Qb8+ is brilliant, because it forces checkmate", () => {
  // From the sample game: 16. Qb8+! Nxb8 17. Rd8#. White was already winning (100 %),
  // but giving up the queen to force mate is the textbook brilliant move.
  const chess = new Chess();
  chess.loadPgn(SAMPLE_GAME);
  const moves = chess.history({ verbose: true });
  const qb8 = moves[30]; // ply 31 = 16. Qb8+
  assert.equal(qb8.san, "Qb8+");
  const review = { category: "best", notes: [], winBefore: 100, winAfter: 100, loss: 0 };
  const after = { score: { mate: 1 }, pv: ["d7b8", "d1d8"] };
  assert.equal(isSacrifice({ fen: qb8.before, move: qb8, after, review }), true);
});

test("giving away material in a won position without mate is not brilliant", () => {
  // Same idea as above, but the engine sees no mate afterwards: then it is not a sacrifice.
  const chess = new Chess();
  chess.loadPgn(SAMPLE_GAME);
  const qb8 = chess.history({ verbose: true })[30];
  const review = { category: "best", notes: [], winBefore: 99, winAfter: 98, loss: 1 };
  assert.equal(isSacrifice({ fen: qb8.before, move: qb8, after: { score: { cp: 900 }, pv: ["d7b8", "d1d8"] }, review }), false);
});

test("the same sacrifice is not brilliant if it loses the game", () => {
  const fen = "r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8";
  const move = play(fen, "Bxh7+");
  const review = { category: "excellent", notes: [], winBefore: 55, winAfter: 40, loss: 1.5 };
  assert.equal(isSacrifice({ fen, move, after: { pv: ["g8h7", "f3g5"] }, review }), false);
});

test("a normal capture that is taken back is not a sacrifice", () => {
  // 1. e4 d5 2. exd5 Qxd5: White takes a pawn and Black takes back. No material is given up.
  const fen = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  const move = play(fen, "exd5");
  const review = { category: "best", notes: [], winBefore: 55, winAfter: 56, loss: 0 };
  assert.equal(isSacrifice({ fen, move, after: { pv: ["d8d5", "b1c3"] }, review }), false);
});

test("a forced move and checkmate get their own sentences", () => {
  const forced = explainMove({
    fen: START,
    move: play(START, "e4"),
    before: { pv: [] },
    after: { pv: [] },
    review: { category: "forced", notes: [], winBefore: 50, winAfter: 50, loss: 0 },
  });
  assert.equal(forced, "This was the only legal move, so there was nothing to choose.");

  // Fool's mate: 1. f3 e5 2. g4 Qh4#
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
  const mate = explainMove({
    fen,
    move: play(fen, "Qh4#"),
    before: { pv: ["d8h4"] },
    after: { pv: [] },
    review: { category: "best", notes: [], winBefore: 100, winAfter: 100, loss: 0 },
  });
  assert.equal(mate, "Checkmate. The game is over.");
});
