/* =========================================================
   PORTFOLIO CONTENT
   This is the file you edit most often.
   main.js reads these lists and builds the HTML for you,
   so adding a project = adding one { ... } block below.

   Status values:
     skills:   "planned" | "learning" | "demonstrated"
     projects: "planned" | "in-progress" | "completed"

   Honesty rule: a skill may only be "demonstrated" if it has
   an "evidence" link to a project that proves it.
   main.js prints a warning in the browser console otherwise.
   ========================================================= */

const PORTFOLIO = {

  /* ---------- SKILLS ---------- */
  skills: [
    {
      group: "Electrical engineering",
      items: [
        { name: "Voltage, current and resistance", status: "demonstrated", evidence: "projects/dc-load-characterization/index.html" },
        { name: "Basic circuit theory", status: "demonstrated", evidence: "projects/led-resistor.html" },
        { name: "Electronic components", status: "learning" },
        { name: "Circuit analysis", status: "planned" },
        { name: "Sensors and microcontrollers", status: "planned" }
      ]
    },
    {
      group: "Programming",
      items: [
        { name: "HTML and CSS", status: "demonstrated", evidence: "https://github.com/Manuopus/electrical-engineering-portfolio" },
        { name: "JavaScript", status: "demonstrated", evidence: "projects/chess-analysis/index.html" },
        { name: "Git and GitHub", status: "demonstrated", evidence: "https://github.com/Manuopus/electrical-engineering-portfolio/commits/main" },
        { name: "Python", status: "planned" },
        { name: "C and C++", status: "planned" }
      ]
    },
    {
      group: "Mathematics and physics",
      items: [
        { name: "Algebra and functions", status: "learning" },
        { name: "Electricity and magnetism", status: "learning" },
        { name: "Mechanics", status: "planned" },
        { name: "Calculus", status: "planned" },
        { name: "Applied mathematics", status: "planned" }
      ]
    }
    /* Example of a demonstrated skill (only once it is true):
       { name: "Ohm's law calculations", status: "demonstrated", evidence: "projects/led-resistor.html" } */
  ],

  /* ---------- PROJECTS ----------
     category must be one of: "Electronics", "Programming", "Maths & physics", "Simulation"
     page:  link to the project's own page (leave "" until it exists)
     code:  link to source code on GitHub (leave "" if there is none) */
  projects: [
    {
      number: "01",
      title: "This portfolio website",
      category: "Programming",
      status: "in-progress",
      summary: "A hand-built site in HTML, CSS and JavaScript, hosted on GitHub Pages, that grows with every project.",
      tools: ["HTML", "CSS", "JavaScript", "Git"],
      page: "",
      code: "https://github.com/Manuopus/electrical-engineering-portfolio"
    },
    {
      number: "02",
      title: "Measuring LED current with an Arduino Nano",
      category: "Electronics",
      status: "completed",
      summary: "Predicted the LED current at 5, 10 and 20 kΩ and measured it with the Nano as a voltmeter: 0.529, 0.286 and 0.149 mA, within 12 % of the prediction.",
      tools: ["Arduino Nano", "Breadboard", "C++", "Ohm's law"],
      page: "projects/led-resistor.html",
      code: ""
    },
    {
      number: "03",
      title: "DC load characterization and LED current measurement",
      category: "Electronics",
      status: "completed",
      summary: "Compared 10 and 20 kΩ in an LED circuit: current, power and energy. Halving the resistance raised the current from 149 to 283 µA, a factor of 1.905 instead of 2, because the LED voltage changes too.",
      tools: ["Arduino Nano", "Breadboard", "C++", "Ohm's law"],
      page: "projects/dc-load-characterization/index.html",
      code: ""
    },
    {
      number: "04",
      title: "Chess analysis engine",
      category: "Programming",
      status: "completed",
      summary: "A Chess.com game review tool that runs in the browser: Stockfish evaluates every move, my own tested rules judge them, and saved games build up statistics.",
      tools: ["JavaScript", "Web Workers", "Stockfish", "chess.js", "Chess.com API"],
      page: "projects/chess-analysis/index.html",
      code: ""
    },
    {
      number: "06",
      title: "Voltage divider in a circuit simulator",
      category: "Simulation",
      status: "planned",
      summary: "Model a two-resistor divider in Falstad, predict the output voltage by hand and compare it with the simulation.",
      tools: ["Falstad", "Kirchhoff's laws"],
      page: "",
      code: ""
    }
  ],

  /* ---------- ENGINEERING KNOWLEDGE ----------
     Short study notes from the projects. "page" links to where I used the idea;
     "formula" can also be a short line of code. */
  knowledge: [
    {
      area: "Circuit theory",
      title: "Ohm's law",
      summary: "The current through a resistor is proportional to the voltage across it.",
      formula: "U = R · I",
      page: "projects/led-resistor.html#theory"
    },
    {
      area: "Circuit theory",
      title: "Electrical power",
      summary: "How much energy per second a component converts, usually into heat or light.",
      formula: "P = U · I = I² · R",
      page: "projects/led-resistor.html#design"
    },
    {
      area: "Circuit theory",
      title: "Series and parallel resistors",
      summary: "Series resistances add up; in parallel the reciprocals add up.",
      formula: "R = R₁ + R₂   |   1/R = 1/R₁ + 1/R₂",
      page: "projects/led-resistor.html#theory"
    },
    {
      area: "Circuit theory",
      title: "Kirchhoff's voltage law",
      summary: "In a series loop, the parts share the supply voltage. If I know the LED's share, the rest is across the resistor.",
      formula: "U_B = U_LED + U_R",
      page: "projects/led-resistor.html#theory"
    },
    {
      area: "Circuit theory",
      title: "LED voltage is not constant",
      summary: "I assumed 2.0 V across the LED. Measured, it rose from 1.825 V at 0.149 mA to 2.164 V at 0.529 mA.",
      formula: "ΔU / ΔI = 0.339 V / 0.380 mA ≈ 890 Ω",
      page: "projects/led-resistor.html#results"
    },
    {
      area: "Measurement",
      title: "Comparing prediction and result",
      summary: "The percentage difference shows how well a model fits. In setup A, the current was 4.7 % lower than predicted.",
      formula: "(0.286 − 0.300) / 0.300 · 100 % = −4.7 %",
      page: "projects/led-resistor.html#results"
    },
    {
      area: "Microcontrollers",
      title: "Analog-to-digital conversion",
      summary: "The Arduino Nano turns a voltage into a number N from 0 to 1023. One step is about 4.7 mV at a 4.81 V supply.",
      formula: "U = N / 1023 · U_B",
      page: "projects/led-resistor.html#theory"
    },
    {
      area: "Microcontrollers",
      title: "Measuring with a reference",
      summary: "USB does not deliver exactly 5 V, so the Nano reads its 3.3 V pin and works out the real supply voltage from it.",
      formula: "U_B = 3.3 V · 1023 / N_3V3",
      page: "projects/led-resistor.html#theory"
    },
    {
      area: "Programming · C++",
      title: "Averaging noisy readings",
      summary: "Single sensor readings jump a little. A loop adds up 20 of them, and their average is steadier.",
      formula: "average = sum / 20",
      page: "projects/led-resistor.html#program"
    },
    {
      area: "Programming · JavaScript",
      title: "Loading data from an API",
      summary: "The chess app requests public games from Chess.com. The answer takes time, so the code waits for it without blocking the page.",
      formula: "const response = await fetch(url)",
      page: "projects/chess-analysis/index.html#architecture"
    },
    {
      area: "Programming · JavaScript",
      title: "Web Workers",
      summary: "Heavy calculations run in a separate thread. Stockfish can think while the board still reacts to clicks.",
      formula: "worker.postMessage(command)",
      page: "projects/chess-analysis/index.html#architecture"
    },
    {
      area: "Programming · JavaScript",
      title: "Pure functions and tests",
      summary: "A pure function depends only on its inputs, so it can be tested without the page. 56 tests check the chess app's rules.",
      formula: "same input → same output",
      page: "projects/chess-analysis/index.html#judging"
    },
    {
      area: "Programming · Web",
      title: "Browser cache and versions",
      summary: "Browsers keep old copies of files. A version number in the address makes them load all new files together after an update.",
      formula: "chess.css?v=7 → chess.css?v=8",
      page: "projects/chess-analysis/index.html#performance"
    },
    {
      area: "Mathematics",
      title: "Logistic curve",
      summary: "Turns a chess evaluation (cp, hundredths of a pawn) into a winning chance from 0 to 100 %. One pawn ahead gives 59.1 %.",
      formula: "W = 100 % / (1 + e^(−0.00368208 · cp))",
      page: "projects/chess-analysis/index.html#judging"
    },
    {
      area: "Mathematics",
      title: "Harmonic mean",
      summary: "Low values pull it down more than a normal average, so one blunder stays visible. For 100 and 50, the normal average is 75.",
      formula: "H = 2 / (1/100 + 1/50) ≈ 66.7",
      page: "projects/chess-analysis/index.html#judging"
    }
  ],

  /* ---------- PROGRESS LOG ----------
     Newest entry first. Dates as YYYY-MM-DD. */
  log: [
    {
      date: "2026-12-31",
      title: "Completed Project 03: DC load characterization",
      text: "Measured current, power and energy in an LED circuit at 10 and 20 kΩ with an improved Arduino program, and compared the results with two models."
    },
    {
      date: "2026-12-11",
      title: "Completed Project 02: LED current measurement",
      text: "Built three setups on a breadboard, measured the LED current with an Arduino Nano as a voltmeter and documented the results, photos and problems."
    },
    {
      date: "2026-11-11",
      title: "Built the first version of this portfolio",
      text: "Structured the site with HTML, styled it with CSS and moved all content into a data file so new projects take one edit."
    },
    {
      date: "2026-11-11",
      title: "Created the GitHub repository",
      text: "Set up electrical-engineering-portfolio as a public repository so every change is visible."
    }
  ]
};
