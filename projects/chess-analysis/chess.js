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
     sample-game.js  : a famous game shown before any import
   ========================================================= */

import { Chess } from "./vendor/chess.js";
import { drawBoard, focusSquare, moveFocus, pieceName, piecesFromFen, showPosition, sideToMove } from "./board.js";
import { formatTimeControl, openingFromUrl } from "./chesscom.js";
import { setupImporter } from "./importer.js";
import { SAMPLE_GAME } from "./sample-game.js";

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
    headers: chess.getHeaders(),
    moves,
    positions: [moves.length ? moves[0].before : chess.fen(), ...moves.map((move) => move.after)],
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

function moveButton(move, attributes) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "move";
  Object.assign(button.dataset, attributes);
  button.textContent = move.san;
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

  setText("side-line-title", `Your line from ${moveNumber(side.fromPly + 1)}`);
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
};

const elements = {
  board: document.getElementById("board"),
  moveList: document.getElementById("move-list"),
  sideLine: document.getElementById("side-line"),
  sideMoves: document.getElementById("side-moves"),
  nav: document.querySelector(".move-nav"),
  announcer: document.getElementById("move-announcer"),
  promotion: document.getElementById("promotion"),
  analysis: document.querySelector(".analysis"),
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
    app.side = { fromPly: app.ply, moves: [move], positions: [currentFen(), move.after] };
    app.sideIndex = 1;
  } else {
    const kept = app.sideIndex;
    if (sameMove(app.side.moves[kept], move)) return goToSide(kept + 1);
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

/* ---------- 7. Render ---------- */

// Describes the shown position in words, e.g. "after 5. Qxf3" or "your line, after 9... Nf6".
function describePosition() {
  const move = currentMove();
  if (!move) return "start position";
  const ply = isOnSideLine() ? app.side.fromPly + app.sideIndex : app.ply;
  return `${isOnSideLine() ? "your line, " : ""}after ${moveNumber(ply)} ${move.san}`;
}

function announce(text) {
  elements.announcer.textContent = text;
}

function render() {
  const fen = currentFen();
  const targets = app.selected ? legalTargets(fen, app.selected) : new Map();

  showPosition(elements.board, fen, { lastMove: currentMove(), selected: app.selected, targets, focus: app.focus });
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
}

/* ---------- 8. Showing a new game ---------- */

/* Loads a game into the app. `source` is the Chess.com game summary (or null for the
   sample); its userColor puts the player's own pieces at the bottom of the board. */
function showGame(pgn, source = null) {
  const game = loadGame(pgn); // may throw: the caller decides how to report that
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
  render();
}

/* ---------- 9. Input: buttons, lists, board, keyboard ---------- */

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
// Modules always run after the HTML has loaded, so every element exists here.
if (elements.board) {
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
  setupImporter({
    onGameSelected(game) {
      try {
        showGame(game.pgn, game);
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        elements.analysis.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      } catch (error) {
        console.error(error);
        setText("move-status", "This game could not be read. It may use moves or a start position this app does not support yet.");
      }
    },
  });
}
