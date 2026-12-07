// BUILDING — the building site: a crane lowers pieces of brick, wood, glass,
// stone and steel; full floors are cleared and loose chunks fall in cascades.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;
  const COLS = 12, ROWS = 18, HIDDEN = 2, T = 16;
  const FW = COLS * T, FH = ROWS * T;
  const FY = (H - FH) / 2 + 12;
  const DAS = 10, ARR = 3, LOCK = 30, MAX_RESETS = 15, CLEAR_T = 22, FALL_T = 3, READY = 240;

  // "The World of 8-bit Games" (0:02.04 to 1:12.04, whole bars so the loop keeps time) by Krzysztof Szymanski (DJARTMUSIC), from
  // Pixabay (Pixabay Content License): a recorded track, looped by the engine.
  // It may only ship inside the game.
  const music = { file: "music/building.mp3" };

  const LEVELS = Retro.LEVELS.building;

  // the seven classic pieces of four blocks, and now and then the C of
  // five (a bar of three with one more at each end: not in the classic
  // game, and it hooks well onto the others), or the cross, which fits nowhere: the powers are there to get rid
  // of it (no long L of five: there was no room to turn it and it got stuck)
  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    X5: [[0, 1, 0], [1, 1, 1], [0, 1, 0]],
    C5: [[1, 0, 1], [1, 1, 1], [0, 0, 0]],
    // the powers: one-block pieces
    bomba: [[1]], cemento: [[1]], iman: [[1]], martillo: [[1]],
  };
  const CLASSIC = ["I", "O", "T", "S", "Z", "J", "L"];
  const SPECIAL = { bomba: 1, cemento: 1, iman: 1, martillo: 1 };
  const POWERS = Object.keys(SPECIAL);
  // the 4 rotations of every piece, as lists of [x, y] cells
  const ROT = {};
  for (const k of Object.keys(SHAPES)) {
    ROT[k] = [];
    let m = SHAPES[k];
    for (let r = 0; r < 4; r++) {
      const cells = [];
      m.forEach((row, y) => row.forEach((v, x) => v && cells.push([x, y])));
      ROT[k].push(cells);
      const n = m.length;
      m = m.map((row, y) => row.map((_, x) => m[n - 1 - x][y]));
    }
  }
  const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];

  // materials: how each one looks and behaves
  const MATS = {
    b: { name: "Ladrillo", pts: 10, desc: "normal" },
    m: { name: "Madera", pts: 10, desc: "arde con la bomba" },
    v: { name: "Vidrio", pts: 30, desc: "estalla al lado" },
    p: { name: "Piedra", pts: 20, desc: "necesita 2 filas" },
    a: { name: "Acero", pts: 20, desc: "aguanta las bombas" },
    h: { name: "Hormigón", pts: 10, desc: "cae como el resto" },
    f: { name: "Hormigón fresco", pts: 10 },
    $: { name: "Caja", pts: 0 },
  };
  const LINE_PTS = [0, 100, 300, 500, 800, 1200, 1600];
  // each stretch of five levels is a different time of day over the city
  const SKIES = [
    { sky: ["#7ac8ff", "#d8f0ff"], city: ["#8aa0c0", "#6a80a8"], win: "rgba(255,255,255,0.35)", sun: "#fff6c0" },
    { sky: ["#5aa8f0", "#ffe8b0"], city: ["#8a90b0", "#5a6488"], win: "rgba(255,240,200,0.4)", sun: "#ffe27a" },
    { sky: ["#6a4aa8", "#ff9a5a"], city: ["#4a3a6a", "#2e2448"], win: "rgba(255,200,120,0.6)", sun: "#ff8a3d" },
    { sky: ["#0c1030", "#2a2a60"], city: ["#1e2244", "#14162e"], win: "rgba(255,220,120,0.85)", sun: "#f4f0d8", night: true },
  ];

  // ---------------------------------------------------------------- sprites
  // The illustrations (web/assets/building, tools/art/building.js); every
  // sprite falls back to the code-drawn one below while they aren't loaded.
  const art = (name, w, h, pal) => g.asset("building/" + name, w, h, pal);
  const TIMES = ["manana", "tarde", "atardecer", "noche"];
  // three workers on the site, each with its own shirt and helmet
  const CREW = { o1: { c1: "#ff8a2a", c2: "#ffd23f" }, o2: { c1: "#3a8ad8", c2: "#ffffff" }, o3: { c1: "#4ab84a", c2: "#ff7a1a" } };
  // the foreman of the opening: a white helmet, a red shirt
  const BOSS = { jefe: { c1: "#d8402a", c2: "#ffffff" } };
  Retro.assets.palettes.building = Object.assign(
    Object.fromEntries(["quieto", "martilla1", "martilla2", "festeja1", "festeja2", "asustado", "senala", "duerme1", "duerme2", "festeja4", "ataja", "bigote-festeja1", "bigote-festeja2", "bigote-festeja4", "bigote-ataja"].map((p) => ["obrero-" + p, CREW])),
    Object.fromEntries(["corta1", "corta2", "corta3", "corta4", "corta5"].map((p) => ["obrero-" + p, BOSS])),
    { casco: CREW },
  );
  // A block of material m whose sides in mask (1 up, 2 right, 4 down, 8 left)
  // join a neighbour of the same material, so a piece reads as one object.
  // v: the brick colour (1-3). Specials animate with the frame.
  function blockArt(m, mask, size, cracked, v) {
    if (m === "bomba") return art("bomba" + (((Retro.frame >> 3) % 3) + 1), size, size);
    if (m === "cemento") return art("cemento1", size, size);
    if (m === "iman") return art("iman" + (((Retro.frame >> 3) % 2) + 1), size, size);
    if (m === "martillo") return art("martillo" + (((Retro.frame >> 3) % 3) + 1), size, size);
    if (m === "$") return art("caja", size, size);
    const k = m === "b" ? "b" + (v || 1) : m === "p" && cracked ? "px" : m;
    return art(`bloque-${k}-${mask}`, size, size);
  }
  function blockSprite(m, size, cracked) {
    return g.cached(`enc-${m}-${size}-${cracked ? 1 : 0}`, size, size, (c) => {
      const s = size, k = s / 16;
      c.save();
      c.scale(k, k);
      const S = 16;
      if (m === "b") {
        g.rrect(0.5, 0.5, S - 1, S - 1, 2, "#b84a30", null, 0, c);
        c.fillStyle = "#d86a48";
        for (const [x, y, w] of [[1, 1, 6.5], [8.5, 1, 6.5], [1, 6, 3], [5, 6, 6.5], [12.5, 6, 2.5], [1, 11, 6.5], [8.5, 11, 6.5]]) c.fillRect(x, y, w, 4);
        c.fillStyle = "rgba(255,255,255,0.25)";
        c.fillRect(1.5, 1.5, 5, 1);
      } else if (m === "m") {
        g.rrect(0.5, 0.5, S - 1, S - 1, 1.5, g.lin(0, 0, 0, S, ["#d8a060", "#a86a34"], c), null, 0, c);
        c.strokeStyle = "rgba(90,50,20,0.55)";
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(0, 5.5);
        c.lineTo(S, 5.5);
        c.moveTo(0, 10.5);
        c.lineTo(S, 10.5);
        c.moveTo(3, 3);
        c.quadraticCurveTo(7, 2, 10, 3.5);
        c.moveTo(6, 8);
        c.quadraticCurveTo(10, 7, 14, 8.5);
        c.moveTo(2, 13);
        c.quadraticCurveTo(6, 12, 9, 13.5);
        c.stroke();
        g.circle(12, 13, 1.1, "rgba(90,50,20,0.6)", null, 0, c);
      } else if (m === "v") {
        g.rrect(0.5, 0.5, S - 1, S - 1, 1.5, "rgba(170,225,255,0.55)", "#e8f8ff", 1, c);
        c.fillStyle = "rgba(255,255,255,0.65)";
        c.beginPath();
        c.moveTo(3, 12);
        c.lineTo(11, 3);
        c.lineTo(13, 3);
        c.lineTo(5, 12);
        c.fill();
        c.fillRect(2, 2, 3, 1);
      } else if (m === "p") {
        g.rrect(0.5, 0.5, S - 1, S - 1, 3, g.rad(6, 5, 1, 14, ["#c8c8c8", "#9a9a9e", "#6a6a70"], c), null, 0, c);
        c.fillStyle = "rgba(0,0,0,0.2)";
        for (const [x, y] of [[4, 4], [11, 6], [6, 11], [12, 12], [9, 3]]) c.fillRect(x, y, 1.4, 1.4);
        if (cracked) {
          c.strokeStyle = "#2a2a30";
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(3, 1);
          c.lineTo(7, 6);
          c.lineTo(5, 9);
          c.lineTo(10, 15);
          c.moveTo(7, 6);
          c.lineTo(13, 5);
          c.stroke();
        }
      } else if (m === "a") {
        // steel I-beam
        g.rect(0, 0, S, S, "#4a5878", c);
        g.rect(0, 0, S, 3.5, "#b8c8e0", c);
        g.rect(0, S - 3.5, S, 3.5, "#9aaac8", c);
        g.rect(5.5, 3.5, 5, S - 7, "#8a9ab8", c);
        c.fillStyle = "#c8d2e4";
        for (const x of [2, 8, 14]) c.fillRect(x - 0.6, 1.2, 1.2, 1.2);
        c.fillStyle = "rgba(255,255,255,0.35)";
        c.fillRect(0, 0, S, 1);
      } else if (m === "h" || m === "f") {
        g.rrect(0.5, 0.5, S - 1, S - 1, 1, m === "f" ? "#8a8a8e" : "#b8b8b0", null, 0, c);
        c.fillStyle = "rgba(0,0,0,0.18)";
        for (const [x, y, r] of [[4, 4, 0.9], [10, 5, 0.7], [7, 10, 1], [12, 12, 0.8], [3, 12, 0.6]]) (c.beginPath(), c.arc(x, y, r, 0, Math.PI * 2), c.fill());
        if (m === "h") {
          c.strokeStyle = "rgba(0,0,0,0.25)";
          c.lineWidth = 1;
          c.strokeRect(1, 1, S - 2, S - 2);
        }
      } else if (m === "$") {
        g.rrect(1, 4, S - 2, S - 5, 2, g.lin(0, 4, 0, S, ["#ff5a4a", "#b81f20"], c), null, 0, c);
        c.strokeStyle = "#2a2a30";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(5, 4);
        c.lineTo(5, 1.5);
        c.lineTo(11, 1.5);
        c.lineTo(11, 4);
        c.stroke();
        g.rect(1, 8, S - 2, 1.5, "rgba(0,0,0,0.3)", c);
        g.rect(7, 7, 2, 3.5, "#ffd23f", c);
      } else if (m === "bomba") {
        g.circle(8, 9.5, 6, g.rad(6, 7, 0.5, 7, ["#6a6a7a", "#2a2a34", "#101014"], c), null, 0, c);
        g.rect(6.5, 2, 3, 2.5, "#4a4a58", c);
        c.strokeStyle = "#c8a070";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(8, 2);
        c.quadraticCurveTo(10, -0.5, 12, 1.5);
        c.stroke();
        g.circle(12.5, 1.5, 1.6, "#ffd23f", null, 0, c);
        g.circle(5.5, 7, 1.4, "rgba(255,255,255,0.4)", null, 0, c);
      } else if (m === "cemento") {
        c.beginPath();
        c.moveTo(2, 4);
        c.lineTo(14, 4);
        c.lineTo(12.5, 15);
        c.lineTo(3.5, 15);
        c.closePath();
        c.fillStyle = g.lin(2, 0, 14, 0, ["#8a96a8", "#c8d2e4", "#6a7488"], c);
        c.fill();
        g.ellipse(8, 4.5, 6, 1.8, "#7a7a7e", c);
        c.strokeStyle = "#3a4250";
        c.lineWidth = 1;
        c.beginPath();
        c.arc(8, 4, 6.5, Math.PI, 0);
        c.stroke();
      } else if (m === "martillo") {
        g.rect(7, 6, 2.5, 9, "#a86a34", c);
        g.rrect(2, 2.5, 12, 4.5, 1, g.lin(0, 2, 0, 7, ["#d8e0ec", "#6a7488"], c), null, 0, c);
      } else if (m === "iman") {
        c.lineWidth = 4;
        c.strokeStyle = "#e02a40";
        c.beginPath();
        c.arc(8, 7, 4.5, Math.PI, 0, true);
        c.stroke();
        c.strokeStyle = "#e02a40";
        c.beginPath();
        c.moveTo(3.5, 7);
        c.lineTo(3.5, 12);
        c.moveTo(12.5, 7);
        c.lineTo(12.5, 12);
        c.stroke();
        g.rect(1.5, 12, 4, 3, "#d8dce8", c);
        g.rect(10.5, 12, 4, 3, "#d8dce8", c);
      }
      c.restore();
    });
  }

  // ---------------------------------------------------------------- game
  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = {
      score: 0, level: api.level || 1, loop: 0, t: 0, lines: 0, total: 0,
      banner: 0, bannerText: "", sub: "", winT: 0, over: false, cascade: 0,
      // every floor finished earns a power (one of the four, in place of the
      // one in hand), thrown with B
      power: null,
    };
    // hardcore (see the engine): one run, saved at the start of every level
    const HC = api.hardcore(st);
    st.intro = st.level === 1 && !HC.on;
    let grid, piece, queue, goal, phase, shake = 0;
    // looks only: sprite effects (dust, shards, fire, sparks, the bucket) and
    // what the workers are doing
    let effects = [];
    const crew = { react: null, t: 0, idle: 0, pointT: 0 };
    function effect(name, x, y, o) {
      effects.push(Object.assign({ name, x, y, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, t: 0, life: 30, size: 16 }, o));
    }
    const das = { dir: 0, t: 0 };

    function buildLevel() {
      const idx = (st.level - 1) % LEVELS.length;
      const def = LEVELS[idx];
      st.loop = Math.floor((st.level - 1) / LEVELS.length);
      st.name = def.name;
      // every level is passed the same way: a number of floors, one more
      // each level (and four more on every lap of 20)
      goal = { n: 5 + (idx + 1) + st.loop * 4 };
      st.lines = 0;
      api.reached(st.level);
      grid = [];
      for (let r = 0; r < ROWS + HIDDEN; r++) grid.push(new Array(COLS).fill(null));
      def.rows.forEach((line, i) => {
        const r = ROWS + HIDDEN - def.rows.length + i;
        [...line].forEach((ch, c) => {
          if (ch !== ".") grid[r][c] = { m: ch === "$" ? "b" : ch, v: ((r * 5 + c * 3) % 3) + 1 };
        });
      });
      phase = null;
      effects = [];
      queue = [];
      while (queue.length < 3) queue.push(nextPiece());
      st.banner = 130;
      // a pause before the first piece falls, to look at the site and the
      // queue (any key starts at once)
      st.ready = READY;
      st.bannerText = HC.tag() + tr("NIVEL {n}", { n: st.level });
      st.sub = tr(def.name) + " · " + goalText();
      spawn();
    }
    function goalText() {
      return tr("completá {n} filas", { n: goal.n });
    }

    // the classic pieces out of a shuffled bag of the seven (no long wait
    // for any of them), the C or the cross now and then
    let bag = [];
    function nextPiece() {
      const L = ((st.level - 1) % 20) + 1 + st.loop * 4;
      const v = U.irnd(1, 3);
      let k;
      if (L >= 2 && U.chance(0.06)) k = "X5";
      else if (L >= 2 && U.chance(0.07)) k = "C5";
      else {
        if (!bag.length) {
          bag = CLASSIC.slice();
          for (let i = bag.length - 1; i > 0; i--) {
            const j = U.irnd(0, i);
            [bag[i], bag[j]] = [bag[j], bag[i]];
          }
        }
        k = bag.pop();
      }
      const roll = Math.random() * 100;
      const m = roll < 35 ? "b" : roll < 58 ? "m" : roll < 74 ? "v" : roll < 90 ? "p" : "a";
      return { k, m, v };
    }

    const gravity = () => {
      // every lap starts slow again, as fast as 6 levels further on the lap before
      const L = ((st.level - 1) % 20) + 1 + st.loop * 6;
      return Math.max(st.loop ? 3 : 4, Math.round(50 * Math.pow(0.87, L - 1)));
    };

    function fits(k, rot, x, y) {
      for (const [cx, cy] of ROT[k][rot]) {
        const c = x + cx, r = y + cy + HIDDEN;
        if (c < 0 || c >= COLS || r >= ROWS + HIDDEN) return false;
        if (r >= 0 && grid[r][c]) return false;
      }
      return true;
    }

    function spawn() {
      const n = queue.shift();
      queue.push(nextPiece());
      const xs = ROT[n.k][0].map((c) => c[0]);
      const w = Math.max(...xs) + 1;
      const x = Math.floor((COLS - w) / 2);
      let y = -1;
      if (!fits(n.k, 0, x, y)) y = -2;
      piece = { k: n.k, m: n.m, v: n.v, rot: 0, x, y, fall: 0, lock: 0, resets: 0 };
      crew.pointT = 40;
      if (!fits(n.k, 0, x, y)) topOut();
    }

    function topOut() {
      st.over = true;
      piece = null;
      api.gameOver(st.score);
    }

    function landed() {
      return !fits(piece.k, piece.rot, piece.x, piece.y + 1);
    }
    function touched() {
      if (landed() && piece.resets < MAX_RESETS) {
        piece.lock = 0;
        piece.resets++;
      }
    }
    function move(dx) {
      if (!fits(piece.k, piece.rot, piece.x + dx, piece.y)) return false;
      piece.x += dx;
      api.sfx("tick");
      touched();
      return true;
    }
    function rotate(dir) {
      if (SPECIAL[piece.k] || piece.k === "O") return;
      const to = (piece.rot + dir + 4) % 4;
      for (const [dx, dy] of KICKS) {
        if (fits(piece.k, to, piece.x + dx, piece.y + dy)) {
          piece.x += dx;
          piece.y += dy;
          piece.rot = to;
          api.sfx("move");
          touched();
          return;
        }
      }
    }
    // B: the piece still hanging from the crane is swapped for the power, on the cell of the piece nearest its middle
    function usePower() {
      if (!st.power || SPECIAL[piece.k]) return;
      const cells = ROT[piece.k][piece.rot];
      const mx = cells.reduce((n, c) => n + c[0], 0) / cells.length, my = cells.reduce((n, c) => n + c[1], 0) / cells.length;
      const [cx, cy] = cells.slice().sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0];
      const [x, y] = [(piece.x + cx + 0.5) * T, (piece.y + cy + 0.5) * T];
      parts.burst(x, y, 12, ["#ffffff", "#ffd23f", "#7fe0ff"], { speed: 2.5, life: 24 });
      piece = { k: st.power, m: null, rot: 0, x: piece.x + cx, y: piece.y + cy, fall: 0, lock: 0, resets: piece.resets };
      st.power = null;
      api.sfx("power");
    }
    const cellXY = (r, c) => [(c + 0.5) * T, (r - HIDDEN + 0.5) * T];
    function breakCell(r, c, why) {
      const b = grid[r][c];
      if (!b) return;
      const [x, y] = cellXY(r, c);
      const col = { b: ["#d86a48", "#b84a30", "#e8d8c8"], m: ["#d8a060", "#a86a34", "#ffb050"], v: ["#e8f8ff", "#aae0ff", "#ffffff"], p: ["#c8c8c8", "#8a8a8e"], a: ["#ffffff", "#ffd23f", "#8a96b0"], h: ["#c8c8c0", "#9a9a94"], f: ["#a8a8a8", "#7a7a7e"] }[b.m] || ["#ffffff"];
      parts.burst(x, y, b.m === "v" ? 7 : 4, col, { speed: b.m === "v" ? 3 : 2, up: 1.5, gravity: 0.25, life: 28 });
      if (b.m === "v") for (let i = 0; i < 3; i++) effect("esquirla", x, y, { vx: U.rnd(-2, 2), vy: U.rnd(-3, -1), g: 0.25, vr: U.rnd(-0.3, 0.3), life: 36, size: 6 });
      if (b.m === "a") for (let i = 0; i < 3; i++) effect("chispa", x + U.rnd(-6, 6), y + U.rnd(-6, 6), { life: 14, size: 6, vy: -0.5 });
      st.score += (MATS[b.m] ? MATS[b.m].pts : 10) * (why === "glass" ? 2 : 1);
      grid[r][c] = null;
    }

    function lock() {
      let above = true;
      const k = piece.k;
      const cells = ROT[k][piece.rot].map(([cx, cy]) => [piece.y + cy + HIDDEN, piece.x + cx]);
      for (const [r, c] of cells) if (r >= HIDDEN) above = false;
      api.sfx("place");
      if (SPECIAL[k]) {
        const [r, c] = cells[0];
        piece = null;
        if (!special(k, r, c)) startSettle();
        return;
      }
      for (const [r, c] of cells) if (r >= 0) grid[r][c] = { m: piece.m, v: piece.v };
      piece = null;
      if (above && !fullRows().length) return topOut();
      st.cascade = 0;
      startSettle();
    }

    // the cracked stone on the board (what the hammer shatters)
    const cracked = () => {
      const out = [];
      for (let r = 0; r < ROWS + HIDDEN; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] && grid[r][c].m === "p" && grid[r][c].cr) out.push([r, c]);
      return out;
    };
    // the bomb, the bucket of cement, the magnet and the hammer; true when
    // it starts a phase of its own (the hammer's shaking)
    function special(k, r, c) {
      if (k === "martillo") {
        // wherever it lands, the blow shakes every cracked stone loose
        shake = 10;
        api.sfx("steel");
        const [x, y] = cellXY(r, c);
        effect("martillo1", x, y - 4, { rot: -1.1, vr: 0.09, life: 14, size: 22 });
        effect("onda1", x, y + 4, { life: 10, size: 30, h: 15 });
        effect("onda2", x, y + 4, { life: 18, size: 44, h: 22 });
        for (let i = 0; i < 4; i++) effect("chispa", x + U.rnd(-6, 6), y + U.rnd(-4, 4), { vx: U.rnd(-1.5, 1.5), vy: U.rnd(-2, -0.5), g: 0.15, life: 18, size: 6 });
        parts.burst(x, y, 10, ["#ffffff", "#bff4ff", "#c8d2e4"], { speed: 2.5, up: 1, life: 22 });
        const cells = cracked();
        if (!cells.length) return false;
        crew.react = "asustado";
        crew.t = 40;
        phase = { kind: "hammer", t: 34, cells };
        return true;
      }
      if (k === "bomba") {
        shake = 12;
        api.sfx("boom");
        crew.react = "asustado";
        crew.t = 70;
        const [x, y] = cellXY(r, c);
        parts.burst(x, y, 30, ["#ffffff", "#ffd23f", "#ff8a3d", "#8a8a8e"], { speed: 4, life: 36 });
        const burn = [];
        for (let dr = -2; dr <= 2; dr++)
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || rr >= ROWS + HIDDEN || cc < 0 || cc >= COLS) continue;
            const b = grid[rr][cc];
            if (!b) continue;
            const near = Math.abs(dr) <= 1 && Math.abs(dc) <= 1;
            if (b.m === "m" && (near || Math.abs(dr) + Math.abs(dc) <= 2)) burn.push([rr, cc]);
            else if (!near || b.m === "a" || b.m === "$") continue;
            else if (b.m === "p" && !b.cr) b.cr = true;
            else breakCell(rr, cc);
          }
        // fire spreads along the wood that touches
        while (burn.length) {
          const [rr, cc] = burn.pop();
          const b = grid[rr] && grid[rr][cc];
          if (!b || b.m !== "m") continue;
          parts.burst(...cellXY(rr, cc), 6, ["#ffd23f", "#ff8a3d", "#ff4a20"], { speed: 1.5, up: 1.5, life: 30 });
          effect("fuego", cellXY(rr, cc)[0], cellXY(rr, cc)[1] - 4, { life: 40, size: 16, h: 20 });
          breakCell(rr, cc);
          for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) burn.push([rr + dr, cc + dc]);
        }
      } else if (k === "cemento") {
        // pours down and sideways into the holes around it
        api.sfx("splat");
        effect("cemento", ...cellXY(r, c), { life: 24, size: 18 });
        const q = [[r, c]], seen = new Set();
        let n = 0;
        const fill = [];
        while (q.length && n < 7) {
          q.sort((a, b) => b[0] - a[0]);
          const [rr, cc] = q.shift();
          const key = rr + "," + cc;
          if (seen.has(key) || rr < 0 || rr >= ROWS + HIDDEN || cc < 0 || cc >= COLS || grid[rr][cc]) continue;
          seen.add(key);
          fill.push([rr, cc]);
          n++;
          q.push([rr + 1, cc], [rr, cc - 1], [rr, cc + 1]);
        }
        for (const [rr, cc] of fill) {
          grid[rr][cc] = { m: "f" };
          parts.burst(...cellXY(rr, cc), 3, ["#9a9a9e", "#c8c8c8"], { speed: 1, life: 18 });
        }
      } else {
        // magnet: the steel in its row slides up against it
        api.sfx("charge");
        grid[r][c] = { m: "a" };
        for (const side of [-1, 1]) {
          let slot = c + side;
          for (let cc = c + side; cc >= 0 && cc < COLS; cc += side) {
            const b = grid[r][cc];
            if (!b) continue;
            if (b.m === "a") {
              grid[r][cc] = null;
              while (grid[r][slot]) slot += side;
              grid[r][slot] = b;
              parts.burst(...cellXY(r, slot), 4, ["#ffffff", "#c8d2e4"], { speed: 1.4, life: 14 });
              effect("chispa", ...cellXY(r, slot), { life: 14, size: 7 });
              slot += side;
            } else slot = cc + side;
          }
        }
      }
      return false;
    }
    // the shaking is over: the cracked stone crumbles
    function finishHammer() {
      const cells = phase.cells;
      phase = null;
      api.sfx("boom");
      shake = 8;
      for (const [r, c] of cells) {
        const b = grid[r][c];
        if (!b || b.m !== "p" || !b.cr) continue;
        const [x, y] = cellXY(r, c);
        effect("polvo", x, y, { vx: U.rnd(-0.4, 0.4), vy: -0.4, life: 30, size: 22, h: 18 });
        parts.burst(x, y, 6, ["#c8c8c8", "#8a8a8e", "#5a5a60"], { speed: 2.4, up: 1.5, gravity: 0.25, life: 30 });
        breakCell(r, c);
      }
      st.cascade = 0;
      startSettle();
    }
    // the power for a finished floor: the hammer only when there's cracked
    // stone for it (or stone in the floors being cleared, that cracks now)
    function pickPower(rows) {
      const stone = cracked().length || rows.some((r) => grid[r].some((b) => b && b.m === "p"));
      return U.pick(stone ? POWERS : POWERS.filter((k) => k !== "martillo"));
    }

    function fullRows() {
      const out = [];
      for (let r = 0; r < ROWS + HIDDEN; r++) if (grid[r].every((v) => v)) out.push(r);
      return out;
    }

    // After every lock: clear full rows, let loose chunks fall, and repeat
    // while the falls keep completing rows (a cascade).
    function startSettle() {
      const full = fullRows();
      if (full.length) {
        phase = { kind: "clear", rows: full, t: CLEAR_T };
        st.cascade++;
        const n = full.length;
        const pts = LINE_PTS[Math.min(n, 6)] * (((st.level - 1) % 20) + 1) * st.cascade;
        st.score += pts;
        st.lines += n;
        st.linePulse = 30;
        st.total += n;
        st.power = pickPower(full);
        const y = (full[0] - HIDDEN + n / 2) * T;
        floats.add(FW / 2, y, st.cascade > 1 ? tr("¡CASCADA x{n}! +{pts}", { n: st.cascade, pts }) : tr("¡PISO TERMINADO! +{pts}", { pts }), st.cascade > 1 ? "#ffd84a" : "#fff");
        // the crew cheers (longer for a cascade)
        crew.react = "festeja";
        crew.t = 60 + st.cascade * 40;
        if (n >= 3 || st.cascade > 1) shake = 8;
        api.sfx(st.cascade > 1 ? "life" : "brick");
        return;
      }
      if (fallStep(true)) {
        phase = { kind: "fall", t: FALL_T };
        return;
      }
      phase = null;
      if (!checkWin()) spawn();
    }
    function finishClear() {
      const rows = phase.rows;
      const glass = new Set();
      for (const r of rows) {
        for (let c = 0; c < COLS; c++) {
          const b = grid[r][c];
          if (!b) continue;
          if (b.m === "p" && !b.cr) {
            b.cr = true;
            api.sfx("steel");
            continue;
          }
          breakCell(r, c);
        }
        for (const rr of [r - 1, r + 1]) if (rr >= 0 && rr < ROWS + HIDDEN && !rows.includes(rr)) for (let c = 0; c < COLS; c++) if (grid[rr][c] && grid[rr][c].m === "v") glass.add(rr + "," + c);
      }
      // glass next to a cleared floor shatters
      if (glass.size) api.sfx("pop");
      for (const k of glass) {
        const [r, c] = k.split(",").map(Number);
        breakCell(r, c, "glass");
      }
      for (let x = 0; x < COLS; x++) parts.burst((x + 0.5) * T, (rows[0] - HIDDEN + 0.5) * T, 2, ["#e8d8c0", "#c8b8a0"], { speed: 1.5, up: 0.5, life: 30 });
      for (const r of rows) for (let x = 1; x < COLS; x += 3) effect("polvo", (x + 0.5) * T, (r - HIDDEN + 0.5) * T, { vx: U.rnd(-0.4, 0.4), vy: -0.4, life: 34, size: 22, h: 18 });
      phase = null;
      startSettle();
    }
    // Groups of touching blocks that rest on nothing drop one row together;
    // returns whether anything moved (dry: only check).
    function fallStep(dry) {
      const R = ROWS + HIDDEN;
      const id = grid.map((row) => row.map(() => -1));
      const groups = [];
      for (let r = 0; r < R; r++)
        for (let c = 0; c < COLS; c++) {
          if (!grid[r][c] || id[r][c] >= 0) continue;
          const gi = groups.length, cells = [];
          const q = [[r, c]];
          id[r][c] = gi;
          while (q.length) {
            const [rr, cc] = q.pop();
            cells.push([rr, cc]);
            for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nr = rr + dr, nc = cc + dc;
              if (nr < 0 || nr >= R || nc < 0 || nc >= COLS || !grid[nr][nc] || id[nr][nc] >= 0) continue;
              id[nr][nc] = gi;
              q.push([nr, nc]);
            }
          }
          groups.push(cells);
        }
      // supported: on the floor, or resting on a supported group (concrete too: it
      // used to stay fixed in the air, and a row stuck to it never fell)
      const sup = groups.map((cells) => cells.some(([r]) => r === R - 1));
      let changed = true;
      while (changed) {
        changed = false;
        groups.forEach((cells, gi) => {
          if (sup[gi]) return;
          if (cells.some(([r, c]) => r + 1 < R && id[r + 1][c] >= 0 && id[r + 1][c] !== gi && sup[id[r + 1][c]])) {
            sup[gi] = true;
            changed = true;
          }
        });
      }
      const loose = groups.filter((_, gi) => !sup[gi]);
      if (dry || !loose.length) return loose.length > 0;
      // move every loose group down one row (bottom rows first)
      const all = loose.flat().sort((a, b) => b[0] - a[0]);
      for (const [r, c] of all) {
        grid[r + 1][c] = grid[r][c];
        grid[r][c] = null;
      }
      return true;
    }
    function checkWin() {
      const done = st.lines >= goal.n;
      if (!done) return false;
      const bonus = 1000 * (((st.level - 1) % 20) + 1);
      st.score += bonus;
      st.winT = 150;
      st.banner = 140;
      st.bannerText = "¡OBRA TERMINADA!";
      st.sub = "+" + bonus;
      api.sfx("clear");
      return true;
    }

    buildLevel();
    // hardcore left mid-level: the building as it was, the piece falling
    // and the ones coming
    api.persist({
      save: () => ({ st, grid, piece, queue, goal, phase, bag }),
      load: (s) => {
        Object.assign(st, s.st);
        ({ grid, piece, queue, goal, phase, bag } = s);
        effects = [];
      },
    });

    function update(inp) {
      st.t++;
      if (st.linePulse > 0) st.linePulse--;
      if (st.intro) {
        st.introT = (st.introT || 0) + 1;
        if (st.introT > 20 && (inp.pressed.a || inp.pressed.b)) {
          st.intro = false;
          api.sfx("select");
        }
        return;
      }
      if (st.banner > 0) st.banner--;
      if (shake > 0) shake--;
      parts.update();
      floats.update();
      for (const e of effects) (e.t++, (e.vy += e.g), (e.x += e.vx), (e.y += e.vy), (e.rot += e.vr));
      effects = effects.filter((e) => e.t < e.life);
      if (crew.t > 0 && --crew.t === 0) crew.react = null;
      if (crew.pointT > 0) crew.pointT--;
      // nothing pressed for a while: the crew dozes off
      crew.idle = Object.values(inp.held).some((v) => v) ? 0 : crew.idle + 1;
      if (st.over) return;
      if (st.winT > 0) {
        if (--st.winT === 0) {
          if (HC.cleared(st.level)) return;
          st.level++;
          buildLevel();
        }
        return;
      }
      if (phase) {
        if (--phase.t > 0) return;
        if (phase.kind === "clear") finishClear();
        else if (phase.kind === "hammer") finishHammer();
        else if (fallStep(false)) phase.t = FALL_T;
        else {
          api.sfx("bump");
          phase = null;
          startSettle();
        }
        return;
      }
      if (!piece) return;
      // the pause at the start of a level: the piece waits at the top until
      // the time is up or a key is pressed (that press only starts it)
      if (st.ready > 0) {
        const p = inp.pressed;
        if (--st.ready > 0 && !(p.a || p.b || p.left || p.right || p.up || p.down)) return;
        st.ready = 0;
        st.banner = Math.min(st.banner, 12);
        das.dir = inp.held.left && !inp.held.right ? -1 : inp.held.right && !inp.held.left ? 1 : 0;
        das.t = 0;
        return;
      }

      // sideways with auto-repeat
      const dir = inp.held.left && !inp.held.right ? -1 : inp.held.right && !inp.held.left ? 1 : 0;
      if (dir !== das.dir) {
        das.dir = dir;
        das.t = 0;
        if (dir) move(dir);
      } else if (dir && ++das.t >= DAS && (das.t - DAS) % ARR === 0) move(dir);

      if (inp.pressed.a) rotate(1);
      if (inp.pressed.b) usePower();

      // gravity (down speeds it up and is worth a point per row)
      const soft = inp.held.down;
      const every = soft ? Math.min(2, gravity()) : gravity();
      if (++piece.fall >= every) {
        piece.fall = 0;
        if (!landed()) {
          piece.y++;
          if (soft) st.score++;
          piece.lock = 0;
        }
      }
      if (landed()) {
        if (++piece.lock >= LOCK) lock();
      }
    }

    // ---------------------------------------------------------------- draw
    // the mask of a cell among a set of cells of the same material
    function maskOf(has, cx, cy) {
      return (has(cx, cy - 1) ? 1 : 0) | (has(cx + 1, cy) ? 2 : 0) | (has(cx, cy + 1) ? 4 : 0) | (has(cx - 1, cy) ? 8 : 0);
    }
    function drawPiece(k, m, rot, x, y, size, alpha, v) {
      const img = blockSprite(SPECIAL[k] ? k : m, size);
      const cells = ROT[k][rot];
      const has = (cx, cy) => cells.some((c) => c[0] === cx && c[1] === cy);
      if (alpha !== undefined) ctx.globalAlpha = Math.min(ctx.globalAlpha, alpha);
      for (const [cx, cy] of cells) ctx.drawImage(blockArt(SPECIAL[k] ? k : m, maskOf(has, cx, cy), size, false, v) || img, x + cx * size, y + cy * size, size, size);
      if (alpha !== undefined) ctx.globalAlpha = 1;
    }
    // centred on (cx, cy); with bottom, cy is where the piece rests
    function drawCentered(n, cx, cy, size, bottom) {
      const cells = ROT[n.k][0];
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
      const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
      if (bottom) cy -= (h * size) / 2;
      drawPiece(n.k, n.m, 0, cx - (w / 2 + Math.min(...xs)) * size, cy - (h / 2 + Math.min(...ys)) * size, size, undefined, n.v);
    }
    // the city behind the building site, by time of day
    function drawCity(W) {
      const time = Math.floor(((st.level - 1) % 20) / 5);
      const sk = SKIES[time];
      // the city painted at this time of day, its sun or moon in the picture
      if (g.backdrop("building/ciudad-" + TIMES[time], st.t, { w: 640, h: 360, dim: sk.night ? 0.2 : 0.1 })) {
        // birds crossing by day
        if (!sk.night)
          for (let i = 0; i < 3; i++) {
            const bird = art("pajaro" + (((st.t >> 3) + i) % 2 + 1), 10, 6);
            const bx = ((st.t * (0.4 + i * 0.1) + i * 230) % (W + 60)) - 30;
            if (bird) ctx.drawImage(bird, bx, 50 + i * 22 + Math.sin(st.t * 0.03 + i) * 6, 10, 6);
          }
        return;
      }
      g.rect(0, 0, W, H, g.lin(0, 0, 0, H, sk.sky));
      if (sk.night) for (let i = 0; i < 40; i++) g.circle((i * 97) % W, (i * 53) % 160, (i % 3) * 0.4 + 0.6, `rgba(255,255,255,${0.3 + 0.3 * Math.sin(st.t * 0.05 + i)})`);
      g.circle(W * 0.82, 70, 26, sk.sun);
      g.circle(W * 0.82, 70, 40, sk.sun.replace(/^#(..)(..)(..)$/, (_, r, gg, b) => `rgba(${parseInt(r, 16)},${parseInt(gg, 16)},${parseInt(b, 16)},0.2)`));
      for (const [layer, col] of [[0, sk.city[0]], [1, sk.city[1]]]) {
        for (let i = 0, x = -20 + layer * 30; x < W; i++) {
          const w = 40 + ((i * 37 + layer * 11) % 50), h = 90 + ((i * 53 + layer * 29) % 120) - layer * 30;
          const top = H - h;
          g.rect(x, top, w, h, col);
          if (layer === 1)
            for (let wy = top + 8; wy < H - 10; wy += 14)
              for (let wx = x + 6; wx < x + w - 8; wx += 10) if ((wx * 3 + wy * 7 + i) % 5 < 2) g.rect(wx, wy, 5, 7, sk.win);
          x += w + 6;
        }
      }
    }

    // the building going up behind the well: a floor more every level
    function drawBuilding(fx) {
      const floor = art("edificio-piso", 260, 48), top = art("edificio-techo", 260, 48);
      if (!floor || !top) return;
      const n = Math.min(13, 2 + ((st.level - 1) % 20));
      const x = fx + FW / 2 - 130;
      let y = FY + FH + 8 - 24;
      for (let i = 0; i < n; i++, y -= 24) ctx.drawImage(floor, x, y, 130 * 2, 24);
      ctx.drawImage(top, x, y, 260, 24);
    }
    // the tower crane beside the well, its jib over it, the trolley and hook
    function drawCrane(fx, midX, topY) {
      const tower = art("torre", 16, 32), jib = art("pluma", 32, 12), cab = art("cabina" + (crew.react === "festeja" && (st.t >> 4) % 2 ? 2 : 1), 24, 22);
      const cw = art("contrapeso", 20, 16), trolley = art("carro", 18, 8), hook = art("gancho", 8, 10);
      if (!tower || !jib || !cab || !cw || !trolley || !hook) return false;
      const tx = fx - 52, jy = FY - 44;
      for (let y = jy + 12; y < FY + FH + 8; y += 32) ctx.drawImage(tower, tx, y, 16, 32);
      for (let x = tx - 40; x < fx + FW + 30; x += 32) ctx.drawImage(jib, x, jy, 32, 12);
      ctx.drawImage(cw, tx - 40, jy + 12, 20, 16);
      ctx.drawImage(cab, tx + 12, jy + 12, 24, 22);
      const x = fx + (midX === undefined ? FW / 2 : midX);
      ctx.drawImage(trolley, x - 9, jy + 10, 18, 8);
      if (topY !== undefined) {
        ctx.strokeStyle = "#2a2a30";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, jy + 17);
        ctx.lineTo(x, FY + topY - 9);
        ctx.stroke();
        ctx.drawImage(hook, x - 4, FY + topY - 10, 8, 10);
      }
      return true;
    }
    // scaffolding on both sides, cones, and the three workers on it
    function drawSite(fx) {
      const sc = art("andamio", 20, 48), cone = art("cono", 8, 10);
      if (!sc || !cone) return false;
      for (const x of [fx - 22, fx + FW + 2]) for (let y = FY + FH + 8 - 48; y > FY - 40; y -= 48) ctx.drawImage(sc, x, y, 20, 48);
      for (const x of [fx - 34, fx + FW + 26]) ctx.drawImage(cone, x, FY + FH - 2, 8, 10);
      // who does what: cheering, scared of the bomb, pointing at the next piece, dozing, hammering
      const bomb = piece && piece.k === "bomba";
      const spots = [["o1", fx - 20, FY + FH + 8 - 48 * 2 + 22, 1], ["o2", fx + FW + 4, FY + FH + 8 - 48 * 4 + 22, -1], ["o3", fx + FW + 28, FY + FH + 8, -1]];
      spots.forEach(([pal, x, feet, face], i) => {
        let pose;
        const beat = (st.t >> 4) % 2 ? 1 : 2;
        if (crew.react === "festeja") pose = ((st.t + i * 5) >> 3) % 2 ? "festeja1" : "festeja2";
        else if (crew.react === "asustado" || bomb) pose = "asustado";
        else if (crew.idle > 480) pose = "duerme" + beat;
        else if (crew.pointT > 0 && i === 1) pose = "senala";
        else pose = i === 0 || (st.t + i * 200) % 600 < 240 ? "martilla" + beat : "quieto";
        const img = art("obrero-" + pose, 16, 24, pal);
        if (img) g.sprite(img, x + 8, feet - 12, { flip: face < 0 });
      });
      return true;
    }

    function draw() {
      const W = Retro.W;
      const fx = Math.round((W - FW) / 2);
      drawCity(W);
      // the site (crane, well and trailer) shrinks to fit between the
      // on-screen controls
      const k = g.fieldK(FW + 200);
      ctx.save();
      g.zoom(k);
      drawBuilding(fx);
      const cellsNow = piece && ROT[piece.k][piece.rot];
      const craneAt = piece ? [(piece.x + (Math.max(...cellsNow.map((c) => c[0])) + 1) / 2) * T, (piece.y + Math.min(...cellsNow.map((c) => c[1]))) * T] : [];
      const illustrated = drawCrane(fx, ...craneAt) && drawSite(fx);

      // scaffolding around the well
      for (const px of illustrated ? [] : [fx - 14, fx + FW + 6]) {
        g.rect(px, FY - 30, 8, FH + 40, "#8a6a3a");
        g.rect(px + 2, FY - 30, 2, FH + 40, "rgba(255,255,255,0.25)");
      }
      for (let y = FY; y < (illustrated ? 0 : FY + FH); y += 48) {
        ctx.strokeStyle = "rgba(90,70,40,0.8)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(fx - 10, y);
        ctx.lineTo(fx - 2, y + 24);
        ctx.moveTo(fx + FW + 10, y);
        ctx.lineTo(fx + FW + 2, y + 24);
        ctx.stroke();
      }
      g.rect(fx - 16, FY + FH, FW + 32, 8, "#5a4a3a");
      ctx.save();
      const sh = shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0;
      ctx.translate(fx + sh, FY);
      g.rect(0, 0, FW, FH, "rgba(20,24,40,0.82)");
      ctx.strokeStyle = "rgba(120,180,255,0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < COLS; c++) (ctx.moveTo(c * T + 0.5, 0), ctx.lineTo(c * T + 0.5, FH));
      for (let r = 1; r < ROWS; r++) (ctx.moveTo(0, r * T + 0.5), ctx.lineTo(FW, r * T + 0.5));
      ctx.stroke();
      // the floors still to go, big and faint behind the blocks
      {
        const left = Math.max(0, goal.n - st.lines), pulse = st.linePulse > 0 ? st.linePulse / 30 : 0;
        g.text(String(left), FW / 2, FH * 0.3, { size: 92 + pulse * 18, align: "center", color: `rgba(255,214,90,${0.13 + pulse * 0.3})`, shadow: false });
        g.text(left === 1 ? tr("FALTA 1 FILA") : tr("FALTAN {n} FILAS", { n: left }), FW / 2, FH * 0.3 + 52, { size: 13, align: "center", color: `rgba(255,214,90,${0.22 + pulse * 0.4})`, shadow: false });
      }

      // settled blocks; rows being cleared flash
      for (let r = HIDDEN; r < ROWS + HIDDEN; r++) {
        const clr = phase && phase.kind === "clear" && phase.rows.includes(r);
        for (let c = 0; c < COLS; c++) {
          const b = grid[r][c];
          if (!b) continue;
          let x = c * T, y = (r - HIDDEN) * T;
          if (phase && phase.kind === "hammer" && b.m === "p" && b.cr) {
            const k = 1 + (34 - phase.t) / 12;
            x += Math.sin(st.t * 2.1 + c * 1.7 + r) * k;
            y += Math.cos(st.t * 2.7 + c + r * 1.3) * k * 0.6;
          }
          if (clr && (phase.t >> 2) % 2 && !(b.m === "p" && !b.cr)) g.rrect(x + 1, y + 1, T - 2, T - 2, 3, "#ffffff");
          else {
            const same = (cc, rr) => rr >= HIDDEN && rr < ROWS + HIDDEN && cc >= 0 && cc < COLS && grid[rr][cc] && grid[rr][cc].m === b.m && b.m !== "$";
            ctx.drawImage(blockArt(b.m, maskOf(same, c, r), T, b.cr, b.v) || blockSprite(b.m, T, b.cr), x, y, T, T);
          }
          if (b.m === "$") g.circle(x + T / 2, y + T / 2, 10 + Math.sin(st.t * 0.15) * 2, "rgba(255,90,74,0.15)");
        }
      }

      if (piece) {
        const cells = ROT[piece.k][piece.rot];
        // the crane's cable down to the piece
        const midX = (piece.x + (Math.max(...cells.map((c) => c[0])) + 1) / 2) * T;
        const topY = (piece.y + Math.min(...cells.map((c) => c[1]))) * T;
        if (!illustrated) {
          ctx.strokeStyle = "#2a2a30";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(midX, -30);
          ctx.lineTo(midX, topY - 3);
          ctx.stroke();
          g.rrect(midX - 3, topY - 5, 6, 4, 1, "#ffd23f");
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(-2, -40, FW + 4, FH + 40);
        ctx.clip();
        const blink = landed() && piece.lock > LOCK - 10 && (piece.lock >> 1) % 2;
        drawPiece(piece.k, piece.m, piece.rot, piece.x * T, piece.y * T, T, blink ? 0.6 : undefined, piece.v);
        if (piece.k === "bomba" && (st.t >> 2) % 2) g.circle(piece.x * T + 12.5, piece.y * T + 1.5, 2.5, "#fff6c0");
        ctx.restore();
        if (!illustrated) {
          // the crane's trolley on its jib
          g.rect(-24, -38, FW + 48, 6, "#ffc21f");
          for (let x = -20; x < FW + 24; x += 10) g.rect(x, -37, 1.5, 4, "rgba(0,0,0,0.35)");
          g.rrect(midX - 9, -36, 18, 8, 2, "#3a3a44");
        }
      }
      // effects: dust, glass shards, fire on the wood, sparks, the cement bucket tipping over
      for (const e of effects) {
        const k = e.t / e.life;
        const name = e.name === "fuego" ? "fuego" + (((e.t >> 2) % 4) + 1) : e.name === "polvo" ? "polvo" + (k < 0.5 ? 1 : 2) : e.name === "cemento" ? (k < 0.5 ? "cemento2" : "cemento3") : e.name;
        const img = art(name, e.size, e.h || e.size);
        if (!img) continue;
        ctx.globalAlpha = e.name === "cemento" ? 1 : Math.min(1, (1 - k) * 2);
        g.sprite(img, e.x, e.y, { rot: e.rot });
        if (e.name === "cemento" && k > 0.5) g.sprite(art("salpicon", 16, 10) || img, e.x + 4, e.y + 10);
        ctx.globalAlpha = 1;
      }
      parts.draw();
      floats.draw();
      ctx.restore();

      // next pieces, on the trailer to the right
      const rw = 76, bx = fx + FW + 22;
      g.panel(bx, FY, rw, 150, { r: 12 });
      g.rect(bx + 6, FY + 4, rw - 12, 4, "#ffd23f");
      g.text("SIGUE", bx + rw / 2, FY + 18, { size: 11, weight: 600, align: "center", color: "#ffd23f", shadow: false });
      // the dump truck bringing the next piece, rocking a little
      const truck = art("camion", 68, 37);
      if (truck) {
        ctx.drawImage(truck, bx + 4, FY + 62 + ((st.t >> 3) % 2) * 0.6, 68, 37);
        drawCentered(queue[0], bx + 26, FY + 66, 9, true);
      } else drawCentered(queue[0], bx + rw / 2, FY + 54, 12);
      ctx.globalAlpha = 0.75;
      drawCentered(queue[1], bx + rw / 2, FY + 112, 9);
      ctx.globalAlpha = 1;

      // the power in hand, under it: out with B
      const py = FY + 160;
      g.panel(bx, py, rw, 76, { r: 12 });
      g.rect(bx + 6, py + 4, rw - 12, 4, "#7fe0ff");
      g.text("PODER  B", bx + rw / 2, py + 18, { size: 11, weight: 600, align: "center", color: "#7fe0ff", shadow: false });
      const ready = st.power && piece && !SPECIAL[piece.k];
      if (st.power) {
        const k = st.power, s = 26, x = bx + rw / 2 - s / 2, yy = py + 28;
        if (ready) g.circle(x + s / 2, yy + s / 2, 17 + Math.sin(st.t * 0.15) * 2, "rgba(127,224,255,0.25)");
        ctx.drawImage(blockArt(k, 0, s) || blockSprite(k, s), x, yy, s, s);
        g.text({ bomba: "Bomba", cemento: "Cemento", iman: "Imán", martillo: "Martillo" }[k], bx + rw / 2, py + 64, { size: 10, weight: 600, align: "center", color: "#fff", shadow: false });
      } else g.text("completá un piso", bx + rw / 2, py + 48, { size: 9, weight: 600, align: "center", color: "rgba(255,255,255,0.6)", shadow: false });

      // score panel, left of the well
      const left = Math.max(0, goal.n - st.lines);
      const goalChip = ["FALTAN", left === 1 ? tr("1 FILA") : tr("{n} FILAS", { n: left }), st.linePulse > 0 && (st.t >> 2) % 2 ? "#ffffff" : "#ffd84a"];
      const items = [
        ["PUNTOS", String(st.score)],
        HC.hud(api.hiscore),
        ["NIVEL", String(st.level), "#b06cff"],
        goalChip,
      ];
      ctx.restore();
      g.sideHud(fx - 100, FW + 200, items, [], k);
      if (st.banner > 0 && !st.intro) g.banner(st.bannerText, st.sub, 140 - st.banner);
      // after the title, the countdown of the pause (small: the site shows)
      else if (st.ready > 0 && !st.intro && !st.over) {
        const a = Math.min(1, (st.ready - 1) / 12);
        ctx.save();
        ctx.globalAlpha = a;
        g.text(tr("¡PREPARATE! {n}", { n: Math.ceil(st.ready / 60) }), W / 2, 150, { size: 24, align: "center", color: "#ffd84a", stroke: "rgba(40,20,60,0.85)", strokeWidth: 6 });
        if ((st.t >> 4) % 2 === 0) g.text("Tocá un botón para empezar ya", W / 2, 174, { size: 13, weight: 600, align: "center", color: "#ffffff", stroke: "rgba(40,20,60,0.85)", strokeWidth: 4 });
        ctx.restore();
      }
      if (st.intro) drawIntro();
    }

    // How to play: controls, materials, special pieces, cascades and goals
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 366;
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(10,8,4,0.55)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(30,26,18,0.95)" });
      g.text("BUILDING", DW / 2, 32, { size: 34, align: "center", color: g.lin(0, 14, 0, 50, ["#fff6c0", "#ffc21f", "#e07a10"]), stroke: "#2a1a08", strokeWidth: 8 });
      g.text("◀ ▶ mover  ·  A girar  ·  ▼ bajar  ·  B tirar el poder", DW / 2, 64, { size: 14, weight: 600, align: "center", color: "#fff2e0", shadow: false });
      g.text("La grúa baja las piezas. Completá un piso y se borra; lo que queda flotando cae, y puede armar otro.", DW / 2, 82, { size: 10.5, weight: 600, align: "center", color: "#ffe680", shadow: false });
      g.text("MATERIALES", 24, 108, { size: 12, color: "#ffc21f", shadow: false });
      ["b", "m", "v", "p", "a", "h"].forEach((m, i) => {
        const x = 24 + 42 + i * 89;
        ctx.drawImage(blockArt(m, 0, 20, false, 1) || blockSprite(m, 20), x - 10, 118, 20, 20);
        g.text(MATS[m].name, x, 150, { size: 12, align: "center", color: "#ffffff", shadow: false });
        g.text(MATS[m].desc, x, 164, { size: 9, weight: 600, align: "center", color: "#e8dcc8", shadow: false });
      });
      g.text("PODERES · cada piso terminado te da uno nuevo; con B reemplaza la pieza que cae", 24, 192, { size: 12, color: "#ffc21f", shadow: false });
      [["bomba", "Bomba", "demuele lo de alrededor"], ["cemento", "Cemento", "rellena los huecos"], ["iman", "Imán", "junta el acero de su fila"], ["martillo", "Martillo", "rompe la piedra rajada"]].forEach(([m, name, desc], i) => {
        const x = 78 + i * 141;
        ctx.drawImage(blockArt(m, 0, 22) || blockSprite(m, 22), x - 11, 200, 22, 22);
        g.text(name, x, 234, { size: 12, align: "center", color: "#ffffff", shadow: false });
        g.text(desc, x, 248, { size: 9.5, weight: 600, align: "center", color: "#e8dcc8", shadow: false });
      });
      g.text("OBJETIVO: completá las filas que pide cada nivel (cada nivel pide unas más)", DW / 2, 278, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      g.text("Cuando una caída completa otro piso es una CASCADA: los puntos se multiplican.", DW / 2, 296, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 336, { size: 16, align: "center", color: "#7dff9a" });
      g.text("Music by Krzysztof Szymanski from Pixabay", DW / 2, 355, { size: 11, weight: 500, align: "center", color: "rgba(255,240,215,0.7)", shadow: false });
      ctx.restore();
    }

    // The record skyscraper going up (the record ending; t: its frames).
    // Its drawing (110x240) is cut in rows: the podium (193-240) lands
    // first, then the 14 floors of offices (9 high from 70 to 196) one by
    // one from the bottom, each falling into place with a puff of dust; the
    // crown and spire (0-70) hang from the crane's hook, swinging, and are
    // lowered onto them. Then the offices light up from the bottom, the
    // beacon blinks and paper streamers fall.
    const TOWER = { podium: 8, floors: 18, every: 5, fall: 9, lower: 70, land: 116, lit: 126 };
    function recordTower(t, lay, s) {
      const gy = lay.ground;
      const ch = Math.min(gy - 140, ((lay.side - 10) * 240) / 110), u = ch / 240, cw = 110 * u;
      const img = art("rascacielos", Math.round(cw), Math.round(ch));
      if (!img) return;
      const left = lay.lx - cw / 2, top = gy - 237 * u, ky = img.height / 240;
      const ease = (k) => 1 - Math.pow(1 - U.clamp(k, 0, 1), 3);
      // a band of the drawing (y0 to y1) at its place, dy above it
      const band = (y0, y1, dy, alpha) => {
        if (alpha <= 0) return;
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, 0, y0 * ky, img.width, (y1 - y0) * ky, left, top + y0 * u + dy, cw, (y1 - y0) * u);
        ctx.globalAlpha = 1;
      };
      // a puff of dust where a floor lands: two soft clouds at its ends
      const dust = (y, since) => {
        if (since < 0 || since > 16) return;
        const k = since / 16;
        for (const x of [left + 6 * u, left + cw - 6 * u]) {
          const r = (6 + k * 16) * u;
          g.circle(x + (x < lay.lx ? -1 : 1) * k * 10 * u, y - k * 4 * u, r, g.rad(x, y, 1, r, [`rgba(220,205,180,${0.55 * (1 - k)})`, "rgba(220,205,180,0)"]));
        }
      };
      // the tower crane behind it: its trolley right over the tower
      const c = (gy - 4) / 297, craneL = lay.lx - 40 * c, craneTop = gy - 297 * c;
      const crane = art("grua", Math.round(120 * c), Math.round(300 * c));
      if (crane) g.sprite(crane, craneL + 60 * c, craneTop + 150 * c);
      // the podium and the floors, falling into place from the bottom up
      const fall = (start) => {
        const k = U.clamp((t - start) / TOWER.fall, 0, 1);
        return { dy: -(1 - k * k) * 22 * u, a: Math.min(1, (t - start) / 3) };
      };
      let p = fall(TOWER.podium);
      band(193, 240, p.dy, p.a);
      dust(gy, t - TOWER.podium - TOWER.fall);
      for (let k = 0; k < 14; k++) {
        const y0 = 70 + (13 - k) * 9, start = TOWER.floors + k * TOWER.every;
        p = fall(start);
        band(y0, y0 + 9 + (k === 0 ? 3 : 0), p.dy, p.a);
        dust(top + (y0 + 9) * u, t - start - TOWER.fall);
      }
      // the lights coming on, floor by floor from the bottom
      const lit = U.clamp((t - TOWER.lit) / 40, 0, 1);
      if (lit > 0) {
        const lights = art("rascacielos-luces", Math.round(cw), Math.round(ch));
        if (lights) {
          const y0 = 196 - lit * 170;
          ctx.globalAlpha = 0.6 + 0.4 * Math.min(1, lit * 2);
          ctx.drawImage(lights, 0, y0 * ky, lights.width, (240 - y0) * ky, left, top + y0 * u, cw, (240 - y0) * u);
          ctx.globalAlpha = 1;
        }
      }
      // the crown on the crane's hook: lifted, swinging, lowered and set
      const jib = craneTop + 38 * c;
      const L0 = 26 * c, L1 = top - 4 * u - 20 * c - jib;
      const lower = U.clamp((t - TOWER.lower) / (TOWER.land - TOWER.lower), 0, 1);
      const back = U.clamp((t - TOWER.land - 6) / 30, 0, 1);
      const L = t < TOWER.land ? L0 + (L1 - L0) * (lower < 0.5 ? 2 * lower * lower : 1 - Math.pow(-2 * lower + 2, 2) / 2) : L1 + (L0 - L1) * ease(back);
      const swing = t < TOWER.land ? Math.sin(t * 0.08) * 0.07 * (1 - lower) : 0;
      const hook = art("gancho-grua", Math.round(17 * c), Math.round(24 * c));
      ctx.save();
      ctx.translate(lay.lx, jib);
      ctx.rotate(swing);
      ctx.strokeStyle = "#22252c";
      ctx.lineWidth = Math.max(1, 0.9 * c);
      ctx.beginPath();
      ctx.moveTo(-1.2 * c, 0);
      ctx.lineTo(-1.2 * c, L + 2 * c);
      ctx.moveTo(1.2 * c, 0);
      ctx.lineTo(1.2 * c, L + 2 * c);
      ctx.stroke();
      if (hook) g.sprite(hook, 0, L + 12 * c);
      if (t < TOWER.land) {
        // the slings from the hook to the crown's shoulders, then the crown
        const hb = L + 22 * c, ct = hb + 4 * u;
        ctx.strokeStyle = "#3a3e48";
        ctx.lineWidth = Math.max(0.8, 0.6 * c);
        ctx.beginPath();
        ctx.moveTo(0, hb);
        ctx.lineTo(-18 * u, ct + 42 * u);
        ctx.moveTo(0, hb);
        ctx.lineTo(18 * u, ct + 42 * u);
        ctx.stroke();
        ctx.drawImage(img, 0, 0, img.width, 70 * ky, -cw / 2, ct, cw, 70 * u);
      }
      ctx.restore();
      if (t >= TOWER.land) band(0, 70, 0, 1);
      dust(top + 70 * u, t - TOWER.land);
      // the beacon on the spire, blinking red once it's finished
      if (t >= TOWER.lit && (t >> 4) % 3 !== 2) {
        const bx = lay.lx, by = top + 5 * u;
        g.circle(bx, by, 10 * u, g.rad(bx, by, 1, 10 * u, ["rgba(255,90,90,0.95)", "rgba(255,40,40,0.35)", "rgba(255,40,40,0)"]));
      }
      // paper streamers falling from the top
      if (t > TOWER.lit) {
        const cols = ["#ffd23f", "#ff6ad8", "#7dff9a", "#36d1dc", "#ffffff", "#ff8a3a"];
        for (let i = 0; i < 26; i++) {
          const born = TOWER.lit + i * 3;
          if (t < born) continue;
          const ph = ((t - born) * (0.8 + (i % 5) * 0.1)) % 220;
          const px = left - 0.15 * cw + (((i * 53) % 100) / 100) * cw * 1.3 + Math.sin(ph * 0.05 + i) * 8 * u;
          const py = top + 10 * u + ph * 1.2;
          if (py > gy) continue;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ph * 0.08 + i);
          ctx.scale(Math.cos(ph * 0.15 + i), 1);
          ctx.fillStyle = cols[i % cols.length];
          ctx.globalAlpha = Math.min(1, (gy - py) / 30);
          ctx.fillRect(-2.2 * s, -1.4 * s, 4.4 * s, 2.8 * s);
          ctx.restore();
        }
      }
      // the builder in front of it: pointing at it while it goes up, then
      // jumping for joy (stretched in the air, squashed on landing), the
      // hard hat swung round
      const wh = 74 * s, ww = wh * (32 / 48);
      if (t < TOWER.land) {
        const wk = art("obrero-senala", Math.round(ww), Math.round(wh));
        if (wk) g.stand(wk, lay.lx + cw * 0.28, gy + 2 * s);
      } else {
        const cyc = ((t - TOWER.land) % 44) / 44;
        let lift = 0, sx = 1, sy = 1;
        if (cyc < 0.7) {
          const k = cyc / 0.7;
          lift = Math.sin(k * Math.PI) * 22 * s;
          sy = 1 + 0.07 * (1 - Math.sin(k * Math.PI));
          sx = 1 - 0.05 * (1 - Math.sin(k * Math.PI));
        } else {
          const q = Math.sin(((cyc - 0.7) / 0.3) * Math.PI);
          sx = 1 + 0.12 * q;
          sy = 1 - 0.12 * q;
        }
        const fr = ((t - TOWER.land) >> 3) % 4;
        const wk = art("obrero-festeja" + [1, 3, 2, 4][fr], Math.round(ww), Math.round(wh));
        if (wk) {
          const x = lay.lx + cw * 0.28, h = wk.lh;
          g.shadow(x, gy, wk.lw * 0.3 * (1 - lift / (60 * s)), wk.lw * 0.07, 0.4);
          g.sprite(wk, x, gy + 2 * s - lift - (h * sy) / 2, { sx, sy });
        }
      }
    }

    // test hook: lets automated tests set up situations
    // The end of the run (the engine's ending screen): the city, a builder
    // on the left and, on the right, what became of the building
    // ---------------------------------------------------------- the victory
    // The game won, full screen (phase 1 of the engine's victory): the
    // opening of the city at night. The towers of the skyline light up one
    // by one from left to right, their windows in batches; the crane lowers
    // a flag onto the tallest roof; in front, the foreman cuts the red
    // ribbon with the giant scissors, the halves fall away fluttering and the
    // crew throw their hard hats up and catch them, under fireworks and
    // searchlights. Everything is a function of t (frames).
    const OPEN = { lights: 18, every: 13, raise: 70, snip: 98, cheer: 120, crane: [96, 176], works: 30 };
    // the towers, as drawn in tools/art/building.js (w, h at 1x; the 6th has
    // the terrace the flag goes on)
    const SKY_T = [[70, 150], [56, 200], [90, 130], [64, 230], [84, 170], [60, 250], [80, 140], [66, 190]];
    const smooth = (k) => (k = U.clamp(k, 0, 1), k * k * (3 - 2 * k));
    // the night sky (cached per width), the stars twinkling, the moon
    function nightSky(t, W, H, hz) {
      const sky = g.cached(`bld-noche-${Math.round(W)}`, W, H, (c) => {
        c.fillStyle = g.lin(0, 0, 0, hz, ["#060a1e", "#121a40", "#2a2a5a", "#4a3a6a"], c);
        c.fillRect(0, 0, W, H);
      });
      ctx.drawImage(sky, 0, 0, W, H);
      for (let i = 0; i < 60; i++) {
        const x = (i * 157.3) % W, y = (i * 61.7) % (hz * 0.7);
        const a = 0.35 + 0.35 * Math.sin(t * 0.05 + i * 1.7);
        g.circle(x, y, i % 7 ? 0.8 : 1.4, `rgba(220,230,255,${a})`);
      }
      const mx = W * 0.14, my = 46;
      g.circle(mx, my, 60, g.rad(mx, my, 10, 60, ["rgba(200,215,255,0.35)", "rgba(200,215,255,0)"]));
      g.circle(mx, my, 16, g.rad(mx - 5, my - 5, 2, 16, ["#ffffff", "#e8ecff", "#aab4d8"]));
    }
    // two searchlights behind the towers, sweeping the sky (a: 0..1)
    function searchlights(t, W, hz, a) {
      if (a <= 0) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const [x0, ph] of [[0.24, 0], [0.86, 2.2]]) {
        const x = W * x0, ang = -Math.PI / 2 + Math.sin(t * 0.012 + ph) * 0.45, L = hz + 40;
        const ex = x + Math.cos(ang) * L, ey = hz + Math.sin(ang) * L, px = -Math.sin(ang) * 26, py = Math.cos(ang) * 26;
        ctx.fillStyle = g.lin(x, hz, ex, ey, [`rgba(200,220,255,${0.22 * a})`, "rgba(200,220,255,0)"]);
        ctx.beginPath();
        ctx.moveTo(x - 3, hz);
        ctx.lineTo(ex + px, ey + py);
        ctx.lineTo(ex - px, ey - py);
        ctx.lineTo(x + 3, hz);
        ctx.fill();
      }
      ctx.restore();
    }
    // the skyline: where each tower stands at this width (k: their scale)
    function skyline(W, hz) {
      const sum = SKY_T.reduce((n, [w]) => n + w - 6, 6);
      const k = Math.max(1, (W + 20) / sum);
      // the tallest one's top kept low enough for its flag to show
      const kv = Math.min(k, (hz - 100) / 250);
      let x = -10;
      return SKY_T.map(([w, h], i) => {
        const r = { i, x, w: w * k, h: h * kv, top: hz + 4 - h * kv };
        x += (w - 6) * k;
        return r;
      });
    }
    // the towers, each one's lights coming on (lit(i, b): 0..1 for batch b
    // of tower i) and the flash of the fireworks in their windows
    function towers(list, lit, flash) {
      for (const r of list) {
        const img = art("torre" + (r.i + 1), Math.round(r.w), Math.round(r.h));
        if (img) ctx.drawImage(img, r.x, r.top, r.w, r.h);
        for (let b = 0; b < 3; b++) {
          const a = lit(r.i, b);
          if (a <= 0) continue;
          const l = art(`torre${r.i + 1}-luz${b + 1}`, Math.round(r.w), Math.round(r.h));
          if (!l) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(l, r.x, r.top, r.w, r.h);
          if (flash > 0) {
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = a * flash;
            ctx.drawImage(l, r.x, r.top, r.w, r.h);
            ctx.globalCompositeOperation = "source-over";
          }
          ctx.globalAlpha = 1;
        }
      }
    }
    // the tallest tower's terrace, where the flag goes
    const terrace = (list) => ({ x: list[5].x + list[5].w / 2, y: list[5].top + (20 / 500) * list[5].h });
    // the tower crane beside the tallest tower, its trolley over the
    // terrace; the flag on the hook coming down onto it (e 0..1), then the
    // hook going back up
    function craneFlag(t, list, e, back) {
      const T = terrace(list);
      // its jib just high enough over the terrace for the flag on the hook
      const c = Math.max(0.5, (list[5].h + 40) / 297), top = T.y - 40 * c * 0.8 - 34 * c - 38 * c;
      const crane = art("grua", Math.round(120 * c), Math.round(300 * c));
      if (crane) g.sprite(crane, T.x - 40 * c + 60 * c, top + 150 * c);
      return { c, T, jib: top + 38 * c, e, back };
    }
    function craneHook(t, cf) {
      const { c, T, jib, e, back } = cf;
      const fl = art("bandera-obra" + (((t >> 3) % 3) + 1), Math.round(40 * c * 0.8), Math.round(50 * c * 0.8));
      const fh = 50 * c * 0.8;
      // the trolley runs out along the jib to over the terrace, the cable is
      // paid out until the flag's foot is on the roof, then wound back up
      const L0 = 2 * c, L1 = T.y - jib - fh - 22 * c;
      const run = back > 0 ? 0 : 30 * c * (1 - smooth(e / 0.6));
      const L = back > 0 ? L1 + (L0 - L1) * smooth(back) : L0 + (L1 - L0) * smooth((e - 0.6) / 0.4);
      const swing = back > 0 ? 0 : Math.sin(t * 0.1) * 0.08 * (1 - smooth(e));
      ctx.save();
      ctx.translate(T.x + run, jib);
      ctx.rotate(swing);
      ctx.strokeStyle = "#22252c";
      ctx.lineWidth = Math.max(1, 0.9 * c);
      ctx.beginPath();
      ctx.moveTo(-1.2 * c, 0);
      ctx.lineTo(-1.2 * c, L + 2 * c);
      ctx.moveTo(1.2 * c, 0);
      ctx.lineTo(1.2 * c, L + 2 * c);
      ctx.stroke();
      const hook = art("gancho-grua", Math.round(17 * c), Math.round(24 * c));
      if (hook) g.sprite(hook, 0, L + 12 * c);
      if (fl && back <= 0) ctx.drawImage(fl, -8 / 80 * fl.lw, L + 22 * c, fl.lw, fl.lh);
      ctx.restore();
      if (fl && back > 0) ctx.drawImage(fl, T.x - (8 / 80) * fl.lw, T.y - fl.lh, fl.lw, fl.lh);
    }
    // fireworks over the city: a burst every 34 frames from t0, each at its
    // own place and colour; returns how bright the sky is (for the windows)
    const FIREWORK_COLS = ["255,90,120", "255,214,90", "127,232,255", "170,255,120", "220,140,255"];
    function fireworks(t, W, t0) {
      if (t < t0) return 0;
      let flash = 0;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      const n = Math.floor((t - t0) / 34);
      for (let i = Math.max(0, n - 2); i <= n; i++) {
        const b = t - t0 - i * 34;
        if (b < 0 || b > 70) continue;
        const x = W * (0.12 + ((i * 0.37) % 0.76)), y = 40 + ((i * 23) % 50), col = FIREWORK_COLS[i % FIREWORK_COLS.length];
        if (b < 14) {
          // the rocket going up
          const yy = y + (14 - b) * 14;
          g.circle(x, yy, 2.4, `rgba(255,240,200,0.9)`);
          ctx.strokeStyle = "rgba(255,200,120,0.5)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, yy);
          ctx.lineTo(x, yy + 24);
          ctx.stroke();
          continue;
        }
        const u = (b - 14) / 56, e = 1 - Math.pow(1 - u, 3), a = 1 - u;
        if (u < 0.15) flash = Math.max(flash, 1 - u / 0.15);
        if (u < 0.2) g.circle(x, y, 50, g.rad(x, y, 0, 50, [`rgba(${col},${0.5 * (1 - u / 0.2)})`, `rgba(${col},0)`]));
        for (let j = 0; j < 26; j++) {
          const an = (j / 26) * Math.PI * 2 + i, r = 56 * e * (0.8 + ((j * 5) % 4) * 0.07);
          const px = x + Math.cos(an) * r, py = y + Math.sin(an) * r + u * u * 22;
          ctx.strokeStyle = `rgba(${col},${a})`;
          ctx.lineWidth = 2 * a + 0.5;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(an) * 8 * (1 - u), py - Math.sin(an) * 8 * (1 - u));
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      }
      ctx.restore();
      return flash * 0.6;
    }
    // the plaza in front
    function plaza(W, hz, H) {
      const p = art("vereda", 640, 70);
      if (p) for (let x = 0; x < W; x += 639) ctx.drawImage(p, x, hz - 4, 640, H - hz + 4);
    }
    // a worker of the crew throwing the hard hat up and catching it: every
    // 84 frames from t0 (before: watching, or cheering after the snip)
    function crewMember(t, x, gy, q, pal, mus, face, t0, ph) {
      const pre = mus ? "obrero-bigote-" : "obrero-";
      const u = t - t0 - ph;
      let pose, hat = null;
      if (t < OPEN.snip) pose = "obrero-quieto";
      else if (u < 0) pose = pre + (((t >> 3) % 2) ? "festeja1" : "festeja2");
      else {
        const c = u % 84;
        if (c < 12) pose = pre + "festeja4";
        else if (c < 64) {
          pose = pre + "ataja";
          const k = (c - 12) / 52;
          hat = { y: gy - 21 * q - Math.sin(k * Math.PI) * 27 * q, rot: k * Math.PI * 4 };
        } else pose = pre + (((t >> 3) % 2) ? "festeja1" : "festeja2");
      }
      const img = art(pose, Math.round(16 * q), Math.round(24 * q), pal);
      const hop = pose.includes("festeja1") ? 4 : 0;
      if (img) g.stand(img, x, gy - hop, { flip: face < 0 });
      if (hat) {
        const h = art("casco", Math.round(16 * q * 0.5), Math.round(12 * q * 0.5), pal);
        if (h) g.sprite(h, x + face * 4, hat.y, { rot: hat.rot });
      }
    }
    // the ribbon between its posts, the foreman with the scissors, and once
    // it's cut the two halves hanging from the posts and the bow on the floor
    function ribbon(t, cx, gy, half, q, cut) {
      const ph = q * 12.7, ring = gy - ph * (1 - 15.4 / 80);
      const post = art("poste", Math.round(ph * 0.3), Math.round(ph));
      const lx = cx - half, rx = cx + half;
      if (cut < 0) {
        const r = art("cinta", Math.round(half * 2 + 6), Math.round((half * 2 + 6) * 40 / 300));
        if (r) ctx.drawImage(r, lx - 3, ring - r.lh * 0.25, r.lw, r.lh);
      } else {
        // the halves swing down from the posts and flutter
        const sw = Math.exp(-cut / 40) * Math.cos(cut * 0.12);
        for (const sd of [-1, 1]) {
          const ch = (gy - ring) * 1.1, c = art("cinta-cae" + ((((t >> 3) + (sd > 0 ? 1 : 0)) % 3) + 1), Math.round((ch * 80) / 110), Math.round(ch));
          if (!c) continue;
          ctx.save();
          ctx.translate(sd < 0 ? lx : rx, ring);
          ctx.rotate(sd * (Math.PI / 2) * Math.max(0, sw) + sd * 0.25 * Math.min(0, sw));
          if (sd > 0) ctx.scale(-1, 1);
          ctx.drawImage(c, -(4 / 80) * c.lw, -(6 / 110) * c.lh, c.lw, c.lh);
          ctx.restore();
        }
        // the bow, falling with a bounce and lying on the floor
        const m = art("monio", Math.round(q * 9), Math.round(q * 7.2));
        if (m) {
          const k = Math.min(1, cut / 22), floor = gy - m.lh * 0.3;
          let y = ring + (floor - ring) * k * k;
          if (cut > 22 && cut < 34) y = floor - Math.sin(((cut - 22) / 12) * Math.PI) * 10;
          g.sprite(m, cx + Math.min(cut, 30) * 0.6, y, { rot: Math.min(cut, 34) * 0.05 });
        }
      }
      if (post) for (const x of [lx, rx]) ctx.drawImage(post, x - post.lw / 2, gy - post.lh, post.lw, post.lh);
      return ring;
    }
    function foreman(t, x, gy, q) {
      let pose;
      if (t < OPEN.raise) pose = "corta1";
      else if (t < OPEN.snip - 6) pose = "corta2";
      else if (t < OPEN.cheer) pose = "corta3";
      else pose = ((t >> 3) % 2) ? "corta4" : "corta5";
      const img = art("obrero-" + pose, Math.round(32 * q), Math.round(24 * q), "jefe");
      const hop = pose === "corta4" ? 5 : 0;
      // the sprite is twice as wide as a worker: the man stands in its left quarter
      if (img) g.stand(img, x + 8 * q, gy - hop);
    }
    // the sparkle of the snip
    function snip(cx, y, b) {
      if (b < 0 || b > 16) return;
      const a = 1 - b / 16;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      g.circle(cx, y, 30, g.rad(cx, y, 0, 30, [`rgba(255,250,220,${a})`, "rgba(255,210,120,0)"]));
      ctx.strokeStyle = `rgba(255,240,180,${a})`;
      ctx.lineWidth = 2;
      for (let j = 0; j < 8; j++) {
        const an = (j / 8) * Math.PI * 2, r0 = 6 + b * 2, r1 = 14 + b * 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(an) * r0, y + Math.sin(an) * r0);
        ctx.lineTo(cx + Math.cos(an) * r1, y + Math.sin(an) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }
    function victory(t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, hz = gy - 50;
      nightSky(t, W, H, hz);
      const list = skyline(W, hz);
      const flash = fireworks(t, W, OPEN.snip + 4);
      searchlights(t, W, hz, U.clamp((t - OPEN.lights - 8 * OPEN.every) / 30, 0, 1));
      const cf = craneFlag(t, list, (t - OPEN.crane[0]) / (OPEN.crane[1] - OPEN.crane[0]), (t - OPEN.crane[1] - 8) / 40);
      // tower i comes on at lights + i*every, its batches 4 frames apart
      towers(list, (i, b) => U.clamp((t - OPEN.lights - i * OPEN.every - b * 4) / 3, 0, 1), flash);
      craneHook(t, cf);
      plaza(W, hz, H);
      // the ribbon in the middle, the foreman cutting it, the crew around
      const q = U.clamp(W / 640, 0.85, 1.2) * 4.4, cx = W * 0.5, half = Math.min(W * 0.26, 130);
      const cut = t - OPEN.snip;
      const ring = ribbon(t, cx, gy, half, q, cut);
      // the foreman stands left of the middle, his blades over the ribbon
      foreman(t, cx - 15 * q, gy, q);
      snip(cx, ring, cut);
      crewMember(t, Math.max(36, cx - half - 40), gy, q, "o2", false, 1, OPEN.cheer, 0);
      crewMember(t, Math.min(W - 70, cx + half + 30), gy, q, "o1", true, -1, OPEN.cheer, 20);
      crewMember(t, Math.min(W - 26, cx + half + 30 + 15 * q), gy, q * 0.94, "o3", false, -1, OPEN.cheer, 46);
    }
    // the small scene of phase 2 (ending("win")): the same night, the city
    // all lit up with the flag on the tallest roof, the foreman cheering
    // with the scissors on the left and a worker throwing his hat on the right
    function winSide(t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, hz = gy - 50;
      nightSky(t, W, H, hz);
      const list = skyline(W, hz);
      const flash = fireworks(t + 300, W, 0);
      searchlights(t, W, hz, 1);
      const cf = craneFlag(t, list, 1, 1);
      towers(list, () => 1, flash);
      craneHook(t, cf);
      plaza(W, hz, H);
      const q = U.clamp(lay.side / 110, 0.6, 1.4) * 3.6;
      const img = art("obrero-" + (((t >> 3) % 2) ? "corta4" : "corta5"), Math.round(32 * q), Math.round(24 * q), "jefe");
      if (img) g.stand(img, lay.lx + 8 * q, gy - (((t >> 3) % 2) ? 4 : 0));
      crewMember(t + 500, lay.rx, gy, q, "o1", true, -1, 0, 0);
    }

    function ending(kind, t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, f = (t >> 4) % 2;
      const time = Math.floor(((st.level - 1) % 20) / 5);
      // won: the night of the opening, the same city and the same crew
      if (kind === "win") return winSide(t, lay);
      if (!g.backdrop("building/ciudad-" + TIMES[time], t, { w: 640, h: 360, dim: kind === "sad" ? 0.35 : 0.12 })) g.rect(0, 0, W, H, g.lin(0, 0, 0, H, ["#2a3a6a", "#e8a070"]));
      const s = U.clamp(lay.side / 110, 0.6, 1.5);
      const A = (n, w, h) => art(n, Math.round(w * s), Math.round(h * s));
      const B = 30 * s;
      if (kind === "sad") {
        // the stack comes down block by block; the builder can only watch
        g.stand(A("obrero-asustado", 56, 84), lay.lx, gy);
        const mats = ["b1", "v", "m", "b1"];
        for (let i = 0; i < 4; i++) {
          const u = ((t * 0.008 + i / 4) % 1);
          const b = A(`bloque-${mats[i]}-0`, 30, 30);
          if (b) g.sprite(b, lay.rx + (i - 1.5) * 20 * s + Math.sin(i * 3) * 10 * s, -20 + u * (gy + 20), { rot: u * (i % 2 ? 4 : -4) });
        }
        for (let i = 0; i < 3; i++) g.stand(A(`bloque-${mats[i]}-0`, 30, 30), lay.rx + (i - 1) * B, gy, { rot: (i - 1) * 0.3 });
        g.stand(A("cono", 18, 22), lay.lx + 40 * s, gy);
      } else {
        // the tallest tower yet, and the builder's masterpiece: a skyscraper
        // that goes up floor by floor while a tower crane lowers its crown,
        // then lights up; the builder in front of it, cheering
        const mats = ["b1", "m", "v", "b1", "m", "v", "b1"];
        for (let i = 0; i < mats.length; i++) {
          // the pile on the right trembles, its top block rocking
          const top = i === mats.length - 1, k = i / mats.length;
          g.stand(A(`bloque-${mats[i]}-0`, 30, 30), lay.rx + (i % 2 ? 6 : -6) * s + Math.sin(t * 0.7 + i * 1.3) * 0.7 * s * k, gy - i * B, top ? { rot: Math.sin(t * 0.06) * 0.14 } : undefined);
        }
        recordTower(t, lay, s);
      }
    }

    return { update, draw, ending, victory, intro: () => !!st.intro, _peek: () => ({ st, get grid() { return grid; }, get piece() { return piece; }, queue, startSettle }) };
  }

  Retro.register({
    id: "building",
    art: "building",
    title: "BUILDING",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#ffd88a", sad: ["SE VINO ABAJO", "La obra quedó sin terminar"], record: ["¡OBRA DE RÉCORD!", "Se vino abajo, pero fue tu torre más alta"], win: "Terminaste todos los edificios de la ciudad" },
    hardcore: Retro.hardcoreDef("building"),
    desc: "Construí el edificio encastrando materiales",
    color: "#ffc21f",
    // the loading screen: the worker walking along the bar
    runner: { frames: ["building-obrero-camina1", "building-obrero-camina2", "building-obrero-camina3", "building-obrero-camina4"], w: 42, h: 63, fps: 8, dy: 1 },
    music,
    levels: LEVELS.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js),
    // the code-drawn one below while it isn't loaded
    iconArt: "building-icono",
    icon(c, w, h) {
      const ill = g.asset("building-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        c.drawImage(ill, (w - 160 * k) / 2, (h - 64 * k) / 2, 160 * k, 64 * k);
        return;
      }
      c.fillStyle = g.lin(0, 0, 0, h, SKIES[1].sky, c);
      c.fillRect(0, 0, w, h);
      c.fillStyle = SKIES[1].city[0];
      for (let x = 0; x < w; x += 34) c.fillRect(x, h * 0.45 + ((x * 7) % 20), 28, h);
      const s = Math.round(h / 5);
      const put = (m, x, y) => c.drawImage(blockArt(m, 0, s, false, 1) || blockSprite(m, s), x * s, h - (y + 1) * s, s, s);
      const ox = Math.floor((w / s - 8) / 2);
      [["b", "b", "m", null, "a", "a", "v", "p"], ["p", "b", "b", null, "m", "m", "b", "b"]].forEach((row, y) => row.forEach((m, x) => m && put(m, ox + x, y)));
      // the crane lowering the missing piece
      c.fillStyle = "#ffc21f";
      c.fillRect(0, 4, w, 5);
      c.strokeStyle = "#2a2a30";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo((ox + 3.5) * s, 9);
      c.lineTo((ox + 3.5) * s, h - 4.4 * s);
      c.stroke();
      for (let y = 0; y < 2; y++) put("a", ox + 3, y + 2.4);
    },
  });
})();
