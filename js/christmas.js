/* =========================================================
   CHRISTMAS DECORATION
   Adds three things, only between 1 December and 6 January:
     1. a string of lights hanging under the header (top)
     2. a snowy scene with a tree and a snowman above the footer (bottom)
     3. falling snow
   Outside that period this file does nothing, so it can stay in place.
   To remove it completely, delete the christmas.js and christmas.css
   lines from the <head> of each page.
   ========================================================= */

(function () {
  const today = new Date();
  const month = today.getMonth(); // 0 = January, 11 = December
  const inSeason = month === 11 || (month === 0 && today.getDate() <= 6);
  if (!inSeason) return;

  document.addEventListener("DOMContentLoaded", () => {
    addLights();
    addScene();
    startSnow();
  });

  /* ---------- 1. Lights under the header ---------- */
  function addLights() {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const lights = document.createElement("div");
    lights.className = "xmas-lights";
    lights.setAttribute("aria-hidden", "true");
    // one bulb every 56 px across the screen
    const count = Math.ceil(window.screen.width / 56) + 1;
    lights.innerHTML = "<span></span>".repeat(count);
    header.appendChild(lights);
  }

  /* ---------- 2. Tree and snowman above the footer ---------- */
  const TREE = `
    <svg class="xmas-tree" viewBox="0 0 120 160" aria-hidden="true">
      <rect x="52" y="128" width="16" height="22" rx="2" fill="#6b4a2f"/>
      <path d="M60 30 L104 132 H16 Z" fill="#1b7f57"/>
      <path d="M60 18 L94 96 H26 Z" fill="#22996a"/>
      <path d="M60 8 L84 62 H36 Z" fill="#2bb47c"/>
      <path d="M30 128 Q60 118 102 126" stroke="#e7eef8" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.85"/>
      <path d="M34 92 Q60 84 88 90" stroke="#e7eef8" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.8"/>
      <circle class="orn" cx="44" cy="112" r="5" fill="#f2b84b"/>
      <circle class="orn" cx="78" cy="118" r="5" fill="#34e0d0"/>
      <circle class="orn" cx="62" cy="100" r="4.5" fill="#ef5b5b"/>
      <circle class="orn" cx="50" cy="76" r="4" fill="#34e0d0"/>
      <circle class="orn" cx="72" cy="70" r="4" fill="#f2b84b"/>
      <circle class="orn" cx="60" cy="46" r="3.5" fill="#ef5b5b"/>
      <path class="star" d="M60 0 L63.5 7.5 L71.5 8 L65.3 13.2 L67.4 21 L60 16.7 L52.6 21 L54.7 13.2 L48.5 8 L56.5 7.5 Z" fill="#f2b84b"/>
    </svg>`;

  const SNOWMAN = `
    <svg class="xmas-snowman" viewBox="0 0 120 160" aria-hidden="true">
      <circle cx="60" cy="122" r="32" fill="#e7eef8"/>
      <circle cx="60" cy="74" r="23" fill="#f3f7fc"/>
      <circle cx="60" cy="38" r="17" fill="#ffffff"/>
      <rect x="44" y="4" width="32" height="20" rx="2" fill="#1a2436"/>
      <rect x="38" y="21" width="44" height="5" rx="2" fill="#1a2436"/>
      <rect x="44" y="16" width="32" height="4" fill="#34e0d0"/>
      <circle cx="54" cy="35" r="2.2" fill="#1a2436"/>
      <circle cx="66" cy="35" r="2.2" fill="#1a2436"/>
      <path d="M60 40 L74 44 L60 45 Z" fill="#f08a24"/>
      <path d="M41 54 Q60 62 79 54 L79 60 Q60 68 41 60 Z" fill="#ef5b5b"/>
      <path d="M70 60 L76 80 L69 80 L65 62 Z" fill="#d94848"/>
      <circle cx="60" cy="70" r="2.4" fill="#1a2436"/>
      <circle cx="60" cy="80" r="2.4" fill="#1a2436"/>
      <circle cx="60" cy="112" r="2.6" fill="#1a2436"/>
      <path d="M38 72 L14 56 M22 61 L16 52" stroke="#6b4a2f" stroke-width="3" stroke-linecap="round"/>
      <path d="M82 72 L106 58 M98 63 L105 54" stroke="#6b4a2f" stroke-width="3" stroke-linecap="round"/>
    </svg>`;

  function addScene() {
    const footer = document.querySelector(".site-footer");
    if (!footer) return;
    const scene = document.createElement("div");
    scene.className = "xmas-scene";
    scene.setAttribute("aria-hidden", "true");
    scene.innerHTML = `
      ${TREE}
      ${SNOWMAN}
      <svg class="xmas-ground" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 34 C150 10 300 12 450 28 C600 44 760 8 920 20 C1040 29 1120 22 1200 16 V60 H0 Z" fill="#dfe8f4"/>
        <path d="M0 44 C200 30 380 36 560 46 C760 56 960 30 1200 38 V60 H0 Z" fill="#c9d6ea"/>
      </svg>`;
    footer.parentNode.insertBefore(scene, footer);
  }

  /* ---------- 3. Falling snow ---------- */
  function startSnow() {
    // Visitors who ask their system for less motion get no snowfall.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.className = "xmas-snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    let width = 0;
    let height = 0;
    let flakes = [];

    function makeFlake(startAnywhere) {
      return {
        x: Math.random() * width,
        y: startAnywhere ? Math.random() * height : -10,
        r: 1 + Math.random() * 2.2,            // radius in px
        speed: 0.35 + Math.random() * 0.9,     // px per frame downwards
        drift: Math.random() * Math.PI * 2,    // phase of the side-to-side sway
        sway: 0.3 + Math.random() * 0.7
      };
    }

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      // fewer flakes on small screens
      const count = Math.min(110, Math.round(width / 14));
      flakes = Array.from({ length: count }, () => makeFlake(true));
    }

    function frame() {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(231, 238, 248, 0.75)";
      for (const f of flakes) {
        f.y += f.speed;
        f.drift += 0.01;
        f.x += Math.sin(f.drift) * f.sway * 0.5;
        if (f.y > height + 10) Object.assign(f, makeFlake(false));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(frame);
  }
})();
