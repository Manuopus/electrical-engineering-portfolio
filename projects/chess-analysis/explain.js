/* =========================================================
   explain.js: WHY was a move good or bad? (Phase 7 addition)

   The engine only gives numbers and lines of moves. This file turns
   them into a sentence by looking at what actually happens on the
   board in those lines, with simple, checkable rules:
     - does the opponent's best answer win material?
     - does the opponent now have a forced checkmate?
     - would the best move have won material or forced mate?
     - did the move give up material and still keep a good position
       (a sacrifice → "Brilliant")?
   It is pure (no page code) and tested in tests/explain.test.mjs.
   It explains what the engine's lines show; it does not "understand"
   plans the way a human coach does.
   ========================================================= */

import { Chess } from "./vendor/chess.js";

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const SIDE = { w: "White", b: "Black" };

/* Material balance from one player's side: their pieces minus the opponent's,
   with pawn = 1, knight and bishop = 3, rook = 5, queen = 9. */
export function materialBalance(fen, player) {
  let balance = 0;
  for (const char of fen.split(" ")[0]) {
    const value = VALUES[char.toLowerCase()];
    if (value === undefined) continue;
    const owner = char === char.toUpperCase() ? "w" : "b";
    balance += owner === player ? value : -value;
  }
  return balance;
}

/* Plays a list of UCI moves ("g1f3") from a position. Returns the move objects
   (with san, captured, after) that could be played; stops at the first illegal one. */
export function playLine(fen, uciMoves, limit = Infinity) {
  const chess = new Chess(fen);
  const moves = [];
  for (const uci of uciMoves.slice(0, limit)) {
    try {
      moves.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }));
    } catch {
      break;
    }
  }
  return moves;
}

const article = (word) => (/^[aeiou]/.test(word) ? "an" : "a");
const sanLine = (moves) => moves.map((m) => m.san).join(" ");

/* How much material the mover is down after their move and the next two half-moves of the
   engine's line (the opponent's best answer and the mover's best reply).
   Two half-moves are enough to see a piece being taken and not taken back. */
function materialChange(fenBefore, playedMove, afterPv, mover) {
  const line = playLine(playedMove.after, afterPv, 2);
  const end = line.length ? line.at(-1).after : playedMove.after;
  return { change: materialBalance(end, mover) - materialBalance(fenBefore, mover), line };
}

/* Is this move a sacrifice that works? ("Brilliant")
   All of these must be true:
     1. it is the engine's best move or within 2 points of it (best or excellent)
     2. it gives up material: 2 points or more after the opponent's best answer and the reply
        (a piece for a pawn, or more)
     3. the position is still good afterwards: the mover keeps a winning chance of 50 % or more
     4. the game was not already completely won (winning chance under 97 % before),
        because giving away material in a won position is not a real sacrifice,
        UNLESS the sacrifice forces checkmate (like Morphy's 16. Qb8+ in the sample game) */
export function isSacrifice({ fen, move, after, review }) {
  if (!["best", "excellent"].includes(review.category)) return false;
  const forcesMate = after.score && "mate" in after.score && (move.color === "w" ? after.score.mate > 0 : after.score.mate < 0);
  if ((review.winBefore >= 97 && !forcesMate) || review.winAfter < 50) return false;
  const { change } = materialChange(fen, move, after.pv || [], move.color);
  return change <= -2;
}

/* The explanation in words.
     fen      the position before the move
     move     the move played (chess.js move object: san, color, captured, after...)
     before   engine result for the position before: { score, bestMove, pv }
     after    engine result for the position after:  { score, pv }
     review   the classification: { category, notes, winBefore, winAfter, loss }
   Returns one or two sentences. */
export function explainMove({ fen, move, before, after, review }) {
  const mover = SIDE[move.color];
  const opponent = SIDE[move.color === "w" ? "b" : "w"];
  const chances = `${mover}'s winning chance goes from ${Math.round(review.winBefore)} % to ${Math.round(review.winAfter)} %.`;
  const bestLine = playLine(fen, before.pv || [], 4);
  const bestSan = bestLine[0]?.san;
  const answerLine = playLine(move.after, after.pv || [], 4);
  const answer = answerLine[0];

  switch (review.category) {
    case "forced":
      return "This was the only legal move, so there was nothing to choose.";

    case "brilliant": {
      const taken = answer?.captured ? `${article(NAMES[answer.captured])} ${NAMES[answer.captured]}` : "material";
      return (
        `A sacrifice that works: ${move.san} gives up ${taken}` +
        (answer ? ` (${opponent} can take with ${answer.san})` : "") +
        `, but ${mover} keeps a ${Math.round(review.winAfter)} % winning chance.` +
        (answerLine.length > 1 ? ` The engine's line: ${sanLine(answerLine)}.` : "")
      );
    }

    case "best": {
      if (move.san.endsWith("#")) return "Checkmate. The game is over.";
      if (review.notes.includes("missed-mate")) break; // handled below with the errors
      const capture = move.captured ? ` It takes ${article(NAMES[move.captured])} ${NAMES[move.captured]}.` : "";
      return `This is Stockfish's first choice in this position.${capture}`;
    }

    case "excellent":
      return `Almost as strong as the engine's choice${bestSan ? `, ${bestSan}` : ""}: the difference is under 2 points of winning chance.`;

    case "good":
      return `A reasonable move, but ${bestSan || "the engine's move"} was more precise. ${chances}`;

    default:
      break; // inaccuracy, mistake, blunder: find the reason below
  }

  // 1. The opponent can now force checkmate.
  if (review.notes.includes("allows-mate")) {
    return `After ${move.san}, ${opponent} can force checkmate: ${sanLine(answerLine)}. ${chances}`;
  }

  // 2. A forced checkmate was missed.
  if (review.notes.includes("missed-mate")) {
    return `${bestSan} would have forced checkmate (${sanLine(bestLine)}). ${chances}`;
  }

  // 3. The move loses material: the opponent's best answer wins something that is not won back.
  const { change, line } = materialChange(fen, move, after.pv || [], move.color);
  if (change <= -1 && line[0]) {
    const lost = line[0].captured
      ? `${article(NAMES[line[0].captured])} ${NAMES[line[0].captured]}`
      : `${-change} ${-change === 1 ? "point" : "points"} of material`;
    return `It loses ${lost}: ${opponent} answers ${line[0].san}. Better was ${bestSan}. ${chances}`;
  }

  // 4. The best move would have won material.
  const bestGain = bestLine.length
    ? materialBalance(bestLine[Math.min(2, bestLine.length - 1)].after, move.color) - materialBalance(fen, move.color)
    : 0;
  if (bestGain >= 2) {
    const won = bestLine.slice(0, 3).filter((m) => m.color === move.color && m.captured).sort((a, b) => VALUES[b.captured] - VALUES[a.captured])[0];
    const piece = won ? `${article(NAMES[won.captured])} ${NAMES[won.captured]}` : "material";
    return `${bestSan} would have won ${piece} (${sanLine(bestLine.slice(0, 3))}). ${chances}`;
  }

  // 5. No material changes hands: the position simply gets worse.
  const reply = answer ? `It allows ${answer.san}, which is strong. ` : "";
  return `${reply}Better was ${bestSan}${bestLine.length > 1 ? ` (${sanLine(bestLine)})` : ""}. ${chances}`;
}
