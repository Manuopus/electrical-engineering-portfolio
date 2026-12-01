/* =========================================================
   chess.js: the chess analysis app (frontend).
   Phase 1, step 2: load a sample game, draw its pieces and
   step through the moves with buttons, the move list or arrow keys.

   This file is a JavaScript *module* (loaded with type="module").
   Modules can "import" code from other files, like Python's import.
     vendor/chess.js  : the chess.js library (chess rules + PGN reading)
     sample-game.js   : one game in PGN, until Chess.com import works
   ========================================================= */

import { Chess } from "./vendor/chess.js";
import { SAMPLE_GAME } from "./sample-game.js";

// The eight files (columns) of a chessboard, from White's left to right.
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

// The eight ranks (rows), from White's side (1) to Black's side (8).
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8];

/* ---------- 1. Drawing the empty board ---------- */

/* Is a square light or dark?
   a1 is dark. Moving one square in any straight direction changes the colour,
   so the colour depends only on whether (file number + rank) is even or odd.
   a1: 0 + 1 = 1 (odd) → dark.   h1: 7 + 1 = 8 (even) → light. */
function isLightSquare(fileIndex, rank) {
  return (fileIndex + rank) % 2 === 0;
}

/* Builds the 64 squares inside the board element.
   orientation "white" puts White at the bottom (rank 8 drawn first, at the top);
   "black" flips the board. The CSS grid places the squares in reading order:
   left to right, top to bottom. */
function drawBoard(boardElement, orientation = "white") {
  const ranksTopToBottom = orientation === "white" ? [...RANKS].reverse() : RANKS;
  const filesLeftToRight = orientation === "white" ? FILES : [...FILES].reverse();

  // Build everything in a fragment first, then add it to the page in one go.
  const fragment = document.createDocumentFragment();

  ranksTopToBottom.forEach((rank, row) => {
    filesLeftToRight.forEach((file, column) => {
      const fileIndex = FILES.indexOf(file);
      const square = document.createElement("div");

      square.className = `square ${isLightSquare(fileIndex, rank) ? "is-light" : "is-dark"}`;
      square.dataset.square = `${file}${rank}`; // e.g. data-square="e4", used to place pieces

      // Rank numbers down the left edge, file letters along the bottom edge.
      if (column === 0) square.append(coordinate(rank, "coord-rank"));
      if (row === 7) square.append(coordinate(file, "coord-file"));

      fragment.append(square);
    });
  });

  boardElement.replaceChildren(fragment);
}

// A small label such as "4" or "e" in the corner of a square.
function coordinate(text, className) {
  const label = document.createElement("span");
  label.className = `coord ${className}`;
  label.textContent = text;
  return label;
}

/* ---------- 2. Reading a position (FEN) ---------- */

/* A FEN string describes one position in one line of text, for example the start:
     rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
   The first part lists the ranks from 8 down to 1, separated by "/".
   A letter is a piece (capital = White, small = Black: k king, q queen,
   r rook, b bishop, n knight, p pawn). A digit is that many empty squares.
   This function turns it into { e1: "wK", d8: "bQ", ... }. */
function piecesFromFen(fen) {
  const placement = fen.split(" ")[0];
  const pieces = {};

  placement.split("/").forEach((row, index) => {
    const rank = 8 - index; // the first row in a FEN is rank 8
    let fileIndex = 0;

    for (const char of row) {
      if (char >= "1" && char <= "8") {
        fileIndex += Number(char); // skip that many empty squares
        continue;
      }
      const color = char === char.toUpperCase() ? "w" : "b";
      pieces[`${FILES[fileIndex]}${rank}`] = color + char.toUpperCase();
      fileIndex += 1;
    }
  });

  return pieces;
}

/* Puts the pieces of one position on the board.
   Each piece is an <img> of pieces/wK.svg, pieces/bN.svg and so on.
   Squares that already show the right piece are left alone. */
function showPosition(boardElement, fen) {
  const pieces = piecesFromFen(fen);

  boardElement.querySelectorAll(".square").forEach((square) => {
    const code = pieces[square.dataset.square];
    let image = square.querySelector(".piece");

    if (!code) {
      if (image) image.remove();
      return;
    }

    if (!image) {
      image = document.createElement("img");
      image.className = "piece";
      image.alt = ""; // the board as a whole has a text description
      image.width = 45;
      image.height = 45;
      image.draggable = false;
      square.prepend(image);
    }

    const source = `pieces/${code}.svg`;
    if (image.getAttribute("src") !== source) image.src = source;
  });
}

// Marks the two squares of the last move (where the piece came from and went to).
function highlightMove(boardElement, move) {
  boardElement.querySelectorAll(".is-last-move").forEach((s) => s.classList.remove("is-last-move"));
  if (!move) return;
  for (const name of [move.from, move.to]) {
    boardElement.querySelector(`[data-square="${name}"]`).classList.add("is-last-move");
  }
}

/* ---------- 3. Loading a game ---------- */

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

/* ---------- 4. The game information ---------- */

// "1858.??.??" → "1858", "2026.11.03" → "3 Nov 2026" (PGN dates use dots and ?? for unknown parts)
function formatPgnDate(value) {
  if (!value) return "–";
  const [year, month, day] = value.split(".");
  if (!/^\d{4}$/.test(year)) return "–";
  if (!/^\d{2}$/.test(month)) return year;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, /^\d{2}$/.test(day) ? Number(day) : 1));
  const options = /^\d{2}$/.test(day)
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

// Fills the player bars and the Game box from the PGN headers.
function showGameInfo(headers) {
  setText("white-name", headers.White || "White");
  setText("black-name", headers.Black || "Black");
  setText("white-meta", headers.WhiteElo ? `Rating ${headers.WhiteElo}` : "");
  setText("black-meta", headers.BlackElo ? `Rating ${headers.BlackElo}` : "");

  setText("game-result", formatResult(headers.Result));
  setText("game-opening", [headers.ECO, headers.Opening].filter(Boolean).join(" · ") || "–");
  setText("game-time-control", headers.TimeControl || "–");
  setText("game-date", formatPgnDate(headers.Date));
}

function setText(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}

/* ---------- 5. The move list ---------- */

/* Builds a numbered list: "1. e4 e5", "2. Nf3 d6", ...
   Every move is a button, so it works with a mouse, a finger and the keyboard.
   data-ply remembers which position each button jumps to. */
function buildMoveList(listElement, moves) {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < moves.length; i += 2) {
    const item = document.createElement("li");

    const number = document.createElement("span");
    number.className = "move-number";
    number.textContent = `${i / 2 + 1}.`;
    item.append(number);

    // White's move is at index i, Black's (if any) at i + 1.
    for (const index of [i, i + 1]) {
      if (!moves[index]) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "move";
      button.dataset.ply = index + 1;
      button.textContent = moves[index].san;
      item.append(button);
    }

    fragment.append(item);
  }

  listElement.replaceChildren(fragment);
}

// Scrolls the move list (not the whole page) so the current move is visible.
function keepInView(listElement, button) {
  const list = listElement.getBoundingClientRect();
  const item = button.getBoundingClientRect();
  if (item.top < list.top) listElement.scrollTop -= list.top - item.top;
  if (item.bottom > list.bottom) listElement.scrollTop += item.bottom - list.bottom;
}

/* ---------- 6. The app: state + render ---------- */

/* The whole app state is one game and one number: which ply is shown.
   Every button only changes app.ply and then calls render().
   render() then makes the page match the state. Keeping this one-way flow
   (state → render) makes bugs much easier to find. */
const app = {
  game: null,
  ply: 0,
};

const elements = {
  board: document.getElementById("board"),
  moveList: document.getElementById("move-list"),
  nav: document.querySelector(".move-nav"),
  announcer: document.getElementById("move-announcer"),
};

function goTo(ply) {
  const lastPly = app.game.moves.length;
  app.ply = Math.max(0, Math.min(ply, lastPly)); // keep it between 0 and the last move
  render();
}

// Describes the shown move in words, e.g. "after 5. Qxf3" or "after 5... dxe5".
function describePly(ply) {
  if (ply === 0) return "start position";
  const move = app.game.moves[ply - 1];
  const number = Math.ceil(ply / 2);
  return `after ${number}${move.color === "w" ? "." : "..."} ${move.san}`;
}

function render() {
  const { moves, positions } = app.game;
  const lastPly = moves.length;

  showPosition(elements.board, positions[app.ply]);
  highlightMove(elements.board, moves[app.ply - 1]);

  // Board description for screen readers, and a spoken update after every step.
  const description = describePly(app.ply);
  elements.board.setAttribute("aria-label", `Chessboard, ${description}, White at the bottom`);
  elements.announcer.textContent = description;

  // Mark the current move in the list.
  elements.moveList.querySelectorAll(".move").forEach((button) => {
    const isCurrent = Number(button.dataset.ply) === app.ply;
    button.classList.toggle("is-current", isCurrent);
    if (isCurrent) {
      button.setAttribute("aria-current", "step");
      keepInView(elements.moveList, button);
    } else {
      button.removeAttribute("aria-current");
    }
  });

  // Buttons that cannot go further are switched off.
  elements.nav.querySelectorAll("button").forEach((button) => {
    const goesBack = button.dataset.action === "first" || button.dataset.action === "previous";
    button.disabled = goesBack ? app.ply === 0 : app.ply === lastPly;
  });
}

/* ---------- 7. Input: buttons, move list, keyboard ---------- */

function setupControls() {
  // One listener on the button group handles all four buttons ("event delegation").
  elements.nav.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const targets = {
      first: 0,
      previous: app.ply - 1,
      next: app.ply + 1,
      last: app.game.moves.length,
    };
    goTo(targets[button.dataset.action]);
  });

  elements.moveList.addEventListener("click", (event) => {
    const button = event.target.closest(".move");
    if (button) goTo(Number(button.dataset.ply));
  });

  // ← → step through the game, Home and End jump to the start and the end.
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select")) return; // typing, not navigating

    const targets = {
      ArrowLeft: app.ply - 1,
      ArrowRight: app.ply + 1,
      Home: 0,
      End: app.game.moves.length,
    };
    if (!(event.key in targets)) return;

    event.preventDefault();
    goTo(targets[event.key]);
  });
}

/* ---------- Start ---------- */
// Modules always run after the HTML has loaded, so every element exists here.
if (elements.board) {
  drawBoard(elements.board, "white");

  try {
    app.game = loadGame(SAMPLE_GAME);
    showGameInfo(app.game.headers);
    buildMoveList(elements.moveList, app.game.moves);
    setupControls();
    goTo(0); // start at the beginning of the game
  } catch (error) {
    // If the PGN cannot be read, say so instead of showing a broken board.
    console.error(error);
    elements.moveList.replaceChildren();
    setText("move-status", "The sample game could not be loaded. The browser console (F12) shows why.");
  }
}
