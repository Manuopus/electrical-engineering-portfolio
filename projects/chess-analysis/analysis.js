/* =========================================================
   analysis.js: between the app and the engine.
   - remembers every evaluated position (so nothing is calculated twice)
   - answers checkmate and stalemate itself (no engine needed)
   - turns the engine's scores into White's point of view
   - analyses a whole game, position by position, and reports progress
   ========================================================= */

import { Chess } from "./vendor/chess.js";
import { Engine } from "./engine.js";

export const DEPTH = 16; // how deep Stockfish searches each position (in half-moves)

const engine = new Engine();
const cache = new Map(); // FEN → { score (White's view), bestMove, pv, depth }
let generation = 0; // increases when work is cancelled, so late answers are ignored

/* The result for a position if it is already known, otherwise undefined. */
export function cached(fen) {
  return cache.get(fen);
}

/* Puts a known result into the memory, e.g. from a saved game (Phase 6),
   so the position does not need the engine again. */
export function remember(fen, result) {
  cache.set(fen, result);
}

/* Positions that need no engine: the game is over on the board. */
function finishedPosition(fen) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    // The side to move is checkmated, so the other side has won.
    const winner = chess.turn() === "w" ? "b" : "w";
    return { score: { mate: 0, winner }, bestMove: null, pv: [], depth: 0 };
  }
  if (chess.isDraw()) {
    // stalemate, insufficient material, threefold repetition or the 50-move rule
    return { score: { cp: 0 }, bestMove: null, pv: [], depth: 0 };
  }
  return null;
}

/* UCI scores are from the side to move. Black to move and "+50" means Black is better,
   which from White's point of view is −50. */
function toWhiteView(score, fen) {
  const blackToMove = fen.split(" ")[1] === "b";
  if (!blackToMove) return score;
  return "mate" in score ? { mate: -score.mate } : { cp: -score.cp };
}

/* Evaluates one position and remembers the result.
   urgent: true = the position on screen, which goes before the rest of a game analysis. */
export async function evaluate(fen, { urgent = false } = {}) {
  if (cache.has(fen)) return cache.get(fen);

  const finished = finishedPosition(fen);
  if (finished) {
    cache.set(fen, finished);
    return finished;
  }

  const startedIn = generation;
  const raw = await engine.analyse(fen, { depth: DEPTH, urgent });
  if (!raw || startedIn !== generation) return null; // cancelled in the meantime

  const result = { score: toWhiteView(raw.score, fen), bestMove: raw.bestMove, pv: raw.pv, depth: raw.depth };
  cache.set(fen, result);
  return result;
}

/* Analyses every position of a game. onProgress(done, total) is called after each one.
   Resolves with true when everything is done, false if it was cancelled. */
export async function analyseGame(positions, onProgress) {
  const startedIn = generation;
  const total = positions.length;
  let done = 0;

  const jobs = positions.map(async (fen) => {
    const result = await evaluate(fen);
    if (startedIn !== generation || !result) return;
    done += 1;
    onProgress(done, total);
  });
  await Promise.all(jobs);
  return startedIn === generation;
}

/* Stops everything that is waiting (a new game was loaded, or "Stop" was pressed). */
export function cancel() {
  generation += 1;
  engine.clear();
}

/* "Forget my data": stops the engine, frees its memory and deletes every stored evaluation. */
export function forgetAll() {
  generation += 1;
  engine.terminate();
  cache.clear();
}

/* Downloads and starts Stockfish. Rejects if this browser cannot run it. */
export function startEngine() {
  return engine.start();
}
