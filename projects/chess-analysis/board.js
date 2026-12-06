/* =========================================================
   board.js: everything that draws the chessboard.
   These functions only change the page; they do not decide
   anything about the game. chess.js (the app) calls them.
   ========================================================= */

// The eight files (columns) of a chessboard, from White's left to right.
export const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

// The eight ranks (rows), from White's side (1) to Black's side (8).
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8];

const PIECE_NAMES = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight", P: "pawn" };

/* ---------- Drawing the empty board ---------- */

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
   left to right, top to bottom.

   Every square is a keyboard-reachable button, but only ONE of them is in the
   Tab order at a time (tabindex="0"); the others have tabindex="-1". The arrow
   keys move between squares. This is called a "roving tabindex": the board is a
   single Tab stop instead of 64. */
export function drawBoard(boardElement, orientation = "white", focusSquare = "e2") {
  const ranksTopToBottom = orientation === "white" ? [...RANKS].reverse() : RANKS;
  const filesLeftToRight = orientation === "white" ? FILES : [...FILES].reverse();

  // Build everything in a fragment first, then add it to the page in one go.
  const fragment = document.createDocumentFragment();

  ranksTopToBottom.forEach((rank, row) => {
    filesLeftToRight.forEach((file, column) => {
      const fileIndex = FILES.indexOf(file);
      const name = `${file}${rank}`;
      const square = document.createElement("div");

      square.className = `square ${isLightSquare(fileIndex, rank) ? "is-light" : "is-dark"}`;
      square.dataset.square = name; // e.g. data-square="e4", used to place pieces
      square.setAttribute("role", "button");
      square.tabIndex = name === focusSquare ? 0 : -1;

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
  label.setAttribute("aria-hidden", "true"); // the square's own label already names it
  label.textContent = text;
  return label;
}

export function squareElement(boardElement, name) {
  return boardElement.querySelector(`[data-square="${name}"]`);
}

/* ---------- Reading a position (FEN) ---------- */

/* A FEN string describes one position in one line of text, for example the start:
     rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
   The first part lists the ranks from 8 down to 1, separated by "/".
   A letter is a piece (capital = White, small = Black: k king, q queen,
   r rook, b bishop, n knight, p pawn). A digit is that many empty squares.
   This function turns it into { e1: "wK", d8: "bQ", ... }. */
export function piecesFromFen(fen) {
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

// "w" if it is White's turn in this position, "b" if Black's: the second part of the FEN.
export function sideToMove(fen) {
  return fen.split(" ")[1];
}

// "wN" → "white knight"
export function pieceName(code) {
  return `${code[0] === "w" ? "white" : "black"} ${PIECE_NAMES[code[1]]}`;
}

/* ---------- Showing a position ---------- */

/* Puts the pieces of one position on the board and marks:
     lastMove   the squares the last move came from and went to
     selected   the square of the selected piece (or null)
     targets    Map of squares the selected piece can go to → is it a capture?
     focus      the square that keeps the board's single Tab stop
     badge      the review of the last move, shown on the square it went to:
                { square: "f6", category: "inaccuracy", symbol: "?!", label: "inaccuracy" } or null
   It also writes a spoken label on every square, e.g. "f3, white knight, legal move".
   Squares that already show the right piece keep their <img>. */
export function showPosition(boardElement, fen, { lastMove = null, selected = null, targets = new Map(), focus = null, badge = null } = {}) {
  const pieces = piecesFromFen(fen);
  boardElement.dataset.turn = sideToMove(fen); // lets the CSS show a hand cursor on the right pieces

  boardElement.querySelectorAll(".square").forEach((square) => {
    const name = square.dataset.square;
    const code = pieces[name];
    let image = square.querySelector(".piece");

    if (!code && image) image.remove();

    if (code) {
      if (!image) {
        image = document.createElement("img");
        image.className = "piece";
        image.alt = ""; // the square's label says which piece it is
        image.width = 45;
        image.height = 45;
        image.draggable = false;
        square.prepend(image);
      }
      const source = `pieces/${code}.svg`;
      if (image.getAttribute("src") !== source) image.src = source;
    }

    const isLastMove = Boolean(lastMove) && (name === lastMove.from || name === lastMove.to);
    const isTarget = targets.has(name);
    square.classList.toggle("is-last-move", isLastMove);
    square.classList.toggle("is-selected", name === selected);
    square.classList.toggle("is-target", isTarget);
    square.classList.toggle("is-capture", isTarget && targets.get(name));

    // The review symbol of the last move, in the corner of the square it went to.
    // Only one square ever has it, so every other square's badge is removed.
    const hasBadge = Boolean(badge) && name === badge.square;
    let badgeElement = square.querySelector(".square-badge");
    if (!hasBadge && badgeElement) badgeElement.remove();
    if (hasBadge) {
      if (!badgeElement) {
        badgeElement = document.createElement("span");
        badgeElement.setAttribute("aria-hidden", "true"); // the square's label says it in words
        square.append(badgeElement);
      }
      badgeElement.className = `review-badge square-badge is-${badge.category}`;
      badgeElement.textContent = badge.symbol;
    }

    // The words a screen reader says when this square has focus.
    const parts = [name, code ? pieceName(code) : "empty"];
    if (hasBadge) parts.push(`last move: ${badge.label}`);
    if (name === selected) parts.push("selected");
    if (isTarget) parts.push(targets.get(name) ? "capture" : "legal move");
    square.setAttribute("aria-label", parts.join(", "));
    square.setAttribute("aria-pressed", String(name === selected));
    if (focus) square.tabIndex = name === focus ? 0 : -1;
  });
}

/* ---------- Arrows (SVG) ---------- */

/* Draws an arrow for a move in UCI form ("g1f3") on the <svg> that lies over the board.
   The SVG uses a coordinate system of 8 × 8 units (viewBox="0 0 8 8"), one unit per
   square, so a square's centre is simply (column + 0.5, row + 0.5).
   Pass null to remove the arrow. */
export function drawArrow(svg, uci, orientation) {
  svg.querySelector(".arrow")?.remove();
  if (!uci) return;

  const centre = (square) => {
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    const column = orientation === "white" ? file : 7 - file;
    const row = orientation === "white" ? 8 - rank : rank - 1;
    return { x: column + 0.5, y: row + 0.5 };
  };
  const from = centre(uci.slice(0, 2));
  const to = centre(uci.slice(2, 4));

  // Stop the line a little before the centre of the target square, so the head ends there.
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const shorten = 0.28 / length;
  const end = { x: to.x - (to.x - from.x) * shorten, y: to.y - (to.y - from.y) * shorten };

  const svgNS = "http://www.w3.org/2000/svg";
  const line = document.createElementNS(svgNS, "line");
  line.setAttribute("class", "arrow");
  line.setAttribute("x1", from.x);
  line.setAttribute("y1", from.y);
  line.setAttribute("x2", end.x);
  line.setAttribute("y2", end.y);
  line.setAttribute("marker-end", "url(#arrowhead)");
  svg.append(line);
}

/* ---------- Keyboard focus ---------- */

/* Moves keyboard focus to the square next to `fromSquare` in the direction of the
   arrow key. The squares are in screen order (row by row), so "up" is always up on
   the screen, also when the board is flipped. */
export function moveFocus(boardElement, fromSquare, key) {
  const squares = [...boardElement.querySelectorAll(".square")];
  const index = squares.findIndex((square) => square.dataset.square === fromSquare);
  let row = Math.floor(index / 8);
  let column = index % 8;

  if (key === "ArrowUp") row = Math.max(0, row - 1);
  if (key === "ArrowDown") row = Math.min(7, row + 1);
  if (key === "ArrowLeft") column = Math.max(0, column - 1);
  if (key === "ArrowRight") column = Math.min(7, column + 1);

  const next = squares[row * 8 + column];
  focusSquare(boardElement, next.dataset.square);
  return next.dataset.square;
}

// Gives one square the Tab stop (tabindex 0) and moves the focus there.
export function focusSquare(boardElement, name) {
  boardElement.querySelectorAll('.square[tabindex="0"]').forEach((square) => {
    square.tabIndex = -1;
  });
  const square = squareElement(boardElement, name);
  square.tabIndex = 0;
  square.focus();
}
