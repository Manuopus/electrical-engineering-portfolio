/* =========================================================
   chess.js: the chess analysis app (frontend).
   Phase 1, step 1: draw an empty 8x8 board with coordinates.
   Pieces, moves and the evaluation come in the next steps.
   ========================================================= */

// The eight files (columns) of a chessboard, from White's left to right.
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

// The eight ranks (rows), from White's side (1) to Black's side (8).
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8];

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
      square.dataset.square = `${file}${rank}`; // e.g. data-square="e4", used later to place pieces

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

/* ---------- Start ---------- */
// The script is loaded with "defer", so the HTML is ready when this runs.
const board = document.getElementById("board");
if (board) drawBoard(board, "white");
