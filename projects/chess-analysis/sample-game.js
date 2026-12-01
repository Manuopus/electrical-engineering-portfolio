/* =========================================================
   sample-game.js: one game in PGN, used until Chess.com import works (Phase 2).

   PGN (Portable Game Notation) is the plain-text format almost every chess
   site uses, Chess.com included. It has two parts:
     1. Headers in [square brackets]: who played, when, the result...
     2. The moves in algebraic notation: "Nf3" = knight to f3, "x" = captures,
        "+" = check, "#" = checkmate, "O-O-O" = castling queenside.

   The game: Paul Morphy against the Duke of Brunswick and Count Isouard,
   played at the Paris opera house in 1858. It is short (17 moves), very
   famous, and over 160 years old, so it is free for anyone to use.
   ========================================================= */

export const SAMPLE_GAME = `
[Event "Casual game"]
[Site "Paris opera house"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[ECO "C41"]
[Opening "Philidor Defence"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0
`;
