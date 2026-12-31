# Electrical Engineering Portfolio

A portfolio site that documents real progress in electrical engineering, programming,
maths and physics. It supports applications for a dual study programme (Duales Studium)
in Elektrotechnik in Germany.

- Repository: github.com/Manuopus/electrical-engineering-portfolio (public)
- Live site: manuopus.github.io/electrical-engineering-portfolio (GitHub Pages from `main`, root)
- Full background: `notes/portfolio-handbook.pdf`

## How to work with me

- Act as my web developer and engineering mentor. Explain the code and the theory behind it.
- One improvement at a time. I want to understand each change before we move on.
- Show every calculation in full: formula, substitution with units, result.
- Honesty first: nothing is shown as learned or completed until I have really done it.
  Planned work is labelled Planned.
- Measured values, photos, problems and lessons come from me. Never invent results.
- Safety: low-voltage electronics only (USB / 5 V) and simulations. Never mains electricity.
- Commits are mine. Do not add Claude co-author lines to commits in this repository,
  and do not commit or push unless I ask.
- `main.py` is my own Python exercise and stays out of the repository.

## How the site is built

Plain HTML, CSS and JavaScript, with no frameworks and no build step. Dark navy background,
turquoise accent, IBM Plex Sans and Mono, an engineering grid in the hero. Keep this design.

| File | Purpose |
| --- | --- |
| `index.html` | Home page and all its sections (editable text is marked `EDIT:`) |
| `css/style.css` | All styling; colours are tokens in `:root` |
| `js/data.js` | Content: skills, projects, knowledge notes, progress log (newest first) |
| `js/main.js` | Builds the cards from `data.js`, plus the phone menu, filters and active nav link |
| `projects/*.html` | One page per project; copy `project-template.html` for new ones |
| `assets/` | Favicon, photos (lowercase-hyphen names, under about 300 KB) |

Content rules in `js/data.js`:
- Project status: `planned`, `in-progress` or `completed` (completed means built, tested and documented).
- Skill levels: `planned`, `learning`, `demonstrated`. A skill is only `demonstrated` with an
  `evidence` link to the project that proves it.
- A missing or extra comma between `{ ... }` blocks blanks the page. Check it after every edit.

## Projects

| # | Project | Status |
| --- | --- | --- |
| 01 | This website | In progress |
| 02 | LED current measurement with an Arduino Nano (`projects/led-resistor.html`) | Completed: three setups measured, photos in `assets/led-project/` |
| 03 | DC load characterization and LED current measurement (`projects/dc-load-characterization/`) | Completed: setups A and C measured on 2026-12-31, photos in `assets/dc-load-project/`; original sketch in `arduino/led_current_measurement/` (never edit), v2 beside it tested on the circuit. Only setups A (10 kΩ) and C (2 × 10 kΩ in series): the parts meant as 20 kΩ are 20 MΩ, so B and D were dropped. No Python here: the circuit calculator will be a separate Programming project |
| 04 | Chess analysis engine (`projects/chess-analysis/`) | Completed: Phases 1–7; summary PDF on the page (`chess-project-summary.pdf`) |
| 06 | Voltage divider simulated in Falstad, compared with a hand calculation | Planned |

Project 04 runs entirely in the visitor's browser so it works on GitHub Pages for any visitor:
Chess.com Published Data API from JavaScript, Stockfish as WebAssembly in a Web Worker
(single-threaded build, because GitHub Pages cannot send the headers multi-threading needs),
move classification in JavaScript. No Python backend, no server database.
Libraries are pinned copies in `projects/chess-analysis/vendor/`, each with its licence file;
credits go in the page's Links section and footer.
Modules: `chess.js` (app state + render), `board.js` (drawing), `chesscom.js` (API, no DOM),
`importer.js` (games panel), `engine.js` (Stockfish worker, UCI), `analysis.js` (cache, queue,
White's-view scores), `classify.js` (pure rules), `review.js` (engine/review UI), `gamereview.js`
(accuracy, phases, turning points; pure), `graph.js` (SVG graph), `storage.js` (opt-in localStorage),
`stats.js` (pure) + `statsview.js` (statistics panel), `sample-game.js`.
Saving is OFF by default (the user asked for nothing to stay on the device unless chosen);
"Forget my data" must delete everything the page stores.
`explain.js` (pure, tested): the "Why?" sentence for each judged move and the Brilliant rule.
VERSIONING: `projects/chess-analysis/index.html` loads every module through an import map with
`?v=N` (plus modulepreload links and `chess.css?v=N`). After changing ANY app file, raise N
everywhere in that <head>, and add new modules to the import map and the preload list.
Otherwise visitors can get old cached files next to new ones and the app breaks.
Engine: `vendor/stockfish/stockfish-19-lite-single.*` (Stockfish.js 19.0.1), depth 16.
Classification: loss in win-percentage points (Lichess curve), limits 2/5/10/20; the reasons are
documented on the page. Run the tests with `node --test projects/chess-analysis/tests/` after any change
to classify.js. Test the importer and engine in a real browser: Chess.com's bot protection blocks curl,
and running the downloaded engine in Node is not allowed here.

Project 02 uses only parts from the Franzis Maker Kit for Arduino: Arduino Nano, LEDs with a
built-in series resistor, 2 × 10 kΩ resistors (setups: A 10 kΩ, B 5 kΩ parallel, C 20 kΩ series).
There is no multimeter, so the Nano measures the voltage at A0, using the 3V3 pin on A1 as a reference.
My measurement notes go in `notes/led-project.md`.

Still open: a review of the site for accessibility, keyboard use and contrast.
