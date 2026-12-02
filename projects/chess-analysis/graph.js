/* =========================================================
   graph.js: the evaluation graph (Phase 5).
   White's winning chance after every move, drawn as an SVG area:
   the light part is White's share, the dark part Black's, like the
   evaluation bar lying on its side. Errors get a coloured dot.
   Hover shows the move and its evaluation; a click jumps to it.

   The SVG is drawn in real pixels (its viewBox is set to the box's
   measured size) so that circles stay round at any width. When the
   box changes size, a ResizeObserver draws it again.
   ========================================================= */

const SVG_NS = "http://www.w3.org/2000/svg";
const HEIGHT = 120;
const PAD_X = 6; // room so the first and last dots are not cut off
const PAD_Y = 6;
const MARKED = new Set(["inaccuracy", "mistake", "blunder"]);

function element(name, attributes = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

/* Sets up the graph once. onJump(ply) is called when a point is clicked.
   Returns { update(data) } to draw new data:
     chances   White's winning chance after each move (index 0 = start); null = not analysed yet
     current   the move shown on the board
     marks     [{ ply, category }] for errors
     describe  (ply) → text for the tooltip, e.g. "12... Nf6 · −0.45 · Inaccuracy" */
export function createEvalGraph(container, onJump) {
  const svg = element("svg", { class: "graph-svg", "aria-hidden": "true", focusable: "false" });
  const tooltip = document.createElement("div");
  tooltip.className = "graph-tooltip";
  tooltip.hidden = true;
  container.append(svg, tooltip);

  let data = null;
  let width = 0;

  const x = (ply) => PAD_X + (ply / Math.max(1, data.chances.length - 1)) * (width - 2 * PAD_X);
  const y = (chance) => PAD_Y + (1 - chance / 100) * (HEIGHT - 2 * PAD_Y);

  // The analysed part: from the start up to the first move without a result.
  function knownLength() {
    const index = data.chances.findIndex((c) => c == null);
    return index === -1 ? data.chances.length : index;
  }

  function draw() {
    if (!data) return;
    width = container.clientWidth;
    if (!width) return;
    svg.setAttribute("viewBox", `0 0 ${width} ${HEIGHT}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", HEIGHT);

    const nodes = [];
    // Midline at 50 %: equal position.
    nodes.push(element("line", { class: "graph-mid", x1: 0, x2: width, y1: y(50), y2: y(50) }));

    const known = knownLength();
    if (known > 1) {
      // The white area: from the bottom-left corner, along the curve, back down to the bottom.
      let path = `M ${x(0)} ${HEIGHT} `;
      for (let ply = 0; ply < known; ply++) path += `L ${x(ply)} ${y(data.chances[ply])} `;
      path += `L ${x(known - 1)} ${HEIGHT} Z`;
      nodes.push(element("path", { class: "graph-fill", d: path }));
    }

    // The move shown on the board.
    nodes.push(element("line", { class: "graph-current", x1: x(data.current), x2: x(data.current), y1: 0, y2: HEIGHT }));

    // Coloured dots on the errors, with a dark ring so they stand out on both colours.
    for (const mark of data.marks) {
      if (!MARKED.has(mark.category) || data.chances[mark.ply] == null) continue;
      nodes.push(element("circle", { class: `graph-dot is-${mark.category}`, cx: x(mark.ply), cy: y(data.chances[mark.ply]), r: 4 }));
    }

    // The hover line, moved by the pointer.
    nodes.push(element("line", { class: "graph-hover", x1: 0, x2: 0, y1: 0, y2: HEIGHT, visibility: "hidden" }));
    svg.replaceChildren(...nodes);
  }

  // Which move is under the pointer? The nearest one on the x axis.
  function plyAt(event) {
    const box = svg.getBoundingClientRect();
    const ratio = (event.clientX - box.left - PAD_X) / (box.width - 2 * PAD_X);
    const ply = Math.round(ratio * (data.chances.length - 1));
    return Math.max(0, Math.min(knownLength() - 1, ply));
  }

  svg.addEventListener("pointermove", (event) => {
    if (!data || knownLength() < 2) return;
    const ply = plyAt(event);
    const hover = svg.querySelector(".graph-hover");
    hover.setAttribute("x1", x(ply));
    hover.setAttribute("x2", x(ply));
    hover.setAttribute("visibility", "visible");

    tooltip.textContent = data.describe(ply);
    tooltip.hidden = false;
    // Keep the tooltip inside the box: flip it to the left of the line near the right edge.
    const left = x(ply);
    tooltip.style.left = `${left}px`;
    tooltip.classList.toggle("is-left", left > width - 180);
  });

  svg.addEventListener("pointerleave", () => {
    tooltip.hidden = true;
    svg.querySelector(".graph-hover")?.setAttribute("visibility", "hidden");
  });

  svg.addEventListener("click", (event) => {
    if (data && knownLength() > 1) onJump(plyAt(event));
  });

  new ResizeObserver(draw).observe(container);

  return {
    update(next) {
      data = next;
      draw();
    },
  };
}
