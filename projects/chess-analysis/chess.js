/* =========================================================
   chess.js: the chess analysis app. This file is the "conductor":
   it holds the state, reacts to clicks and keys, and asks the
   other modules to do their part.

   This file is a JavaScript *module* (loaded with type="module").
   Modules "import" code from other files, like Python's import:
     vendor/chess.js : the chess.js library (chess rules + PGN reading)
     board.js        : drawing the board, pieces and highlights
     importer.js     : the Chess.com games panel (Phase 2)
     chesscom.js     : talking to the Chess.com API (used by importer.js)
     analysis.js     : asks Stockfish (engine.js) and remembers the answers (Phase 3)
     classify.js     : judges each move from the evaluations (Phase 4)
     review.js       : shows evaluations, move reviews and the game report
     sample-game.js  : a famous game shown before any import
   ========================================================= */

import { Chess } from "./vendor/chess.js";
import { analyseGame, cached, cancel, evaluate, forgetAll, remember, startEngine } from "./analysis.js";
import { drawArrow, drawBoard, focusSquare, moveFocus, pieceName, piecesFromFen, showPosition, sideToMove } from "./board.js";
import { formatTimeControl, openingFromUrl } from "./chesscom.js";
import { CATEGORIES, classifyMove, countCategories, formatEvaluation, winPercent } from "./classify.js";
import { explainMove, isSacrifice } from "./explain.js";
import { accuracyOf, findPhases, phaseAccuracy, phaseNotes, turningPoints } from "./gamereview.js";
import { createEvalGraph } from "./graph.js";
import { setupImporter } from "./importer.js";
import { showEngineOutput, showEvalBar, showGameReview, showMoveReview } from "./review.js";
import { SAMPLE_GAME } from "./sample-game.js";
import { setupStatsView } from "./statsview.js";
import { deleteAll, isSavingEnabled, saveGame } from "./storage.js";

/* ---------- 1. Loading a game ---------- */

/* chess.js reads the PGN, checks every move is legal and gives back the moves.
   With { verbose: true } each move is an object with from, to, san ("Nf3"),
   color, and the position before and after it as FEN.

   positions[0] is the start, positions[n] the position after move n.
   A "ply" is one move by one side, so 1. e4 e5 is two plies. */
function loadGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn); // throws an error if the PGN contains an illegal move
  const moves = chess.history({ verbose: true });

  return {
    pgn, // kept so a finished analysis can be saved (Phase 6)
    headers: chess.getHeaders(),
    moves,
    positions: [moves.length ? moves[0].before : chess.fen(), ...moves.map((move) => move.after)],
    reviews: new Map(), // ply → the engine's judgement of that move (Phase 4), filled in later
  };
}

/* ---------- 2. The game information ---------- */

// "1858.??.??" → "1858", "2026.11.03" → "3 Nov 2026" (PGN dates use dots and ?? for unknown parts)
function formatPgnDate(value) {
  if (!value) return "–";
  const [year, month, day] = value.split(".");
  if (!/^\d{4}$/.test(year)) return "–";
  if (!/^\d{2}$/.test(month)) return year;
  const hasDay = /^\d{2}$/.test(day);
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, hasDay ? Number(day) : 1));
  const options = hasDay
    ? { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
    : { month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-GB", options).format(date);
}

function formatResult(result) {
  if (result === "1-0") return "1–0 · White won";
  if (result === "0-1") return "0–1 · Black won";
  if (result === "1/2-1/2") return "½–½ · Draw";
  return "Not finished";
}

/* Fills the Game box from the PGN headers.
   Chess.com puts the opening in an ECOUrl header and the time control in seconds. */
function showGameInfo(headers, source) {
  const opening = headers.Opening || openingFromUrl(headers.ECOUrl);
  setText("game-result", formatResult(headers.Result));
  setText("game-opening", [headers.ECO, opening].filter(Boolean).join(" · ") || "–");
  setText("game-time-control", headers.TimeControl ? formatTimeControl(headers.TimeControl) : "–");
  setText("game-date", formatPgnDate(headers.UTCDate || headers.Date));

  // Where the game comes from: the sample, or a link back to Chess.com.
  const note = document.getElementById("game-source");
  if (source?.url) {
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open this game on Chess.com";
    note.replaceChildren(link);
  } else {
    note.textContent = "Sample game. Load your own games above.";
  }
}

/* The bar above the board shows the player whose pieces are at the top:
   Black normally, White when the board is flipped. */
function showPlayers(headers, orientation) {
  const players = {
    w: { name: headers.White || "White", elo: headers.WhiteElo, swatch: "is-white" },
    b: { name: headers.Black || "Black", elo: headers.BlackElo, swatch: "is-black" },
  };
  const top = orientation === "white" ? players.b : players.w;
  const bottom = orientation === "white" ? players.w : players.b;

  for (const [side, player] of [["top", top], ["bottom", bottom]]) {
    setText(`${side}-name`, player.name);
    setText(`${side}-meta`, player.elo && player.elo !== "?" ? `Rating ${player.elo}` : "");
    document.getElementById(`${side}-swatch`).className = `player-swatch ${player.swatch}`;
  }
}

function setText(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}

/* ---------- 3. The move lists ---------- */

// "9." before a White move, "9..." before a Black move. ply = the move's number counted in plies.
function moveNumber(ply) {
  return `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "." : "..."}`;
}

/* A move button: the move ("Nf3") and room for its review symbol ("?", "??"...),
   which render() fills in once the engine has judged the move. */
function moveButton(move, attributes) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "move";
  Object.assign(button.dataset, attributes);
  const san = document.createElement("span");
  san.textContent = move.san;
  const mark = document.createElement("span");
  mark.className = "move-mark";
  mark.setAttribute("aria-hidden", "true");
  button.append(san, mark);
  return button;
}

/* The game: a numbered list "1. e4 e5", "2. Nf3 d6", ...
   Every move is a button; data-ply remembers which position it jumps to. */
function buildMoveList(moves) {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < moves.length; i += 2) {
    const item = document.createElement("li");
    const number = document.createElement("span");
    number.className = "move-number";
    number.textContent = `${i / 2 + 1}.`;
    item.append(number);

    // White's move is at index i, Black's (if any) at i + 1.
    for (const index of [i, i + 1]) {
      if (moves[index]) item.append(moveButton(moves[index], { ply: index + 1 }));
    }
    fragment.append(item);
  }

  if (!moves.length) {
    const item = document.createElement("li");
    item.className = "panel-empty";
    item.textContent = "This game has no moves.";
    fragment.append(item);
  }
  elements.moveList.replaceChildren(fragment);
}

/* Your own line: the moves you played on the board, starting from a position of the game.
   Shown as one running line: "9... Nf6 10. Bxf7+ Ke7". */
function buildSideLine() {
  const { side } = app;
  elements.sideLine.hidden = !side;
  if (!side) return;

  const owner = side.kind === "engine" ? "Engine line" : "Your line";
  setText("side-line-title", `${owner} from ${moveNumber(side.fromPly + 1)}`);
  const items = side.moves.map((move, index) => {
    const item = document.createElement("li");
    const ply = side.fromPly + index + 1;
    // Number before every White move, and before the very first move if Black starts.
    if (move.color === "w" || index === 0) {
      const number = document.createElement("span");
      number.className = "move-number";
      number.textContent = moveNumber(ply);
      item.append(number);
    }
    item.append(moveButton(move, { sideIndex: index + 1 }));
    return item;
  });
  elements.sideMoves.replaceChildren(...items);
}

// Scrolls a list (not the whole page) so the current move is visible.
function keepInView(listElement, button) {
  const list = listElement.getBoundingClientRect();
  const item = button.getBoundingClientRect();
  if (item.top < list.top) listElement.scrollTop -= list.top - item.top;
  if (item.bottom > list.bottom) listElement.scrollTop += item.bottom - list.bottom;
}

/* ---------- 4. The app state ---------- */

/* The whole app state:
     game         the loaded game: headers, moves, positions
     ply          which position of the game is shown
     side         your own line: { fromPly, moves, positions } or null
     sideIndex    which move of your line is shown, or null when the game is shown
     orientation  "white" (White at the bottom) or "black"
     selected     the square of the selected piece, or null
     focus        the square that has the keyboard Tab stop
     promotion    a pawn move waiting for "which piece?": { from, to } or null
     engineOn     true once "Analyse this game" was pressed: every position shown gets evaluated
     analysing    true while a whole game is being analysed
   Every action changes the state and then calls render(), which makes the
   page match the state. This one-way flow (state → render) keeps bugs findable. */
const app = {
  game: null,
  source: null,
  ply: 0,
  side: null,
  sideIndex: null,
  orientation: "white",
  selected: null,
  focus: "e2",
  promotion: null,
  engineOn: false,
  analysing: false,
};

const elements = {
  board: document.getElementById("board"),
  arrows: document.getElementById("arrows"),
  evalBar: document.getElementById("eval-bar"),
  moveList: document.getElementById("move-list"),
  sideLine: document.getElementById("side-line"),
  sideMoves: document.getElementById("side-moves"),
  nav: document.querySelector(".move-nav"),
  announcer: document.getElementById("move-announcer"),
  promotion: document.getElementById("promotion"),
  analysis: document.querySelector(".analysis"),
  engine: {
    start: document.getElementById("engine-start"),
    analyse: document.getElementById("analyse-game"),
    progress: document.getElementById("engine-progress"),
    progressText: document.getElementById("progress-text"),
    progressBar: document.getElementById("progress-bar"),
    stop: document.getElementById("analyse-stop"),
    output: document.getElementById("engine-output"),
    score: document.getElementById("engine-score"),
    depth: document.getElementById("engine-depth"),
    best: document.getElementById("engine-best"),
    line: document.getElementById("engine-line"),
    linePlay: document.getElementById("engine-line-play"),
    error: document.getElementById("engine-error"),
  },
  reviewBlock: document.getElementById("review-block"),
  review: document.getElementById("move-review"),
  reportBlock: document.getElementById("report-block"),
  gameReview: {
    accuracyWhite: document.getElementById("accuracy-white"),
    accuracyBlack: document.getElementById("accuracy-black"),
    phaseTable: document.getElementById("phase-table"),
    turningPoints: document.getElementById("turning-points"),
    phaseNotes: document.getElementById("phase-notes"),
    table: document.getElementById("report-table"),
    moments: document.getElementById("key-moments"),
  },
  graphArea: document.getElementById("graph-area"),
  reportTable: document.getElementById("report-table"),
  moments: document.getElementById("key-moments"),
};

const isOnSideLine = () => app.sideIndex !== null;

// The position on the board right now, and the move that led to it.
function currentFen() {
  return isOnSideLine() ? app.side.positions[app.sideIndex] : app.game.positions[app.ply];
}

function currentMove() {
  return isOnSideLine() ? app.side.moves[app.sideIndex - 1] : app.game.moves[app.ply - 1];
}

/* ---------- 5. Actions ---------- */

// Shows position `ply` of the game (0 = start).
function goTo(ply) {
  app.ply = Math.max(0, Math.min(ply, app.game.moves.length));
  app.sideIndex = null;
  app.selected = null; // a selection belongs to one position, so it ends when the position changes
  render();
}

// Shows move `index` of your own line (1 = its first move).
function goToSide(index) {
  app.sideIndex = Math.max(1, Math.min(index, app.side.moves.length));
  app.selected = null;
  render();
}

// One step forwards (+1) or back (-1) in whichever line is shown.
function step(delta) {
  if (!isOnSideLine()) return goTo(app.ply + delta);
  const index = app.sideIndex + delta;
  if (index < 1) return goTo(app.side.fromPly); // stepping back out of your line returns to the game
  return goToSide(index);
}

function goToEnd() {
  if (isOnSideLine()) goToSide(app.side.moves.length);
  else goTo(app.game.moves.length);
}

// Turns the board round. The squares are drawn again, then render() puts the pieces back.
function flipBoard() {
  app.orientation = app.orientation === "white" ? "black" : "white";
  drawBoard(elements.board, app.orientation, app.focus);
  render();
}

/* A click (or Enter) on a square:
   - on a square the selected piece can go to → play that move
   - on a piece of the side to move → select it and show its legal moves
   - on the selected piece again, or anywhere else → clear the selection */
function activateSquare(square) {
  if (app.selected && app.selected !== square && tryMove(app.selected, square)) return;

  const fen = currentFen();
  const piece = piecesFromFen(fen)[square];
  const isOwnPiece = piece && piece[0] === sideToMove(fen);
  app.selected = isOwnPiece && square !== app.selected ? square : null;
  render();

  if (app.selected) {
    const count = legalTargets(fen, app.selected).size;
    announce(`${pieceName(piece)} on ${square} selected, ${count} legal ${count === 1 ? "move" : "moves"}`);
  }
}

/* Which squares can the piece on `square` move to in this position?
   chess.js knows every rule (checks, pins, castling, en passant), so we load the
   position into it and ask. A pawn that promotes has four moves to the same square
   (queen, rook, bishop, knight), so each target square is kept only once. */
function legalTargets(fen, square) {
  const targets = new Map(); // square name → is it a capture?
  for (const move of new Chess(fen).moves({ square, verbose: true })) {
    targets.set(move.to, Boolean(move.captured));
  }
  return targets;
}

// Plays from → to if it is legal. Returns false if it is not a legal move.
function tryMove(from, to) {
  const options = new Chess(currentFen()).moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (!options.length) return false;

  if (options.some((move) => move.promotion)) {
    openPromotion(from, to); // a pawn reached the last rank: ask which piece it becomes
  } else {
    playMove(options[0]);
  }
  return true;
}

/* Plays a move on the board.
   - If it is the move that was played in the game, simply follow the game.
   - Otherwise it starts (or continues) your own line from this position.
     There is one line at a time: a new one replaces the old one. */
function playMove(move) {
  app.selected = null;
  const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && a.promotion === b.promotion;

  if (!isOnSideLine()) {
    if (sameMove(app.game.moves[app.ply], move)) return goTo(app.ply + 1);
    app.side = { kind: "user", fromPly: app.ply, moves: [move], positions: [currentFen(), move.after] };
    app.sideIndex = 1;
  } else {
    const kept = app.sideIndex;
    if (sameMove(app.side.moves[kept], move)) return goToSide(kept + 1);
    app.side.kind = "user"; // a line you changed is yours, even if the engine started it
    app.side.moves = [...app.side.moves.slice(0, kept), move];
    app.side.positions = [...app.side.positions.slice(0, kept + 1), move.after];
    app.sideIndex = kept + 1;
  }

  buildSideLine();
  render();
}

function removeSideLine() {
  const fromPly = app.side.fromPly;
  app.side = null;
  buildSideLine();
  goTo(fromPly);
}

/* ---------- 6. Promotion: which piece? ---------- */

function openPromotion(from, to) {
  app.promotion = { from, to };
  const color = sideToMove(currentFen());
  elements.promotion.querySelectorAll("button").forEach((button) => {
    button.querySelector("img").src = `pieces/${color}${button.dataset.piece.toUpperCase()}.svg`;
  });
  elements.promotion.hidden = false;
  elements.promotion.querySelector("button").focus();
}

function closePromotion() {
  app.promotion = null;
  elements.promotion.hidden = true;
  focusSquare(elements.board, app.focus);
}

function choosePromotion(piece) {
  if (!app.promotion) return; // nothing is waiting for a choice
  const { from, to } = app.promotion;
  const move = new Chess(currentFen()).moves({ square: from, verbose: true }).find((m) => m.to === to && m.promotion === piece);
  closePromotion();
  if (move) playMove(move);
}

/* ---------- 7. Engine and move review (Phases 3 and 4) ---------- */

// A move in UCI form, the way Stockfish writes it: "g1f3", "e7e8q".
function uciOf(move) {
  return `${move.from}${move.to}${move.promotion || ""}`;
}

/* Stockfish answers in UCI ("c3b5 e7b4 b5c3"); people read normal notation ("Nxb5 Qb4+ Nc3").
   chess.js plays the moves from the position and gives back the full move objects. */
function engineMoves(fen, uciMoves, limit = 8) {
  const chess = new Chess(fen);
  const moves = [];
  for (const uci of uciMoves.slice(0, limit)) {
    try {
      moves.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }));
    } catch {
      break; // should not happen, but a broken line is simply cut off
    }
  }
  return moves;
}

/* The review of move number `ply` of the game (1 = the first move), or null while
   the position before or after it has not been evaluated yet. */
function reviewOf(ply) {
  // A finished review never changes, so it is kept (render() asks for every move, often).
  if (app.game.reviews.has(ply)) return app.game.reviews.get(ply);
  const review = computeReview(ply);
  if (review) app.game.reviews.set(ply, review);
  return review;
}

function computeReview(ply) {
  const move = app.game.moves[ply - 1];
  const before = cached(app.game.positions[ply - 1]);
  const after = cached(app.game.positions[ply]);
  if (!move || !before || !after) return null;

  const legalMoves = new Chess(app.game.positions[ply - 1]).moves().length;
  const result = classifyMove({
    mover: move.color,
    before: before.score,
    after: after.score,
    played: uciOf(move),
    best: before.bestMove,
    legalMoves,
  });
  const fen = app.game.positions[ply - 1];
  // A best or excellent move that gives up material and still keeps a good position: "Brilliant".
  if (isSacrifice({ fen, move, after, review: result })) result.category = "brilliant";

  const bestSan = before.bestMove ? engineMoves(fen, [before.bestMove], 1)[0]?.san : null;
  // The "Why?" text: what the engine's lines show happening on the board.
  const why = explainMove({ fen, move, before, after, review: result });
  return { ...result, mover: move.color, san: move.san, bestSan, why, before: before.score, after: after.score };
}

/* Starts Stockfish (if needed) and analyses every position of the game. While it runs,
   each finished position updates the page, so the bar and the marks fill in live. */
async function analyseCurrentGame() {
  const { engine } = elements;
  app.engineOn = true;
  app.analysing = true;
  setText("forget-status", "");
  engine.error.hidden = true;
  engine.start.hidden = true;
  engine.progress.hidden = false;
  engine.progressText.textContent = "Starting Stockfish…";
  engine.progressBar.value = 0;

  try {
    const game = app.game;
    // A saved game (Phase 6) already has every evaluation: then the engine is not needed at all.
    const needsEngine = game.positions.some((fen) => !cached(fen));
    if (needsEngine) await startEngine();
    const complete = await analyseGame(game.positions, (done, total) => {
      if (app.game !== game) return;
      engine.progressText.textContent = `Analysing position ${done} of ${total}…`;
      engine.progressBar.value = Math.round((done / total) * 100);
      render();
    });
    if (complete && app.game === game) {
      app.analysing = false;
      engine.progress.hidden = true;
      announce("Analysis finished. The game review is ready.");
      render();
      saveIfEnabled();
    }
  } catch (error) {
    console.error(error);
    app.engineOn = false;
    app.analysing = false;
    engine.progress.hidden = true;
    engine.start.hidden = false;
    engine.error.textContent = "Stockfish could not run in this browser. A recent Chrome, Edge, Firefox or Safari is needed.";
    engine.error.hidden = false;
  }
}

function stopAnalysis() {
  cancel();
  app.analysing = false;
  elements.engine.progress.hidden = true;
  elements.engine.start.hidden = false;
  elements.engine.analyse.textContent = "Continue the analysis";
  render(); // the position on screen is still evaluated (engineOn stays true)
}

/* "Forget my data": everything this page keeps is deleted. The engine is shut down,
   every evaluation and move review is removed, and the importer forgets the username and
   the downloaded games. Only the browser's own file cache stays: a web page cannot delete that. */
function forgetData() {
  forgetAll();
  importer.forget();
  deleteAll(); // saved games and the "remember" switch (Phase 6)
  statsView.reset();
  app.engineOn = false;
  app.analysing = false;
  app.game.reviews.clear();

  const { engine } = elements;
  engine.progress.hidden = true;
  engine.error.hidden = true;
  engine.start.hidden = false;
  engine.analyse.textContent = "Analyse this game";
  render();

  setText("forget-status", "Done. Saved games, username, analyses and downloaded games are deleted from this page.");
}

/* ---------- 8. Game review and saved games (Phases 5 and 6) ---------- */

/* Everything the game review needs, or null while some move is not judged yet. */
function buildGameReview() {
  const { moves, positions, headers } = app.game;
  const reviews = moves.map((_, index) => reviewOf(index + 1));
  if (!app.engineOn || !reviews.length || !reviews.every(Boolean)) return null;

  const evaluations = positions.map((fen) => cached(fen).score);
  const chances = evaluations.map(winPercent);
  const phases = findPhases(positions);
  const own = (player) => reviews.filter((review) => review.mover === player);

  return {
    reviews,
    chances,
    accuracy: { w: accuracyOf(own("w")), b: accuracyOf(own("b")) },
    phaseAccuracy: { w: phaseAccuracy(reviews, "w", phases), b: phaseAccuracy(reviews, "b", phases) },
    turningPoints: turningPoints(chances).map((point) => ({ ...point, san: moves[point.ply - 1].san })),
    notes: phaseNotes(evaluations, phases, headers.Result),
  };
}

/* The graph: White's chance after every move that has been evaluated so far
   (null for the rest), so it grows while the analysis runs. */
function renderGraph() {
  elements.graphArea.hidden = !app.engineOn;
  if (!app.engineOn) return;

  const { moves, positions } = app.game;
  const chances = positions.map((fen) => {
    const result = cached(fen);
    return result ? winPercent(result.score) : null;
  });
  const marks = moves.map((_, index) => ({ ply: index + 1, category: reviewOf(index + 1)?.category }));

  // The graph in words, for screen readers: start, end, lowest and highest point.
  const known = chances.map((chance, ply) => ({ chance, ply })).filter((point) => point.chance != null);
  if (known.length > 1) {
    const low = known.reduce((a, b) => (b.chance < a.chance ? b : a));
    const high = known.reduce((a, b) => (b.chance > a.chance ? b : a));
    const at = (point) => (point.ply === 0 ? "at the start" : `after ${moveNumber(point.ply)} ${moves[point.ply - 1].san}`);
    document.getElementById("eval-graph").setAttribute(
      "aria-label",
      `Graph of White's winning chance: ${Math.round(known[0].chance)} % at the start, ` +
        `${Math.round(known.at(-1).chance)} % ${at(known.at(-1))}. ` +
        `Lowest ${Math.round(low.chance)} % ${at(low)}, highest ${Math.round(high.chance)} % ${at(high)}.`,
    );
  }

  graph.update({
    chances,
    current: isOnSideLine() ? app.side.fromPly : app.ply,
    marks,
    describe(ply) {
      if (ply === 0) return `Start · ${formatEvaluation(cached(positions[0]).score)}`;
      const review = reviewOf(ply);
      const parts = [`${moveNumber(ply)} ${moves[ply - 1].san}`, formatEvaluation(cached(positions[ply]).score)];
      if (review) parts.push(CATEGORIES[review.category].label);
      return parts.join(" · ");
    },
  });
}

// A stable id for the game: Chess.com's own id, or a short checksum of the PGN text.
function gameId() {
  if (app.source?.id) return app.source.id;
  let hash = 0;
  for (const char of app.game.moves.map((m) => m.san).join(" ")) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return `pgn-${(hash >>> 0).toString(36)}`;
}

/* Saves the finished analysis, if the visitor switched saving on.
   Only what is needed to show it again: the PGN, the evaluations (without long lines)
   and the numbers for the statistics. */
function saveIfEnabled() {
  if (!isSavingEnabled()) return;
  const review = buildGameReview();
  if (!review) return;

  const { headers, positions } = app.game;
  saveGame({
    id: gameId(),
    savedAt: Date.now(),
    username: app.source?.username || null,
    userColor: app.source?.userColor || null,
    outcome: app.source?.outcome || null,
    timeClass: app.source?.timeClass || null,
    url: app.source?.url || null,
    white: headers.White || "White",
    black: headers.Black || "Black",
    result: headers.Result || "*",
    pgn: app.game.pgn,
    accuracy: review.accuracy,
    phaseAccuracy: review.phaseAccuracy,
    counts: { w: countCategories(review.reviews, "w"), b: countCategories(review.reviews, "b") },
    evaluations: positions.map((fen) => {
      const result = cached(fen);
      return { score: result.score, bestMove: result.bestMove, pv: result.pv.slice(0, 6), depth: result.depth };
    }),
  });
  statsView.refresh(app.source?.username);
}

/* Opens a saved game: its evaluations go straight into the memory, so the whole
   review appears at once, without the engine. */
function openSavedGame(record) {
  try {
    const { positions } = loadGame(record.pgn);
    positions.forEach((fen, index) => {
      const saved = record.evaluations?.[index];
      if (saved) remember(fen, saved);
    });
    app.engineOn = true;
    showGame(record.pgn, {
      id: record.id,
      username: record.username,
      userColor: record.userColor,
      outcome: record.outcome,
      timeClass: record.timeClass,
      url: record.url,
    });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    elements.analysis.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  } catch (error) {
    console.error(error);
    setText("move-status", "This saved game could not be opened.");
  }
}

/* The engine's suggested line from the position on screen, shown as a side line you
   can step through. */
function showEngineLine() {
  const result = cached(currentFen());
  if (!result?.pv.length) return;
  const moves = engineMoves(currentFen(), result.pv, 12);
  if (!moves.length) return;

  if (isOnSideLine()) {
    const kept = app.sideIndex;
    app.side = {
      kind: "engine",
      fromPly: app.side.fromPly,
      moves: [...app.side.moves.slice(0, kept), ...moves],
      positions: [...app.side.positions.slice(0, kept + 1), ...moves.map((m) => m.after)],
    };
    app.sideIndex = kept + 1;
  } else {
    app.side = { kind: "engine", fromPly: app.ply, moves, positions: [currentFen(), ...moves.map((m) => m.after)] };
    app.sideIndex = 1;
  }
  app.selected = null;
  buildSideLine();
  render();
}

/* Shows everything the engine knows about the position on screen. If the engine is on
   and this position is new (e.g. in your own line), it is evaluated first, urgently. */
function renderEngine(fen) {
  const result = cached(fen);
  const { engine } = elements;

  showEvalBar(elements.evalBar, result?.score);
  elements.evalBar.classList.toggle("is-flipped", app.orientation === "black");
  drawArrow(elements.arrows, result?.bestMove || null, app.orientation);

  engine.output.hidden = !app.engineOn;
  if (app.engineOn) {
    showEngineOutput(engine, result, result ? engineMoves(fen, result.pv).map((m) => m.san) : []);
    if (!result) {
      evaluate(fen, { urgent: true })
        .then((answer) => {
          if (answer && currentFen() === fen) render();
        })
        .catch(() => {});
    }
  }

  // The review of the move that led here (only for moves of the game itself).
  const review = !isOnSideLine() && app.ply > 0 ? reviewOf(app.ply) : null;
  elements.reviewBlock.hidden = !app.engineOn || isOnSideLine() || app.ply === 0;
  if (!elements.reviewBlock.hidden) showMoveReview(elements.review, review);

  // Review symbols in the move list.
  elements.moveList.querySelectorAll(".move").forEach((button) => {
    const moveReview = reviewOf(Number(button.dataset.ply));
    const mark = button.querySelector(".move-mark");
    const san = button.firstElementChild.textContent;
    button.dataset.category = moveReview ? moveReview.category : "";
    mark.textContent = moveReview ? CATEGORIES[moveReview.category]?.symbol ?? "" : "";
    if (moveReview) button.setAttribute("aria-label", `${san}, ${CATEGORIES[moveReview.category].label.toLowerCase()}`);
    else button.removeAttribute("aria-label");
  });

  // The game review appears when every move has been judged; the graph grows while it runs.
  const report = buildGameReview();
  elements.reportBlock.hidden = !report;
  if (report) showGameReview(elements.gameReview, report, goTo);
  renderGraph();
}

/* ---------- 9. Render ---------- */

// Describes the shown position in words, e.g. "after 5. Qxf3" or "your line, after 9... Nf6".
function describePosition() {
  const move = currentMove();
  if (!move) return "start position";
  const ply = isOnSideLine() ? app.side.fromPly + app.sideIndex : app.ply;
  return `${isOnSideLine() ? "your line, " : ""}after ${moveNumber(ply)} ${move.san}`;
}

// Screen readers read the announcer out whenever its text changes, so only real changes are written.
function announce(text) {
  if (elements.announcer.textContent !== text) elements.announcer.textContent = text;
}

function render() {
  const fen = currentFen();
  const targets = app.selected ? legalTargets(fen, app.selected) : new Map();

  // The review symbol of the move that led here (★, ?!, ??...), drawn on the square the move
  // went to, so the verdict is visible on the board without scrolling to the panel.
  const review = !isOnSideLine() && app.ply > 0 ? reviewOf(app.ply) : null;
  const badge = review
    ? {
        square: app.game.moves[app.ply - 1].to,
        category: review.category,
        symbol: CATEGORIES[review.category]?.symbol ?? "",
        label: CATEGORIES[review.category]?.label.toLowerCase() ?? "",
      }
    : null;

  showPosition(elements.board, fen, { lastMove: currentMove(), selected: app.selected, targets, focus: app.focus, badge });
  showPlayers(app.game.headers, app.orientation);

  // Board description for screen readers, and a spoken update after every step.
  const description = describePosition();
  const bottomSide = app.orientation === "white" ? "White" : "Black";
  elements.board.setAttribute("aria-label", `Chessboard, ${description}, ${bottomSide} at the bottom`);
  if (!app.selected) announce(description);

  // Mark the current move: in the game list, or in your line.
  const markCurrent = (button, isCurrent, list) => {
    button.classList.toggle("is-current", isCurrent);
    if (isCurrent) {
      button.setAttribute("aria-current", "step");
      keepInView(list, button);
    } else {
      button.removeAttribute("aria-current");
    }
  };
  elements.moveList.querySelectorAll(".move").forEach((button) => {
    markCurrent(button, !isOnSideLine() && Number(button.dataset.ply) === app.ply, elements.moveList);
  });
  elements.sideMoves.querySelectorAll(".move").forEach((button) => {
    markCurrent(button, isOnSideLine() && Number(button.dataset.sideIndex) === app.sideIndex, elements.sideMoves);
  });

  // Buttons that cannot go further are switched off. The flip button is always available.
  const atStart = !isOnSideLine() && app.ply === 0;
  const atEnd = isOnSideLine() ? app.sideIndex === app.side.moves.length : app.ply === app.game.moves.length;
  elements.nav.querySelectorAll("button").forEach((button) => {
    const action = button.dataset.action;
    if (action === "flip") {
      button.disabled = false;
      button.setAttribute("aria-pressed", String(app.orientation === "black"));
    } else {
      button.disabled = action === "first" || action === "previous" ? atStart : atEnd;
    }
  });

  renderEngine(fen);
}

/* ---------- 10. Showing a new game ---------- */

/* Loads a game into the app. `source` is the Chess.com game summary (or null for the
   sample); its userColor puts the player's own pieces at the bottom of the board. */
function showGame(pgn, source = null) {
  const game = loadGame(pgn); // may throw: the caller decides how to report that
  cancel(); // the engine stops working on the previous game
  app.game = game;
  app.source = source;
  app.ply = 0;
  app.side = null;
  app.sideIndex = null;
  app.selected = null;
  app.orientation = source?.userColor || "white";
  app.focus = app.orientation === "white" ? "e2" : "e7";

  drawBoard(elements.board, app.orientation, app.focus);
  showGameInfo(game.headers, source);
  buildMoveList(game.moves);
  buildSideLine();
  setText("move-status", "");
  elements.engine.analyse.textContent = "Analyse this game";
  render();

  // Once the engine is on, every newly loaded game is analysed straight away.
  if (app.engineOn) analyseCurrentGame();
  else elements.engine.start.hidden = false;
}

/* ---------- 11. Input: buttons, lists, board, keyboard ---------- */

function setupControls() {
  // One listener on the button group handles all its buttons ("event delegation").
  elements.nav.addEventListener("click", (event) => {
    const action = event.target.closest("button")?.dataset.action;
    if (action === "flip") flipBoard();
    if (action === "first") goTo(0);
    if (action === "previous") step(-1);
    if (action === "next") step(1);
    if (action === "last") goToEnd();
  });

  elements.moveList.addEventListener("click", (event) => {
    const button = event.target.closest(".move");
    if (button) goTo(Number(button.dataset.ply));
  });

  elements.sideMoves.addEventListener("click", (event) => {
    const button = event.target.closest(".move");
    if (button) goToSide(Number(button.dataset.sideIndex));
  });

  document.getElementById("side-line-remove").addEventListener("click", removeSideLine);

  elements.engine.analyse.addEventListener("click", analyseCurrentGame);
  elements.engine.stop.addEventListener("click", stopAnalysis);
  elements.engine.linePlay.addEventListener("click", showEngineLine);
  document.getElementById("forget-data").addEventListener("click", forgetData);

  // One listener for all 64 squares: find which square was clicked from data-square.
  elements.board.addEventListener("click", (event) => {
    const square = event.target.closest(".square");
    if (!square) return;
    app.focus = square.dataset.square;
    activateSquare(square.dataset.square);
  });

  // Keyboard on the board: arrows move between squares, Enter or Space selects / moves.
  elements.board.addEventListener("keydown", (event) => {
    const square = event.target.closest(".square");
    if (!square) return;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      app.focus = moveFocus(elements.board, square.dataset.square, event.key);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      app.focus = square.dataset.square;
      activateSquare(square.dataset.square);
    }
  });

  elements.promotion.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button) choosePromotion(button.dataset.piece);
  });

  /* Anywhere else on the page: ← → step through the moves, Home and End jump to the
     start and the end, Escape cancels a selection or the promotion choice.
     (No single-letter shortcuts: they clash with screen reader keys, WCAG 2.1.4.) */
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === "Escape") {
      if (app.promotion) closePromotion();
      else if (app.selected) {
        app.selected = null;
        render();
      }
      return;
    }

    const target = event.target;
    if (target instanceof Element) {
      if (target.closest("input, textarea, select, .board, .promotion")) return; // those keys belong to the field or the board
    }
    if (app.promotion) return;

    const actions = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => goTo(0), End: goToEnd };
    if (!(event.key in actions)) return;
    event.preventDefault();
    actions[event.key]();
  });
}

/* ---------- Start ---------- */
let importer = { forget() {} }; // replaced by the real importer below
let statsView = { refresh() {}, reset() {} }; // replaced below
let graph = { update() {} }; // replaced below
// Modules always run after the HTML has loaded, so every element exists here.
if (elements.board) {
  graph = createEvalGraph(document.getElementById("eval-graph"), goTo);

  // Phase 6: the statistics panel. Switching saving on saves the current game at once
  // if its analysis is already finished.
  statsView = setupStatsView({
    onToggle(on) {
      if (on) saveIfEnabled();
    },
    onOpen: openSavedGame,
  });

  try {
    showGame(SAMPLE_GAME);
    setupControls();
  } catch (error) {
    // If the sample cannot be read, say so instead of showing a broken board.
    console.error(error);
    drawBoard(elements.board);
    elements.moveList.replaceChildren();
    setText("move-status", "The sample game could not be loaded. The browser console (F12) shows why.");
  }

  // Phase 2: picking a Chess.com game loads it here and brings the board into view.
  importer = setupImporter({
    onGameSelected(game) {
      try {
        showGame(game.pgn, game);
        statsView.refresh(game.username); // show this player's statistics, if any are saved
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        elements.analysis.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      } catch (error) {
        console.error(error);
        setText("move-status", "This game could not be read. It may use moves or a start position this app does not support yet.");
      }
    },
  });
}
