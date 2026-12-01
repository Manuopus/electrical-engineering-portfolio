/* =========================================================
   review.js: showing the engine's results on the page
   (Phases 3 and 4): the evaluation bar, the engine box,
   the review of one move and the game report.
   Like board.js, it only draws; chess.js decides what to show.
   ========================================================= */

import { CATEGORIES, countCategories, formatEvaluation, winPercent } from "./classify.js";

/* ---------- Evaluation bar ---------- */

/* The white part of the bar shows White's winning chance (0–100 %), not the raw
   centipawns, so +1 and +2 look clearly different but +12 and +15 do not. */
export function showEvalBar(bar, evaluation) {
  const value = bar.querySelector(".eval-value");
  if (!evaluation) {
    bar.style.setProperty("--eval", 50);
    value.textContent = "–";
    bar.classList.remove("is-black-better");
    bar.setAttribute("aria-label", "Evaluation bar, no evaluation yet");
    return;
  }
  const white = winPercent(evaluation);
  bar.style.setProperty("--eval", white.toFixed(1));
  value.textContent = formatEvaluation(evaluation);
  bar.classList.toggle("is-black-better", white < 50); // the number moves to Black's end of the bar
  bar.setAttribute("aria-label", `Evaluation ${formatEvaluation(evaluation)}, ${describeAdvantage(white)}`);
}

function describeAdvantage(white) {
  if (white >= 97) return "White is winning";
  if (white >= 75) return "White is much better";
  if (white >= 57) return "White is slightly better";
  if (white > 43) return "about equal";
  if (white > 25) return "Black is slightly better";
  if (white > 3) return "Black is much better";
  return "Black is winning";
}

/* ---------- Engine box ---------- */

/* result: the cached engine result for the position on screen (or undefined while thinking)
   sanLine: the engine's line already written in normal notation, e.g. ["Nxb5", "Qb4+", ...] */
export function showEngineOutput(elements, result, sanLine) {
  if (!result) {
    elements.score.textContent = "…";
    elements.depth.textContent = "thinking";
    elements.best.textContent = "–";
    elements.line.textContent = "";
    elements.linePlay.hidden = true;
    return;
  }
  elements.score.textContent = formatEvaluation(result.score);
  elements.depth.textContent = result.depth ? `depth ${result.depth}` : "game over";
  elements.best.textContent = sanLine[0] || "none (game over)";
  elements.line.textContent = sanLine.length > 1 ? sanLine.join(" ") : "";
  elements.linePlay.hidden = sanLine.length === 0;
}

/* ---------- One move ---------- */

const NOTES = {
  "missed-mate": "A forced checkmate was available and is gone now.",
  "allows-mate": "This allows the opponent a forced checkmate.",
  "missed-win": "A winning position was given away.",
};

/* review: the result of classifyMove() plus { san, bestSan, before, after }
   Writes the category, the winning chances and the evaluations, all as text. */
export function showMoveReview(container, review) {
  if (!review) {
    container.replaceChildren(paragraph("panel-empty", "Step to a move of the game to see how good it was."));
    return;
  }
  const category = CATEGORIES[review.category];

  const head = document.createElement("p");
  head.className = "review-head";
  const badge = document.createElement("span");
  badge.className = `review-badge is-${review.category}`;
  badge.textContent = category.symbol;
  badge.setAttribute("aria-hidden", "true");
  const title = document.createElement("span");
  // "Nf3 is an excellent move", "Bg4 is an inaccuracy", "Qe6 is a blunder"
  const words = ["excellent", "good"].includes(review.category) ? `${category.label.toLowerCase()} move` : category.label.toLowerCase();
  title.textContent = `${review.san} is ${articleFor(words)} ${words}`;
  if (review.category === "forced") title.textContent = `${review.san} was the only legal move`;
  if (review.category === "best") title.textContent = `${review.san} is the best move`;
  head.append(badge, title);

  const facts = document.createElement("dl");
  facts.className = "panel-facts review-facts";
  const moverName = review.mover === "w" ? "White" : "Black";
  addFact(facts, `${moverName}'s chance`, `${Math.round(review.winBefore)} % → ${Math.round(review.winAfter)} %`);
  addFact(facts, "Evaluation", `${formatEvaluation(review.before)} → ${formatEvaluation(review.after)}`);
  if (review.category !== "best" && review.category !== "forced") {
    addFact(facts, "Chance lost", `${review.loss.toFixed(1)} points`);
    addFact(facts, "Best was", review.bestSan || "–");
  }

  const notes = review.notes.map((note) => paragraph("review-note", NOTES[note]));
  container.replaceChildren(head, facts, ...notes);
}

function articleFor(word) {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

function addFact(list, term, value) {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = term;
  dd.textContent = value;
  row.append(dt, dd);
  list.append(row);
}

function paragraph(className, text) {
  const p = document.createElement("p");
  p.className = className;
  p.textContent = text;
  return p;
}

/* ---------- Game report ---------- */

/* reviews: one review per move of the game (index 0 = the first move).
   Fills the table of categories per player and the list of the biggest errors. */
export function showReport(table, momentsList, reviews, onJump) {
  const white = countCategories(reviews, "w");
  const black = countCategories(reviews, "b");

  const rows = Object.entries(CATEGORIES).map(([key, category]) => {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    const badge = document.createElement("span");
    badge.className = `review-badge is-${key}`;
    badge.textContent = category.symbol;
    badge.setAttribute("aria-hidden", "true");
    name.append(badge, ` ${category.label}`);
    const w = document.createElement("td");
    const b = document.createElement("td");
    w.textContent = white[key];
    b.textContent = black[key];
    row.append(name, w, b);
    return row;
  });
  table.tBodies[0].replaceChildren(...rows);

  // The three worst moves: blunders before mistakes before inaccuracies, and within the
  // same category the one that lost the most winning chance first.
  const severity = { blunder: 3, mistake: 2, inaccuracy: 1 };
  const errors = reviews
    .map((review, index) => ({ ...review, ply: index + 1 }))
    .filter((review) => review.category in severity)
    .sort((a, b) => severity[b.category] - severity[a.category] || b.loss - a.loss)
    .slice(0, 3);

  if (!errors.length) {
    momentsList.replaceChildren(listItem(paragraph("panel-empty", "No inaccuracies, mistakes or blunders.")));
    return;
  }
  momentsList.replaceChildren(
    ...errors.map((review) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "moment";
      const badge = document.createElement("span");
      badge.className = `review-badge is-${review.category}`;
      badge.textContent = CATEGORIES[review.category].symbol;
      badge.setAttribute("aria-hidden", "true");
      const number = `${Math.ceil(review.ply / 2)}${review.ply % 2 === 1 ? "." : "..."}`;
      button.append(badge, ` ${number} ${review.san}: ${CATEGORIES[review.category].label.toLowerCase()}, −${review.loss.toFixed(0)} points`);
      button.addEventListener("click", () => onJump(review.ply));
      return listItem(button);
    }),
  );
}

function listItem(child) {
  const item = document.createElement("li");
  item.append(child);
  return item;
}
