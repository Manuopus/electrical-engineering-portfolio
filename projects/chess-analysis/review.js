/* =========================================================
   review.js: showing the engine's results on the page
   (Phases 3 and 4): the evaluation bar, the engine box,
   the review of one move and the game report.
   Like board.js, it only draws; chess.js decides what to show.
   ========================================================= */

import { CATEGORIES, countCategories, formatEvaluation, winPercent } from "./classify.js";
import { describeAdvantage } from "./gamereview.js";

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
  // "White was clearly better" → "White is clearly better" for the position on screen now
  const words = describeAdvantage(white).replace(" was ", " is ");
  bar.setAttribute("aria-label", `Evaluation ${formatEvaluation(evaluation)}, ${words}`);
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
  const words = ["brilliant", "excellent", "good"].includes(review.category) ? `${category.label.toLowerCase()} move` : category.label.toLowerCase();
  title.textContent = `${review.san} is ${articleFor(words)} ${words}`;
  if (review.category === "forced") title.textContent = `${review.san} was the only legal move`;
  if (review.category === "best") title.textContent = `${review.san} is the best move`;
  head.append(badge, title);

  const facts = document.createElement("dl");
  facts.className = "panel-facts review-facts";
  const moverName = review.mover === "w" ? "White" : "Black";
  addFact(facts, `${moverName}'s chance`, `${Math.round(review.winBefore)} % → ${Math.round(review.winAfter)} %`);
  addFact(facts, "Evaluation", `${formatEvaluation(review.before)} → ${formatEvaluation(review.after)}`);
  if (!["best", "brilliant", "forced"].includes(review.category)) {
    addFact(facts, "Chance lost", `${review.loss.toFixed(1)} points`);
    addFact(facts, "Best was", review.bestSan || "–");
  }

  // The "Why?" box: the reason in words (explain.js), right under the verdict.
  const why = document.createElement("div");
  why.className = `review-why is-${review.category}`;
  const whyTitle = document.createElement("p");
  whyTitle.className = "review-why-title";
  whyTitle.textContent = "Why?";
  why.append(whyTitle, paragraph("review-why-text", review.why));

  // The other notes are only shown when the "Why?" text does not already say the same.
  const notes = review.notes
    .filter((note) => !(note === "allows-mate" && /checkmate/.test(review.why)))
    .filter((note) => !(note === "missed-mate" && /checkmate/.test(review.why)))
    .map((note) => paragraph("review-note", NOTES[note]));
  container.replaceChildren(head, why, facts, ...notes);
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

/* ---------- Game review (Phase 5) ---------- */

const moveLabel = (ply, san) => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "." : "..."} ${san}`;
const percent = (value) => (value == null ? "–" : `${value.toFixed(1)} %`);

/* Fills the whole game review:
     report.accuracy       { w, b } in percent
     report.phaseAccuracy  { w: { opening, middlegame, endgame }, b: { ... } }
     report.turningPoints  [{ ply, san, from, to }]  (White's chance before and after)
     report.notes          [{ text }]
     report.reviews        one review per move
   onJump(ply) shows that move on the board. */
export function showGameReview(elements, report, onJump) {
  elements.accuracyWhite.textContent = percent(report.accuracy.w);
  elements.accuracyBlack.textContent = percent(report.accuracy.b);

  // Accuracy by phase: one row per phase, White and Black side by side.
  const phaseRows = ["opening", "middlegame", "endgame"].map((phase) => {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = phase.charAt(0).toUpperCase() + phase.slice(1);
    const w = document.createElement("td");
    const b = document.createElement("td");
    w.textContent = percent(report.phaseAccuracy.w[phase]);
    b.textContent = percent(report.phaseAccuracy.b[phase]);
    row.append(name, w, b);
    return row;
  });
  elements.phaseTable.tBodies[0].replaceChildren(...phaseRows);

  // Turning points: the moves after which the expected result changed.
  if (!report.turningPoints.length) {
    elements.turningPoints.replaceChildren(listItem(paragraph("panel-empty", "No turning points: the game never changed sides.")));
  } else {
    elements.turningPoints.replaceChildren(
      ...report.turningPoints.map((point) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "moment";
        const arrow = point.to > point.from ? "↑" : "↓";
        button.textContent = `${moveLabel(point.ply, point.san)}: White ${Math.round(point.from)} % ${arrow} ${Math.round(point.to)} %`;
        button.addEventListener("click", () => onJump(point.ply));
        return listItem(button);
      }),
    );
  }

  elements.phaseNotes.replaceChildren(...report.notes.map((note) => paragraph("phase-note", note.text)));
  showReport(elements.table, elements.moments, report.reviews, onJump);
}

/* ---------- Move types and biggest errors (Phase 4) ---------- */

/* reviews: one review per move of the game (index 0 = the first move).
   Fills the table of categories per player and the list of the biggest errors. */
function showReport(table, momentsList, reviews, onJump) {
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
      button.append(badge, ` ${moveLabel(review.ply, review.san)}: ${CATEGORIES[review.category].label.toLowerCase()}, −${review.loss.toFixed(0)} points`);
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
