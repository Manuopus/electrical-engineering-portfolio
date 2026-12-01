/* =========================================================
   engine.js: Stockfish in the browser.

   Stockfish is a C++ program. Stockfish.js compiles it to WebAssembly
   (a fast binary format browsers can run) and wraps it as a Web Worker:
   a script that runs in its own background thread, so the page never
   freezes while the engine thinks.

   We talk to it in UCI (Universal Chess Interface), plain text lines:
     we send   "position fen <FEN>"     → "this is the position"
     we send   "go depth 16"            → "think 16 half-moves deep"
     it sends  "info depth 16 score cp 34 pv e2e4 e7e5 ..."   (many of these)
     it sends  "bestmove e2e4"          → "I am done; this is my move"
   "cp" = centipawns: 100 cp is roughly one pawn of advantage.
   "mate 3" instead of "cp" means: forced checkmate in 3 moves.
   The score is always from the point of view of the side to move.
   ========================================================= */

const ENGINE_URL = new URL("./vendor/stockfish/stockfish-19-lite-single.js", import.meta.url);

export class Engine {
  constructor() {
    this.worker = null;
    this.ready = null; // a Promise that resolves once the engine has answered "readyok"
    this.queue = []; // jobs waiting: { fen, depth, movetime, resolve, reject }
    this.job = null; // the job the engine is thinking about now
    this.lastInfo = null;
  }

  /* Starts the worker (downloads about 1.9 MB the first time) and waits for "readyok". */
  start() {
    if (this.ready) return this.ready;

    this.ready = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(ENGINE_URL);
      } catch (error) {
        reject(error);
        return;
      }
      this.onReady = resolve;
      this.worker.onerror = (event) => {
        event.preventDefault?.();
        const error = new Error("Stockfish could not be started in this browser.");
        reject(error);
        this.failAll(error);
      };
      this.worker.onmessage = (event) => this.handleLine(String(event.data));
      this.send("uci");
      this.send("setoption name Hash value 32"); // 32 MB of memory for remembering positions
      this.send("isready");
    });
    return this.ready;
  }

  send(command) {
    this.worker.postMessage(command);
  }

  /* Asks for the evaluation of one position. Returns a Promise of
       { depth, score: { cp } or { mate }, bestMove: "e2e4", pv: ["e2e4", "e7e5", ...] }
     with the score from the side to move's point of view (exactly as UCI gives it).
     urgent: true puts the job at the front of the queue (the position on screen). */
  analyse(fen, { depth = 16, movetime = 3000, urgent = false } = {}) {
    return new Promise((resolve, reject) => {
      const job = { fen, depth, movetime, resolve, reject };
      if (urgent) this.queue.unshift(job);
      else this.queue.push(job);
      this.start().then(() => this.next(), reject);
    });
  }

  // Starts the next job if the engine is free.
  next() {
    if (this.job || !this.queue.length) return;
    this.job = this.queue.shift();
    this.lastInfo = null;
    this.send(`position fen ${this.job.fen}`);
    // Stop at the depth, or after `movetime` milliseconds on a slow device, whichever comes first.
    this.send(`go depth ${this.job.depth} movetime ${this.job.movetime}`);
  }

  // Every line the engine prints arrives here.
  handleLine(line) {
    if (line === "readyok") {
      this.onReady?.();
      return;
    }
    if (line.startsWith("info") && line.includes(" score ") && line.includes(" pv ")) {
      // Bounds ("lowerbound") are guesses during the search, not results.
      if (!line.includes("bound")) this.lastInfo = parseInfo(line);
      return;
    }
    if (line.startsWith("bestmove") && this.job) {
      const bestMove = line.split(" ")[1];
      const info = this.lastInfo || { depth: 0, score: { cp: 0 }, pv: [] };
      const job = this.job;
      this.job = null;
      job.resolve({ ...info, bestMove: bestMove === "(none)" ? null : bestMove });
      this.next();
    }
  }

  /* Forgets every waiting job (e.g. when another game is loaded). The job that is
     running is stopped; its promise still resolves, with what the engine had so far. */
  clear() {
    const waiting = this.queue;
    this.queue = [];
    for (const job of waiting) job.resolve(null);
    if (this.job) this.send("stop");
  }

  /* Shuts the engine down completely and frees its memory. Waiting jobs resolve with null.
     The next analyse() starts a fresh engine (the browser usually still has the file cached). */
  terminate() {
    for (const job of [this.job, ...this.queue].filter(Boolean)) job.resolve(null);
    this.job = null;
    this.queue = [];
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }

  failAll(error) {
    for (const job of [this.job, ...this.queue].filter(Boolean)) job.reject(error);
    this.job = null;
    this.queue = [];
  }
}

/* "info depth 16 seldepth 22 multipv 1 score cp 34 nodes ... pv e2e4 e7e5 g1f3"
   → { depth: 16, score: { cp: 34 }, pv: ["e2e4", "e7e5", "g1f3"] } */
export function parseInfo(line) {
  const words = line.split(" ");
  const depth = Number(words[words.indexOf("depth") + 1]);
  const scoreAt = words.indexOf("score");
  const type = words[scoreAt + 1]; // "cp" or "mate"
  const value = Number(words[scoreAt + 2]);
  const pv = words.slice(words.indexOf("pv") + 1);
  return { depth, score: type === "mate" ? { mate: value } : { cp: value }, pv };
}
