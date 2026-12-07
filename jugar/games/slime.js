// SLIME — a slime escaping the lab: eat every droplet while the cleaning robots hunt you.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;
  const COLS = 19, ROWS = 15, T = 22;
  const FW = COLS * T, FH = ROWS * T;
  const FY = (H - FH) / 2;

  // "Best Game Console" (0:05.17 to 1:17.03, whole bars so the loop keeps time) by Krzysztof Szymanski (DJARTMUSIC), from Pixabay
  // (Pixabay Content License): a recorded track, looped by the engine. It
  // may only ship inside the game.
  const music = { file: "music/slime.mp3" };

  // five sectors of the lab, four mazes each
  const THEMES = [
    { name: "LABORATORIO", edge: "#5ae08a", fill: ["#56666a", "#3a4a48"], floor: ["#16201e", "#1c2a26"], dot: "#7dff9a" },
    { name: "QUÍMICA", edge: "#c07aff", fill: ["#5a4a6e", "#3e3050"], floor: ["#1a1424", "#22182e"], dot: "#e0a8ff" },
    { name: "CRIOGENIA", edge: "#7ad8ff", fill: ["#4a6a7e", "#304a5a"], floor: ["#101c26", "#16263a"], dot: "#bff0ff" },
    { name: "REACTOR", edge: "#ff9a3d", fill: ["#6a4a34", "#4a3424"], floor: ["#1e140c", "#281a10"], dot: "#ffd08a" },
    { name: "ZONA TÓXICA", edge: "#ffe23a", fill: ["#56563a", "#3a3a2a"], floor: ["#16160c", "#202010"], dot: "#d8ff4a", hazard: true },
  ];
  const MAPS = Retro.LEVELS.slime;

  // the four cleaning robots: where each one retreats when scattering
  const ROBOTS = [
    { name: "Aspiradora", color: "#ff4d5e", dark: "#a81f30", corner: [COLS - 2, -2] },
    { name: "Dron", color: "#ff9ad5", dark: "#c0558a", corner: [1, -2] },
    { name: "Trapeador", color: "#4fe6ff", dark: "#1a90b0", corner: [COLS - 1, ROWS + 1] },
    { name: "Vigilante", color: "#ffb347", dark: "#c06a10", corner: [0, ROWS + 1] },
  ];
  const SAMPLES = [
    { kind: "frasco", pts: 100 }, { kind: "adn", pts: 300 }, { kind: "cristal", pts: 500 },
    { kind: "cerebro", pts: 700 }, { kind: "hongo", pts: 1000 }, { kind: "meteorito", pts: 2000 }, { kind: "estrella", pts: 5000 },
  ];
  // test tubes: o acid (eat the robots), i ice, x ghost
  const TUBES = {
    2: { key: "o", name: "Ácido", color: "#9aff4a", desc: "comete a los robots" },
    3: { key: "i", name: "Hielo", color: "#7ad8ff", desc: "los congela" },
    5: { key: "x", name: "Fantasma", color: "#c8a0ff", desc: "no te ven" },
  };
  const DOT_OF = { ".": 1, o: 2, i: 3, x: 5 };
  const SPLIT = 30; // droplets eaten to be able to split again
  const SMALL = 0.6; // the slime's size at the start of a maze; full size once it is eaten
  const THAW = 90; // last frames of the ice: it cracks and the robots shake inside
  const STUCK = 300, UNSTICK = 90; // frames a robot stays caught in the decoy's goo; the last ones it struggles free

  const DIRS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
  const ORDER = ["up", "left", "down", "right"]; // tie-break order when robots pick a turn
  const OPP = { up: "down", down: "up", left: "right", right: "left" };
  const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  const wrap = (c) => (c + COLS) % COLS;
  // grid cells
  const OPEN = 0, WALL = 1, HDOOR = 2, HOUSE = 3, LASER = 5;

  // ---------------------------------------------------------------- sprites
  // The illustrations (web/assets/slime, tools/art/slime.js), with a palette
  // per sector for the benches, the floor and the droplets, and the slime's
  // acid and ghost colours; every sprite falls back to the code-drawn one
  // below while they aren't loaded.
  const art = (name, w, h, pal) => g.asset("slime/" + name, w, h, pal);
  const BOT_ART = ["aspiradora", "dron", "trapeador", "vigilante"];
  const DIR_ART = { right: "der", left: "izq", up: "arr", down: "aba" };
  const TUBE_ART = { 2: "acido", 3: "hielo", 5: "fantasma" };
  const EQUIP = ["microscopio", "frascos", "pantalla", "centrifuga", "matafuego", "planta"];
  {
    const pals = (k) => Object.fromEntries(THEMES.map((th, i) => ["s" + i, k(th)]));
    const bench = pals((th) => ({ c1: th.fill[0], c2: th.fill[1], c3: th.edge }));
    const floor = pals((th) => ({ c1: th.floor[0], c2: th.floor[1] }));
    const jelly = { acido: { c1: "#fffff0", c2: "#e8ff4a", c3: "#7ac81a" }, fantasma: { c1: "rgba(230,255,230,0.25)", c2: "rgba(106,232,138,0.18)", c3: "#9affb0" } };
    const P = { gotita: pals((th) => ({ c1: th.dot })), piso1: floor, piso2: floor, piso3: floor };
    for (let m = 0; m < 16; m++) P["mesada-" + m] = bench;
    for (const d of ["lado", "abajo", "arriba"]) for (let f = 1; f <= 4; f++) P[`slime-${d}${f}`] = jelly;
    for (const n of ["slime-quieto1", "slime-quieto2", "senuelo1", "senuelo2"]) P[n] = jelly;
    Retro.assets.palettes.slime = P;
  }
  function robotArt(i, mode, frame, dir, alert) {
    if (mode === "eyes") return art("nucleo" + (frame + 1), 16, 14);
    const id = BOT_ART[i];
    if (mode === "fright") return art(`${id}-susto${frame + 1}`, 26, 26);
    if (mode === "flash") return art(id + "-blanco", 26, 26);
    if (alert && i === 3) return art(`${id}-alerta-${DIR_ART[dir] || "aba"}`, 26, 26);
    return art(`${id}-${DIR_ART[dir] || "aba"}${frame + 1}`, 26, 26);
  }
  // the illustrated slime; false when the art isn't there
  function drawSlimeArt(c, x, y, dir, mouth, t, opt) {
    opt = opt || {};
    const pal = opt.acid ? "acido" : opt.ghost ? "fantasma" : undefined;
    let name;
    if (opt.melt !== undefined) name = "slime-derrite" + Math.min(5, 1 + Math.floor(opt.melt * 5));
    else if (!opt.moving && !opt.chew) name = "slime-quieto" + (((t >> 5) % 2) + 1);
    else {
      // the walk: gathers up, squashes, stretches, in step with its moves
      const f = (Math.floor(((opt.phase || 0) / Math.PI) * 4) % 4) + 1;
      name = (dir === "up" ? "slime-arriba" : dir === "down" ? "slime-abajo" : "slime-lado") + f;
    }
    const img = art(name, 26, 26, name.includes("derrite") ? undefined : pal);
    if (!img) return false;
    const k = opt.size || 1; // it starts small and grows with every droplet
    c.save();
    if (opt.alpha !== undefined) c.globalAlpha *= opt.alpha;
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.beginPath();
    c.ellipse(x, y + 9 * k, 9 * k, 2.6 * k, 0, 0, Math.PI * 2);
    c.fill();
    c.translate(x, y);
    c.scale(k, k);
    if (dir === "left" && name.includes("lado")) c.scale(-1, 1);
    c.drawImage(img, -13, -13, 26, 26);
    c.restore();
    return true;
  }
  function robotSprite(i, mode, frame) {
    return g.cached(`glo-rb-${i}-${mode}-${frame}`, 26, 26, (c) => {
      const cx = 13, cy = 13;
      const R = ROBOTS[i];
      if (mode === "eyes") {
        // just the robot's core chip, rolling back to its charger
        g.rrect(cx - 6, cy - 5, 12, 10, 3, "#2a3040", "#7fe0ff", 1.2, c);
        g.circle(cx - 2.5, cy, 1.4, "#7fe0ff", null, 0, c);
        g.circle(cx + 2.5, cy, 1.4, "#7fe0ff", null, 0, c);
        return;
      }
      const scared = mode === "fright" || mode === "flash";
      const body = mode === "flash" ? ["#ffffff", "#e8ecf8", "#b8c0d8"] : mode === "fright" ? ["#c8d0e0", "#7a86a0", "#4a5470"] : ["#ffffff", R.color, R.dark];
      const grad = g.rad(cx - 4, cy - 5, 1, 15, body, c);
      c.strokeStyle = "rgba(10,10,20,0.6)";
      c.lineWidth = 1.1;
      if (i === 0) {
        // robot vacuum: a disc with a bumper and spinning brushes
        for (const s of [-1, 1]) {
          c.save();
          c.translate(cx + s * 7, cy + 7);
          c.rotate(frame * 0.8 * s);
          for (let k = 0; k < 3; k++) {
            c.rotate((Math.PI * 2) / 3);
            c.fillStyle = "#d8d0b0";
            c.fillRect(-0.6, 0, 1.2, 4.5);
          }
          c.restore();
        }
        c.beginPath();
        c.arc(cx, cy, 10.5, 0, Math.PI * 2);
        c.fillStyle = grad;
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(cx, cy, 10.5, Math.PI * 1.1, Math.PI * 1.9);
        c.lineWidth = 2.5;
        c.strokeStyle = "rgba(30,30,40,0.6)";
        c.stroke();
        g.circle(cx, cy + 2, 4, "rgba(0,0,0,0.25)", null, 0, c);
      } else if (i === 1) {
        // drone: four rotors around a round body
        for (const [dx, dy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
          g.circle(cx + dx, cy + dy, 4.5, "rgba(200,220,255,0.25)", null, 0, c);
          c.save();
          c.translate(cx + dx, cy + dy);
          c.rotate(frame ? 0.8 : 0);
          c.fillStyle = "#e8ecf8";
          c.fillRect(-4.5, -0.7, 9, 1.4);
          c.restore();
        }
        c.strokeStyle = "rgba(10,10,20,0.6)";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(cx - 8, cy - 8);
        c.lineTo(cx + 8, cy + 8);
        c.moveTo(cx + 8, cy - 8);
        c.lineTo(cx - 8, cy + 8);
        c.stroke();
        c.beginPath();
        c.arc(cx, cy, 7, 0, Math.PI * 2);
        c.fillStyle = grad;
        c.fill();
        c.lineWidth = 1.1;
        c.stroke();
      } else if (i === 2) {
        // mop robot: square body on a mop head
        c.fillStyle = "#e8e0c8";
        for (let k = 0; k < 7; k++) c.fillRect(cx - 9 + k * 3, cy + 6 + ((k + frame) % 2), 2, 5);
        c.beginPath();
        g.rrPath(c, cx - 9, cy - 9, 18, 16, 4);
        c.fillStyle = grad;
        c.fill();
        c.stroke();
        g.rrect(cx - 6, cy - 12, 12, 4, 2, "#5a6278", null, 0, c);
      } else {
        // security robot: a dome with a flashlight
        c.beginPath();
        c.moveTo(cx - 10, cy + 9);
        c.lineTo(cx - 10, cy - 1);
        c.arc(cx, cy - 1, 10, Math.PI, 0);
        c.lineTo(cx + 10, cy + 9);
        c.closePath();
        c.fillStyle = grad;
        c.fill();
        c.stroke();
        for (const s of [-1, 1]) g.circle(cx + s * 6, cy + 10, 2.4, "#2a3040", null, 0, c);
        g.circle(cx, cy - 11, 2, frame ? "#ff4a4a" : "#ff9a4a", null, 0, c);
      }
      // the face screen
      const sw = i === 1 ? 8 : 12;
      g.rrect(cx - sw / 2, cy - 5, sw, 7, 2, "#141a28", null, 0, c);
      if (scared) {
        // error face
        const fc = mode === "fright" ? "#ff7a90" : "#ff3050";
        c.strokeStyle = fc;
        c.lineWidth = 1.1;
        c.beginPath();
        for (const s of [-1, 1]) {
          const ex = cx + s * (sw / 4);
          c.moveTo(ex - 1.4, cy - 3);
          c.lineTo(ex + 1.4, cy - 0.2);
          c.moveTo(ex + 1.4, cy - 3);
          c.lineTo(ex - 1.4, cy - 0.2);
        }
        c.stroke();
      } else {
        for (const s of [-1, 1]) g.rrect(cx + s * (sw / 4) - 1.3, cy - 3.5, 2.6, 3.4, 1, "#7fe0ff", null, 0, c);
      }
      g.ellipse(cx - 5, cy - 8, 2.5, 1.4, "rgba(255,255,255,0.45)", c);
    });
  }
  function tubeSprite(kind) {
    const ill = art("tubo-" + TUBE_ART[kind], 16, 22);
    if (ill) return ill;
    const col = TUBES[kind].color;
    return g.cached("glo-tube-" + kind, 16, 22, (c) => {
      c.save();
      c.translate(8, 11);
      c.rotate(0.35);
      g.rrect(-4, -9, 8, 18, 4, "rgba(230,245,255,0.35)", "rgba(255,255,255,0.9)", 1.2, c);
      g.rrect(-3, -1, 6, 9, 3, col, null, 0, c);
      g.circle(-1, 2, 1, "rgba(255,255,255,0.8)", null, 0, c);
      g.circle(1, 5, 0.7, "rgba(255,255,255,0.8)", null, 0, c);
      g.rrect(-5, -10.5, 10, 3, 1.4, "#c8d0e0", null, 0, c);
      c.restore();
    });
  }
  function dropSprite(color, sector) {
    const ill = sector !== undefined && art("gotita", 8, 9, "s" + sector);
    if (ill) return ill;
    return g.cached("glo-drop-" + color, 8, 9, (c) => {
      c.beginPath();
      c.moveTo(4, 0.5);
      c.bezierCurveTo(6.5, 3.5, 7.2, 5, 7.2, 6);
      c.arc(4, 6, 3.2, 0, Math.PI);
      c.bezierCurveTo(0.8, 5, 1.5, 3.5, 4, 0.5);
      c.fillStyle = color;
      c.fill();
      g.circle(3, 5.5, 0.9, "rgba(255,255,255,0.7)", null, 0, c);
    });
  }
  function sampleSprite(kind) {
    const ill = art("muestra-" + kind, 22, 22);
    if (ill) return ill;
    return g.cached("glo-sm-" + kind, 22, 22, (c) => {
      if (kind === "frasco") {
        g.rrect(6, 7, 10, 13, 4, "rgba(220,240,255,0.5)", "#ffffff", 1.2, c);
        g.rrect(7, 12, 8, 7, 3, "#ff5a8a", null, 0, c);
        g.rrect(8, 3, 6, 5, 1, "#c8a070", null, 0, c);
      } else if (kind === "adn") {
        c.lineWidth = 2;
        for (const [col, ph] of [["#4fe6ff", 0], ["#ff5aa8", Math.PI]]) {
          c.strokeStyle = col;
          c.beginPath();
          for (let y = 2; y <= 20; y++) c.lineTo(11 + Math.sin(y * 0.45 + ph) * 5, y);
          c.stroke();
        }
        c.strokeStyle = "rgba(255,255,255,0.7)";
        c.lineWidth = 1;
        for (let y = 4; y < 20; y += 3.5) (c.beginPath(), c.moveTo(11 + Math.sin(y * 0.45) * 5, y), c.lineTo(11 - Math.sin(y * 0.45) * 5, y), c.stroke());
      } else if (kind === "cristal") {
        c.beginPath();
        c.moveTo(11, 1);
        c.lineTo(18, 9);
        c.lineTo(11, 21);
        c.lineTo(4, 9);
        c.closePath();
        c.fillStyle = g.lin(4, 1, 18, 21, ["#e0fbff", "#4fd8ff", "#2a6aff"], c);
        c.fill();
        c.strokeStyle = "rgba(255,255,255,0.8)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(4, 9);
        c.lineTo(18, 9);
        c.moveTo(11, 1);
        c.lineTo(11, 21);
        c.stroke();
      } else if (kind === "cerebro") {
        g.rrect(4, 3, 14, 17, 4, "rgba(200,240,220,0.35)", "#ffffff", 1.2, c);
        g.ellipse(11, 12, 5.5, 4.5, "#ff9ab8", c);
        c.strokeStyle = "#c05a7a";
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(11, 8);
        c.lineTo(11, 16);
        c.moveTo(7, 11);
        c.quadraticCurveTo(9, 9, 10, 12);
        c.moveTo(15, 11);
        c.quadraticCurveTo(13, 14, 12, 12);
        c.stroke();
      } else if (kind === "hongo") {
        g.rrect(9, 11, 4, 9, 2, "#f4ecd8", null, 0, c);
        c.beginPath();
        c.arc(11, 12, 8, Math.PI, 0);
        c.closePath();
        c.fillStyle = g.lin(0, 4, 0, 12, ["#c8ff7a", "#3ad860"], c);
        c.fill();
        for (const [x, y] of [[8, 8], [13, 7], [15, 10]]) g.circle(x, y, 1.3, "#ffffff", null, 0, c);
        g.circle(11, 10, 11, "rgba(160,255,120,0.18)", null, 0, c);
      } else if (kind === "meteorito") {
        g.circle(11, 12, 8, g.rad(9, 10, 1, 9, ["#c8b8a8", "#6a5a50", "#3a2a24"], c), null, 0, c);
        for (const [x, y, r] of [[8, 10, 2], [14, 14, 1.5], [12, 8, 1]]) g.circle(x, y, r, "rgba(0,0,0,0.3)", null, 0, c);
        g.circle(15, 9, 1.5, "#7dff9a", null, 0, c);
      } else {
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const r = k % 2 ? 4 : 9.5;
          c.lineTo(11 + Math.cos(a) * r, 11.5 + Math.sin(a) * r);
        }
        c.closePath();
        c.fillStyle = g.rad(9, 8, 1, 11, ["#ffffff", "#c8ff4a", "#3ab830"], c);
        c.fill();
      }
    });
  }
  // the slime: a wobbling jelly drop, stretched the way it moves
  function drawSlime(c, x, y, r, dir, mouth, t, opt) {
    opt = opt || {};
    if (r > 8 && drawSlimeArt(c, x, y, dir, mouth, t, opt)) return;
    const melt = opt.melt; // 0..1 melting into a puddle
    const a = ANGLE[dir] || 0;
    const wob = opt.moving ? Math.sin(t * 0.35) * 0.12 : Math.sin(t * 0.08) * 0.05;
    const cols = opt.acid ? ["#fffff0", "#e8ff4a", "#7ac81a"] : ["#e8ffe0", "#6ae88a", "#1f9a4a"];
    c.save();
    c.translate(x, y);
    if (opt.alpha !== undefined) c.globalAlpha *= opt.alpha;
    if (melt !== undefined) {
      const k = Math.min(1, melt);
      c.translate(0, r * 0.8 * k);
      c.scale(1 + k * 0.9, 1 - k * 0.75);
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fillStyle = g.rad(-r * 0.3, -r * 0.4, 1, r * 1.3, cols, c);
      c.fill();
      c.restore();
      return;
    }
    c.rotate(a);
    c.scale(1 + wob + 0.08, 1 - wob);
    c.beginPath();
    c.ellipse(0, 0, r, r * 0.92, 0, 0, Math.PI * 2);
    c.fillStyle = g.rad(-r * 0.3, -r * 0.4, 1, r * 1.3, cols, c);
    c.globalAlpha *= 0.94;
    c.fill();
    c.globalAlpha /= 0.94;
    c.strokeStyle = "rgba(10,60,30,0.5)";
    c.lineWidth = 1;
    c.stroke();
    // bubbles inside
    for (let i = 0; i < 3; i++) {
      const bx = -r * 0.45 + ((t * 0.05 + i * 0.37) % 1) * r * 0.5;
      g.circle(bx, -r * 0.2 + i * r * 0.25, 1 + (i % 2), "rgba(255,255,255,0.45)", null, 0, c);
    }
    // mouth at the front
    if (mouth > 0.05) {
      c.beginPath();
      c.ellipse(r * 0.55, r * 0.15, r * 0.22, r * 0.36 * mouth, 0, 0, Math.PI * 2);
      c.fillStyle = "#0a3a1a";
      c.fill();
    }
    c.restore();
    // its one eye, always upright, looking the way it goes
    const [dx, dy] = DIRS[dir] || [0, 0];
    const ex = x + dx * r * 0.2, ey = y - r * 0.3 + dy * r * 0.15;
    g.circle(ex, ey, r * 0.38, "#ffffff", null, 0, c);
    g.circle(ex + dx * r * 0.14, ey + dy * r * 0.14, r * 0.19, "#102010", null, 0, c);
    g.ellipse(x - r * 0.45, y - r * 0.55, r * 0.2, r * 0.12, "rgba(255,255,255,0.8)", c);
  }

  // ---------------------------------------------------------------- game
  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = {
      score: 0, lives: 3, level: api.level || 1, t: 0, loop: 0, mapIdx: 0,
      banner: 0, bannerText: "", sub: "", ready: 0, clearT: 0, dying: 0, freeze: 0,
      fright: 0, chain: 0, mode: "scatter", modeIdx: 0, modeT: 0, actT: 0,
      dotsLeft: 0, dotsTotal: 1, size: SMALL, eaten: 0, extra: false, fruits: [], ice: 0, ghost: 0, mass: 0, alarm: 0,
    };
    // hardcore (see the engine): one run, saved at the start of every level
    const HC = api.hardcore(st, ["extra"]);
    st.intro = st.level === 1 && !HC.on;
    let grid, dots, door, houseCells, start, theme, pac, ghosts, fruit, trail, drains, sideRows, decoy, song = music;

    function setSong(s) {
      if (song === s) return;
      song = s;
      // the recorded track carries on from where the siren or a death cut it
      api.music(s, true);
    }

    // difficulty grows over the 20 levels and keeps growing on each lap.
    // Speeds in tiles per frame at levels 1, 10 and 20, then more per lap
    const PACE = {
      slime: { at: [0.065, 0.078, 0.092], lap: 0.008, max: 0.11 },
      robots: { at: [0.05, 0.066, 0.084], lap: 0.015, max: 0.11 },
      fright: 0.6, // scared robots, times their speed
      frightFrames: 600, // how long a tube scares them at level 1
      easy: 5, // below this level (first lap): slower release, longer calm, shorter sight
    };
    // the level within its lap (1 to 20): every lap starts easy again, only
    // faster than the one before
    const L = () => ((st.level - 1) % 20) + 1;
    const easy = () => L() < PACE.easy && !st.loop;
    const pace = (p) => {
      const [a, b, c] = p.at, l = L();
      const v = l <= 10 ? a + ((b - a) * (l - 1)) / 9 : b + ((c - b) * (l - 10)) / 10;
      return Math.min(v + st.loop * p.lap, p.max);
    };
    const pacSpeed = () => pace(PACE.slime);
    const ghostSpeed = () => pace(PACE.robots);
    const frightFrames = () => Math.max(st.loop ? 60 : 100, PACE.frightFrames - (L() - 1) * 26 - st.loop * 60);
    const schedule = () => (easy() ? [10, 15, 10, 15, 7, 20, 5] : [5, 20, 5, 20, 3, 25, 1]).map((s) => s * 60);

    function buildLevel() {
      const idx = (st.level - 1) % MAPS.length;
      const def = MAPS[idx];
      st.loop = Math.floor((st.level - 1) / MAPS.length);
      st.mapIdx = idx;
      st.name = def.name;
      theme = Math.floor(idx / 4) % THEMES.length;
      api.reached(st.level);
      grid = [];
      dots = [];
      trail = [];
      houseCells = [];
      drains = [];
      st.dotsLeft = 0;
      def.map.forEach((line, r) => {
        const row = [], drow = [];
        [...line].forEach((ch, c) => {
          row.push(ch === "#" ? WALL : ch === "=" ? HDOOR : ch === "G" ? HOUSE : ch === "L" ? LASER : OPEN);
          drow.push(DOT_OF[ch] || 0);
          if (DOT_OF[ch]) st.dotsLeft++;
          if (ch === "=") door = { c, r };
          if (ch === "G") houseCells.push({ c, r });
          if (ch === "P") start = { c, r };
          if (/[1-4]/.test(ch)) drains.push({ d: ch, c, r });
        });
        grid.push(row);
        dots.push(drow);
        trail.push(new Uint16Array(COLS));
      });
      sideRows = [];
      const pass = (v) => v === OPEN || v === LASER;
      grid.forEach((row, r) => pass(row[0]) && pass(row[COLS - 1]) && sideRows.push(r));
      st.dotsTotal = Math.max(1, st.dotsLeft);
      st.size = SMALL;
      st.eaten = 0;
      st.mass = 0;
      st.banner = 150;
      st.bannerText = HC.tag() + tr("NIVEL {n}", { n: st.level });
      st.sub = tr(def.name) + " · " + tr(THEMES[theme].name);
      resetActors(150);
    }

    function resetActors(ready) {
      pac = { c: start.c, r: start.r, x: start.c, y: start.r, prog: 0, dir: "left", want: "left", moving: false, mouth: 0, last: null, lock: null };
      const inside = houseCells.slice().sort((a, b) => a.c - b.c);
      const mid = inside[Math.floor(inside.length / 2)];
      const homes = [{ c: door.c, r: door.r - 1 }, mid, inside[0], inside[inside.length - 1]];
      const rel = Math.max(0.35, 1 - L() * 0.035 - st.loop * 0.2) * (easy() ? 1.5 : 1);
      ghosts = ROBOTS.map((G, i) => {
        const h = homes[i];
        return { i, c: h.c, r: h.r, x: h.c, y: h.r, prog: 0, dir: i % 2 ? "up" : "left", state: i === 0 ? "active" : "house", fright: false, rev: false, release: [0, 60, 240, 480][i] * rel, home: h, frame: 0, alert: 0, stuck: 0 };
      });
      fruit = null;
      decoy = null;
      st.fright = 0;
      st.chain = 0;
      st.mode = "scatter";
      st.modeIdx = 0;
      st.modeT = 0;
      st.actT = 0;
      st.ready = ready;
      st.freeze = 0;
      st.ice = st.ghost = 0;
      for (const row of trail) row.fill(0);
      setSong(music);
    }
    buildLevel();
    // hardcore left mid-level: the maze as it was (the dots you ate, the
    // robots, the fruit) and the slime's size
    api.persist({
      save: () => ({ st, grid, dots, door, houseCells, start, theme, pac, ghosts, fruit, trail, drains, sideRows, decoy, quiet: song === null }),
      load: (s) => {
        Object.assign(st, s.st);
        ({ grid, dots, door, houseCells, start, theme, pac, ghosts, fruit, trail, drains, sideRows, decoy } = s);
        song = s.quiet ? null : music;
      },
    });

    // the alarm lasers blink: cross one while it's on and the alarm goes off
    const laserPhase = (c, r) => (st.t + c * 41 + r * 17) % 240;
    const laserOn = (c, r) => laserPhase(c, r) >= 150;
    const cell = (c, r) => (r < 0 || r >= ROWS ? WALL : grid[r][wrap(c)]);
    const open = (c, r) => {
      const v = cell(c, r);
      return v === OPEN || v === LASER;
    };
    const isTunnel = (c, r) => (c <= 1 || c >= COLS - 2) && open(0, r);
    const posOf = (e) => {
      const [dx, dy] = DIRS[e.dir];
      e.x = e.c + dx * e.prog;
      e.y = e.r + dy * e.prog;
    };
    // the tile an entity mostly stands on
    const tileOf = (e) => {
      const [dx, dy] = DIRS[e.dir];
      return e.prog < 0.5 ? [e.c, e.r] : [wrap(e.c + dx), e.r + dy];
    };

    // Moves a grid entity sp tiles along its direction; at every tile centre
    // decide(e) may turn it and sets e.moving.
    function advance(e, sp, decide) {
      for (let guard = 0; guard < 3 && sp > 1e-9; guard++) {
        if (e.prog === 0) {
          decide(e);
          if (!e.moving) break;
        }
        const left = 1 - e.prog;
        if (sp < left) {
          e.prog += sp;
          sp = 0;
        } else {
          sp -= left;
          const [dx, dy] = DIRS[e.dir];
          e.c = wrap(e.c + dx);
          e.r += dy;
          e.prog = 0;
        }
      }
      posOf(e);
    }
    function reverse(e) {
      if (e.prog > 0) {
        const [dx, dy] = DIRS[e.dir];
        e.c = wrap(e.c + dx);
        e.r += dy;
        e.prog = 1 - e.prog;
      }
      e.dir = OPP[e.dir];
    }

    // drains: in one, out of its twin (the robots can't follow). Checked at
    // the tile centre, so it works when passing through and not only stopped
    function pacWarp(p) {
      const here = drains.find((d) => d.c === p.c && d.r === p.r);
      const twin = here && p.lock !== here && drains.find((d) => d !== here && d.d === here.d);
      if (!twin) return;
      parts.burst((p.c + 0.5) * T, (p.r + 0.5) * T, 10, ["#6ae88a", "#7fe0ff"], { speed: 2, life: 20 });
      p.c = twin.c;
      p.r = twin.r;
      p.lock = twin;
      api.sfx("warp");
      parts.burst((p.c + 0.5) * T, (p.r + 0.5) * T, 10, ["#6ae88a", "#7fe0ff"], { speed: 2, life: 20 });
    }

    const frozen = (gh) => st.ice > 0 && gh.state !== "eyes" && gh.state !== "house" && gh.state !== "eaten" && gh.state !== "entering";
    function iceBurst(n, speed) {
      for (const gh of ghosts)
        if (frozen(gh))
          parts.burst((gh.x + 0.5) * T + U.rnd(-9, 9), (gh.y + 0.5) * T + U.rnd(-9, 9), n, ["#e8faff", "#9ad8f0", "#ffffff"], { speed, life: 22 });
    }
    function shatterIce() {
      iceBurst(12, 2.6);
      api.sfx("brick", 0.6);
    }

    function pacDecide(p) {
      pacWarp(p);
      if (p.want && open(p.c + DIRS[p.want][0], p.r + DIRS[p.want][1])) p.dir = p.want;
      p.moving = open(p.c + DIRS[p.dir][0], p.r + DIRS[p.dir][1]);
    }

    function ghostTarget(gh, from) {
      const pc = Math.round(pac.x), pr = Math.round(pac.y);
      if (gh.state === "eyes") return [door.c, door.r - 1];
      // the decoy drop pulls in the robots that are close to it
      if (decoy && Math.hypot(decoy.c - gh.x, decoy.r - gh.y) < 9) return [decoy.c, decoy.r];
      // invisible slime: they just wander their corners
      if (st.ghost > 0) return ROBOTS[gh.i].corner;
      if (gh.alert > 0) return [pc, pr];
      const elroy = gh.i === 0 && st.dotsLeft <= 20;
      if (st.mode === "scatter" && !elroy) return ROBOTS[gh.i].corner;
      const [dx, dy] = DIRS[pac.dir];
      if (gh.i === 0) return [pc, pr];
      if (gh.i === 1) return [pc + dx * 4, pr + dy * 4];
      if (gh.i === 2) {
        const red = ghosts[0];
        return [2 * (pc + dx * 2) - red.x, 2 * (pr + dy * 2) - red.y];
      }
      return Math.hypot(pc - gh.x, pr - gh.y) > 6 ? [pc, pr] : ROBOTS[3].corner;
    }
    // steps along the corridors from every tile to the mouth (c, r) of a
    // side passage, worked out once per maze
    function stepsTo(c0, r0) {
      const m = Array.from({ length: ROWS }, () => new Array(COLS).fill(Infinity));
      m[r0][c0] = 0;
      const q = [[c0, r0]];
      for (let i = 0; i < q.length; i++) {
        const [c, r] = q[i];
        for (const d of ORDER) {
          const nc = c + DIRS[d][0], nr = r + DIRS[d][1];
          if (nc < 0 || nc >= COLS || !open(nc, nr) || m[nr][nc] !== Infinity) continue;
          m[nr][nc] = m[r][c] + 1;
          q.push([nc, nr]);
        }
      }
      return m;
    }
    // how far (x, y) is from the target: straight, or walking to a side
    // passage and coming out the other edge (whichever is shorter), so the
    // robots follow you across the edges too
    function reach(x, y, tx, ty) {
      let d = Math.hypot(x - tx, y - ty);
      if (!sideRows.maps) sideRows.maps = sideRows.map((r) => [stepsTo(0, r), stepsTo(COLS - 1, r)]);
      sideRows.forEach((r, i) => {
        const [toL, toR] = sideRows.maps[i];
        const row = toL[y];
        if (!row) return;
        d = Math.min(d, row[x] + 1 + Math.hypot(COLS - 1 - tx, r - ty), toR[y][x] + 1 + Math.hypot(tx, r - ty));
      });
      return d;
    }
    // the turn a robot would take standing on (c, r) heading dir
    function chooseDir(gh, c, r, dir) {
      const opts = ORDER.filter((d) => d !== OPP[dir] && open(c + DIRS[d][0], r + DIRS[d][1]));
      if (!opts.length) return OPP[dir];
      if (gh.fright && gh.state === "active") return null;
      const [tx, ty] = ghostTarget(gh);
      let best = Infinity, out = opts[0];
      for (const d of opts) {
        const dd = reach(wrap(c + DIRS[d][0]), r + DIRS[d][1], tx, ty);
        if (dd < best - 1e-6) (best = dd), (out = d);
      }
      return out;
    }
    function ghostDecide(gh) {
      // eyes stop on the tile above the door and drop into the charger
      if (gh.state === "eyes" && gh.c === door.c && gh.r === door.r - 1) {
        gh.state = "entering";
        gh.moving = false;
        return;
      }
      const d = chooseDir(gh, gh.c, gh.r, gh.dir);
      if (d === null) {
        const opts = ORDER.filter((q) => q !== OPP[gh.dir] && open(gh.c + DIRS[q][0], gh.r + DIRS[q][1]));
        gh.dir = opts.length ? U.pick(opts) : OPP[gh.dir];
      } else gh.dir = d;
      gh.moving = true;
    }

    // straight-line move used inside the charger; true on arrival
    function glide(gh, tx, ty, sp) {
      const dx = tx - gh.x, dy = ty - gh.y;
      const d = Math.hypot(dx, dy);
      if (d <= sp) {
        gh.x = tx;
        gh.y = ty;
        return true;
      }
      gh.x += (dx / d) * sp;
      gh.y += (dy / d) * sp;
      gh.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      return false;
    }

    function eatDot(c, r) {
      const d = dots[r] && dots[r][c];
      if (!d) return;
      dots[r][c] = 0;
      st.dotsLeft--;
      st.eaten++;
      if (st.mass < SPLIT) st.mass++;
      const x = (c + 0.5) * T, y = (r + 0.5) * T;
      if (d === 1) {
        addScore(10);
        api.sfx(st.eaten % 2 ? "chomp" : "chomp2");
      } else {
        addScore(50);
        api.sfx("power");
        parts.burst(x, y, 12, [TUBES[d].color, "#ffffff"], { speed: 2.4, life: 26 });
        floats.add(x, y - 8, tr(TUBES[d].name).toLocaleUpperCase(Retro.lang() || "es") + "!", TUBES[d].color);
        if (d === 2) {
          // acid: the robots run, and you can eat them
          st.fright = frightFrames();
          st.chain = 0;
          for (const gh of ghosts) {
            if (gh.state === "eyes" || gh.state === "entering") continue;
            gh.fright = true;
            if (gh.state === "active") gh.rev = true;
          }
        } else if (d === 3) st.ice = 240;
        else st.ghost = 300;
      }
      // two samples per maze, below the charger
      if ((st.eaten === 40 || st.eaten === 90) && !fruit) {
        const f = SAMPLES[Math.min(Math.floor(L() / 2) + (st.loop ? 3 : 0), SAMPLES.length - 1)];
        // under the charger, or the nearest free corridor cell when a wall is there
        const free = [];
        grid.forEach((row, r) => row.forEach((v, c) => v === OPEN && !(drains || []).some((d) => d.c === c && d.r === r) && free.push({ c, r })));
        const at = (q) => Math.abs(q.c - door.c) + Math.abs(q.r - (door.r + 3)) * 1.01;
        const spot = free.reduce((a, q) => (at(q) < at(a) ? q : a), free[0]);
        fruit = { ...f, c: spot.c, r: spot.r, t: 560 };
      }
      if (st.dotsLeft === 0) {
        st.clearT = 140;
        st.banner = 130;
        st.bannerText = "¡SECTOR LIMPIO!";
        st.sub = null;
        setSong(null);
        api.sfx("clear");
      }
    }

    function addScore(n) {
      st.score += n;
      if (!st.extra && st.score >= 10000) {
        st.extra = true;
        st.lives++;
        floats.add((pac.x + 0.5) * T, pac.y * T - 10, "+1 VIDA", "#7dff9a");
        api.sfx("life");
      }
    }

    function killPac() {
      st.dying = 110;
      setSong(null);
      api.sfx("splat");
      parts.burst((pac.x + 0.5) * T, (pac.y + 0.5) * T, 18, ["#6ae88a", "#e8ffe0", "#1f9a4a"], { speed: 3, life: 30 });
    }

    // the security robot sees straight ahead up to four tiles (three early on)
    function sees(gh) {
      if (gh.i !== 3 || gh.state !== "active" || gh.fright || st.ghost > 0) return false;
      const [dx, dy] = DIRS[gh.dir];
      let c = Math.round(gh.x), r = Math.round(gh.y);
      for (let k = 0, far = easy() ? 3 : 4; k <= far; k++) {
        if (k && !open(c, r)) return false;
        if (Math.round(pac.x) === wrap(c) && Math.round(pac.y) === r) return true;
        c += dx;
        r += dy;
      }
      return false;
    }

    function update(inp) {
      st.t++;
      if (st.intro) {
        st.introT = (st.introT || 0) + 1;
        if (st.introT > 20 && (inp.pressed.a || inp.pressed.b)) {
          st.intro = false;
          api.sfx("select");
        }
        return;
      }
      if (st.banner > 0) st.banner--;
      if (st.alarm > 0) st.alarm--;
      parts.update();
      floats.update();
      // it grows smoothly towards the share of the maze it has eaten
      st.size += (SMALL + (1 - SMALL) * (1 - st.dotsLeft / st.dotsTotal) - st.size) * 0.08;

      if (st.clearT > 0) {
        if (--st.clearT === 0) {
          if (HC.cleared(st.level)) return;
          st.level++;
          buildLevel();
        }
        return;
      }
      if (st.dying > 0) {
        st.dying--;
        if (st.dying === 80) api.sfx("die");
        if (st.dying === 0) {
          st.lives--;
          if (st.lives <= 0) api.gameOver(st.score);
          else {
            // a lost life starts the maze over: droplets and tubes come back
            buildLevel();
            st.ready = st.banner = 100;
            st.bannerText = "¡LISTO!";
            st.sub = null;
          }
        }
        return;
      }

      // remember the direction asked for; it is taken at the next opening
      const p = pac;
      for (const d of ORDER) if (inp.pressed[d]) p.last = d;
      const held = p.last && inp.held[p.last] ? p.last : ORDER.find((d) => inp.held[d]);
      if (held) p.want = held;

      if (st.ready > 0) {
        st.ready--;
        return;
      }
      if (st.freeze > 0) {
        if (--st.freeze === 0) for (const gh of ghosts) if (gh.state === "eaten") gh.state = "eyes";
        return;
      }
      st.actT++;
      if (st.ice > 0) {
        // bits of ice flaking off, and the block bursting when it runs out
        if (st.ice === 1) shatterIce();
        else if (st.ice < THAW && st.ice % 15 === 0) iceBurst(2, 1.4);
        st.ice--;
      }
      if (st.ghost > 0) st.ghost--;

      // split: drop a decoy that the robots chase for a while
      if ((inp.pressed.a || inp.pressed.b) && !decoy) {
        if (st.mass >= SPLIT) {
          const [tc, tr] = tileOf(p);
          decoy = { c: tc, r: tr, t: 240 };
          st.mass = 0;
          api.sfx("split");
          parts.burst((tc + 0.5) * T, (tr + 0.5) * T, 10, ["#6ae88a", "#e8ffe0"], { speed: 2, life: 20 });
        } else floats.add((p.x + 0.5) * T, p.y * T - 6, "¡FALTA MASA!", "#ff9aa8");
      }
      if (decoy && --decoy.t <= 0) decoy = null;

      // scatter / chase waves (the clock stops while the robots are scared)
      if (st.fright > 0) {
        if (--st.fright === 0) {
          for (const gh of ghosts) gh.fright = false;
        }
      } else {
        const sch = schedule();
        if (st.modeIdx < sch.length && ++st.modeT >= sch[st.modeIdx]) {
          st.modeIdx++;
          st.modeT = 0;
          st.mode = st.modeIdx % 2 ? "chase" : "scatter";
          for (const gh of ghosts) if (gh.state === "active") gh.rev = true;
        }
      }

      // the slime
      if (p.want === OPP[p.dir] && p.moving) reverse(p);
      const before = p.c + "," + p.r + "," + p.prog;
      advance(p, pacSpeed() * (st.fright ? 1.08 : 1), pacDecide);
      if (before !== p.c + "," + p.r + "," + p.prog) {
        p.mouth += 0.22;
      }
      const [pc, pr] = tileOf(p);
      trail[pr][pc] = 200;
      {
        eatDot(pc, pr);
        if (st.clearT) return;
      }
      if (!drains.some((d) => d.c === p.c && d.r === p.r)) p.lock = null;
      // through a laser beam that's on: the alarm rings and every robot
      // comes after you (not while you're a ghost)
      if (cell(pc, pr) === LASER) {
        const key = pc + "," + pr;
        if (laserOn(pc, pr) && p.tripped !== key && !(st.ghost > 0)) {
          p.tripped = key;
          st.alarm = 300;
          api.sfx("alarm");
          floats.add((pc + 0.5) * T, pr * T - 4, "¡ALARMA!", "#ff4a5a");
          parts.burst((pc + 0.5) * T, (pr + 0.5) * T, 12, ["#ff3a4a", "#ffb0b8", "#ffffff"], { speed: 2.2, life: 22 });
          for (const gh of ghosts) if (gh.state === "active" && !gh.fright) gh.alert = 300;
        }
      } else p.tripped = null;
      if (fruit) {
        if (Math.abs(p.x - fruit.c) < 0.6 && Math.abs(p.y - fruit.r) < 0.6) {
          addScore(fruit.pts);
          floats.add((fruit.c + 0.5) * T, fruit.r * T, String(fruit.pts), "#ffd84a");
          api.sfx("fuel");
          st.fruits.push(fruit.kind);
          if (st.fruits.length > 5) st.fruits.shift();
          fruit = null;
        } else if (--fruit.t <= 0) fruit = null;
      }
      for (const row of trail) for (let c = 0; c < COLS; c++) if (row[c]) row[c]--;

      // robots
      const gs = ghostSpeed();
      for (const gh of ghosts) {
        gh.frame = (st.t >> 3) % 2;
        if (gh.alert > 0) gh.alert--;
        if (gh.state === "house") {
          if (st.actT >= gh.release) gh.state = "leaving";
          continue;
        }
        if (st.ice > 0 && gh.state !== "eyes" && gh.state !== "entering") continue;
        if (gh.state === "leaving") {
          const sp = 0.06;
          if (Math.abs(gh.x - door.c) > 0.01) glide(gh, door.c, gh.y, sp);
          else if (glide(gh, door.c, door.r - 1, sp)) {
            gh.state = "active";
            gh.c = door.c;
            gh.r = door.r - 1;
            gh.prog = 0;
            gh.dir = U.pick(["left", "right"]);
            gh.rev = false;
          }
          continue;
        }
        if (gh.state === "entering") {
          if (glide(gh, door.c, door.r + 1, 0.12)) {
            gh.state = "leaving";
            gh.fright = false;
          }
          continue;
        }
        if (gh.state === "eaten") continue;
        if (gh.stuck > 0) {
          gh.stuck--;
          const gx = (gh.x + 0.5) * T, gy = (gh.y + 0.5) * T;
          // about to break free: it tugs at the goo and flings bits of it off
          if (gh.stuck > 0 && gh.stuck < UNSTICK && gh.stuck % 10 === 0) parts.burst(gx + U.rnd(-8, 8), gy + 7, 3, ["#6ae88a", "#b8ffc8"], { speed: 1.8, life: 16 });
          if (gh.stuck === 0) {
            parts.burst(gx, gy + 6, 14, ["#6ae88a", "#e8ffe0", "#2a9a50"], { speed: 2.6, life: 22 });
            api.sfx("splat");
          }
          continue;
        }
        if (gh.rev && gh.state === "active") {
          gh.rev = false;
          reverse(gh);
        }
        if (sees(gh) && !gh.alert) {
          gh.alert = 240;
          api.sfx("alarm");
          floats.add((gh.x + 0.5) * T, gh.y * T - 6, "¡TE VI!", "#ffb347");
        }
        const [gc, gr] = tileOf(gh);
        let sp = gs;
        if (gh.state === "eyes") sp = 0.22;
        else if (gh.fright) sp = gs * PACE.fright;
        else if (isTunnel(gh.c, gh.r)) sp = gs * 0.5;
        else if (gh.i === 0 && st.dotsLeft <= 20) sp = gs * (st.dotsLeft <= 10 ? 1.1 : 1.05);
        if (gh.state === "active") {
          if (gh.i === 2) trail[gr][gc] = 0; // the mop cleans your slime
          else if (trail[gr][gc]) sp *= 0.6; // the others slip on it
          if (gh.alert > 0) sp *= 1.2;
        }
        advance(gh, sp, ghostDecide);
        if (decoy && gh.state === "active" && Math.abs(gh.x - decoy.c) < 0.6 && Math.abs(gh.y - decoy.r) < 0.6) {
          // it gets stuck in the goo for a moment
          gh.stuck = STUCK;
          parts.burst((decoy.c + 0.5) * T, (decoy.r + 0.5) * T, 12, ["#6ae88a", "#e8ffe0"], { speed: 2.2, life: 22 });
          api.sfx("splat");
          decoy = null;
        }
      }

      // collisions
      if (st.ice > 0 || st.ghost > 0) return; // frozen robots and an invisible slime pass through
      for (const gh of ghosts) {
        if (gh.state !== "active" && gh.state !== "leaving") continue;
        let dx = Math.abs(gh.x - p.x);
        dx = Math.min(dx, COLS - dx);
        if (dx > 0.6 || Math.abs(gh.y - p.y) > 0.6) continue;
        if (gh.fright) {
          const pts = 200 << Math.min(st.chain, 3);
          st.chain++;
          addScore(pts);
          gh.fright = false;
          gh.state = "eaten";
          gh.c = wrap(Math.round(gh.x));
          gh.r = Math.round(gh.y);
          gh.prog = 0;
          if (!open(gh.c, gh.r)) (gh.c = door.c), (gh.r = door.r - 1);
          gh.pts = pts;
          st.freeze = 40;
          // dissolved into nuts and bolts
          parts.burst((gh.x + 0.5) * T, (gh.y + 0.5) * T, 16, [ROBOTS[gh.i].color, "#c8d0e0", "#9aff4a"], { speed: 3 });
          api.sfx("eat");
          return;
        }
        if (gh.stuck > 0) continue; // caught in the goo: harmless, you can slip past it
        killPac();
        return;
      }
    }

    // ---------------------------------------------------------------- draw
    function wallShape(c, inset, color) {
      const wallAt = (cc, r) => (r < 0 || r >= ROWS ? true : cc < 0 || cc >= COLS ? grid[r][wrap(cc)] === WALL : grid[r][cc] === WALL);
      c.fillStyle = color;
      const s = T - inset * 2;
      for (let r = 0; r < ROWS; r++)
        for (let cc = 0; cc < COLS; cc++) {
          if (grid[r][cc] !== WALL) continue;
          const x = cc * T, y = r * T;
          const R = wallAt(cc + 1, r), D = wallAt(cc, r + 1), Lw = wallAt(cc - 1, r), Uw = wallAt(cc, r - 1);
          // only the corners with no wall on either side are rounded, so
          // joined pieces meet flush
          const rad = Math.min(6, s / 2);
          const x0 = x + inset, y0 = y + inset, x1 = x0 + s, y1 = y0 + s;
          c.beginPath();
          c.moveTo(x0 + s / 2, y0);
          c.arcTo(x1, y0, x1, y1, Uw || R ? 0 : rad);
          c.arcTo(x1, y1, x0, y1, R || D ? 0 : rad);
          c.arcTo(x0, y1, x0, y0, D || Lw ? 0 : rad);
          c.arcTo(x0, y0, x1, y0, Lw || Uw ? 0 : rad);
          c.closePath();
          c.fill();
          if (R) c.fillRect(x + T - inset - 1, y + inset, inset * 2 + 2, s);
          if (D) c.fillRect(x + inset, y + T - inset - 1, s, inset * 2 + 2);
          if (R && D && wallAt(cc + 1, r + 1)) c.fillRect(x + T - inset - 1, y + T - inset - 1, inset * 2 + 2, inset * 2 + 2);
          // walls also run off the field edges
          if (cc === 0 && wallAt(-1, r)) {
            const top = Uw ? y - 1 : y + inset, bottom = D ? y + T + 1 : y + T - inset;
            c.fillRect(x - inset - 1, top, inset * 2 + 2, bottom - top);
          }
          if (r === 0) c.fillRect(x - 1, y - inset - 1, T + 2, inset * 2 + 2);
          if (r === ROWS - 1) c.fillRect(x - 1, y + T - inset - 1, T + 2, inset * 2 + 2);
        }
    }
    // the lab: tiled floor, metal benches with screens and gadgets
    function fieldCanvas(flash) {
      return g.cached(`glo-field-${st.mapIdx}-${theme}-${flash ? 1 : 0}`, FW, FH, (c) => {
        const th = THEMES[theme];
        const pal = "s" + theme;
        // straight from the SVGs into the field canvas, so joined benches have no seams
        const floors = [1, 2, 3].map((v) => Retro.assets.get("slime/piso" + v, pal));
        const bench = (m) => Retro.assets.get("slime/mesada-" + m, pal);
        if (!flash && floors[0] && bench(0)) {
          // tiled floor, then the benches joined to their neighbours
          const wallAt = (cc, r) => (r < 0 || r >= ROWS ? true : cc < 0 || cc >= COLS ? grid[r][wrap(cc)] === WALL : grid[r][cc] === WALL);
          for (let r = 0; r < ROWS; r++)
            for (let cc = 0; cc < COLS; cc++) {
              const h = (cc * 7 + r * 11 + st.mapIdx) % 23;
              c.drawImage(floors[h < 19 ? 0 : h < 22 ? 1 : 2], cc * T, r * T, T, T);
            }
          const puddle = th.hazard && art("charco-toxico", T, 12);
          if (puddle) for (let r = 1; r < ROWS - 1; r++) for (let cc = 1; cc < COLS - 1; cc++) if (grid[r][cc] !== WALL && (cc * 5 + r * 3) % 17 === 0) c.drawImage(puddle, cc * T, r * T + 6, T, 12);
          const frost = theme === 2 && art("escarcha", T, 8);
          for (let r = 0; r < ROWS; r++)
            for (let cc = 0; cc < COLS; cc++) {
              if (grid[r][cc] !== WALL) continue;
              const m = (wallAt(cc, r - 1) ? 1 : 0) | (wallAt(cc + 1, r) ? 2 : 0) | (wallAt(cc, r + 1) ? 4 : 0) | (wallAt(cc - 1, r) ? 8 : 0);
              c.drawImage(bench(m), cc * T, r * T, T, T);
              // frost on the cryo benches
              if (frost && !wallAt(cc, r + 1)) c.drawImage(frost, cc * T, r * T + T - 9, T, 8);
            }
          c.fillStyle = "rgba(255,210,63,0.08)";
          for (const hc of houseCells) c.fillRect(hc.c * T + 2, hc.r * T + 3, T - 4, T - 6);
          return;
        }
        c.fillStyle = g.lin(0, 0, 0, FH, th.floor, c);
        c.fillRect(0, 0, FW, FH);
        c.strokeStyle = "rgba(255,255,255,0.05)";
        c.lineWidth = 1;
        for (let x = 0; x <= FW; x += T / 2) (c.beginPath(), c.moveTo(x + 0.5, 0), c.lineTo(x + 0.5, FH), c.stroke());
        for (let y = 0; y <= FH; y += T / 2) (c.beginPath(), c.moveTo(0, y + 0.5), c.lineTo(FW, y + 0.5), c.stroke());
        wallShape(c, 3, flash ? "#ffffff" : th.edge);
        wallShape(c, 5, flash ? "#c8d0ff" : th.fill[1]);
        // brushed-metal top and bench gadgets
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) {
            if (grid[r][cc] !== WALL || flash) continue;
            const x = cc * T, y = r * T, k = (cc * 7 + r * 13 + st.mapIdx) % 9;
            c.fillStyle = "rgba(255,255,255,0.06)";
            c.fillRect(x + 5, y + 5, T - 10, 2);
            const inner = r > 0 && r < ROWS - 1 && cc > 0 && cc < COLS - 1;
            if (!inner) continue;
            if (k === 0) {
              g.rrect(x + 6, y + 7, T - 12, 8, 1.5, "#0a1410", null, 0, c);
              c.strokeStyle = th.edge;
              c.lineWidth = 1;
              c.beginPath();
              for (let i = 0; i <= 8; i++) c.lineTo(x + 7 + i, y + 11 + Math.sin(i * 1.3) * 2);
              c.stroke();
            } else if (k === 3) {
              // a flask on the bench
              g.circle(x + T / 2, y + T / 2 + 1, 4, "rgba(220,240,255,0.4)", null, 0, c);
              g.circle(x + T / 2, y + T / 2 + 2, 2.6, th.dot, null, 0, c);
            } else if (k === 6) {
              g.circle(x + 8, y + T / 2, 1.8, "#3a4048", null, 0, c);
              g.circle(x + 14, y + T / 2, 1.8, "#3a4048", null, 0, c);
            }
          }
        if (th.hazard && !flash) {
          // hazard stripes along the outer wall
          c.save();
          c.beginPath();
          c.rect(0, 0, FW, 4);
          c.rect(0, FH - 4, FW, 4);
          c.clip();
          for (let x = -8; x < FW; x += 8) {
            c.fillStyle = "#1a1a10";
            c.beginPath();
            c.moveTo(x, FH);
            c.lineTo(x + 4, 0);
            c.lineTo(x + 8, 0);
            c.lineTo(x + 4, FH);
            c.fill();
          }
          c.restore();
        }
        // the charger the robots start from
        g.rrect(door.c * T - 1, door.r * T + T / 2 - 2.5, T + 2, 5, 2.5, "#ffd23f", null, 0, c);
        for (const h of houseCells) g.rect(h.c * T + 2, h.r * T + 3, T - 4, T - 6, "rgba(255,210,63,0.08)");
      });
    }

    function draw() {
      const W = Retro.W;
      const fx = (W - FW) / 2;
      const th = THEMES[theme];
      // the sides: this wing of the lab (painted, tools/art/slime.js), bubbles
      // rising, all red while the alarm rings
      if (!g.backdrop("slime/costado-" + theme, st.t, { w: 640, h: 360, dim: 0.3 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#10161e", "#1a1430"]));
      g.motes(st.t, 20, [th.dot, "#ffffff"], { vy: 0.3, r: 1.3, alpha: 0.45 });
      if (st.alarm > 0) g.rect(0, 0, W, H, `rgba(255,30,50,${0.1 + 0.08 * Math.sin(st.t * 0.25)})`);
      // the field shrinks to fit between the on-screen controls
      const k = g.fieldK(FW + 16);
      ctx.save();
      g.zoom(k);
      g.rrect(fx - 8, FY - 6, FW + 16, FH + 14, 18, "rgba(0,0,0,0.35)");
      g.rrect(fx - 5, FY - 5, FW + 10, FH + 10, 15, st.alarm > 0 && (st.alarm >> 3) % 2 ? "#ff3a4a" : th.edge);

      ctx.save();
      ctx.translate(fx, FY);
      ctx.save();
      g.rrPath(ctx, 0, 0, FW, FH, 12);
      ctx.clip();
      const flash = st.clearT > 0 && st.clearT < 110 && (st.clearT >> 3) % 2 === 0;
      ctx.drawImage(fieldCanvas(flash), 0, 0, FW, FH);

      // equipment on the benches, and the robots' charger
      if (art("mesada-0", T, T, "s" + theme) && !flash) {
        for (let r = 1; r < ROWS - 1; r++)
          for (let c = 1; c < COLS - 1; c++) {
            if (grid[r][c] !== WALL || (c * 7 + r * 13 + st.mapIdx) % 5) continue;
            const kind = EQUIP[(c * 3 + r * 5) % EQUIP.length];
            const anim = kind === "frascos" || kind === "pantalla" || kind === "centrifuga";
            const img = art("equipo-" + (anim ? kind + (((st.t >> (kind === "centrifuga" ? 2 : 4)) % 2) + 1) : kind), 16, 16);
            if (img) ctx.drawImage(img, c * T + 3, r * T + 1, 16, 16);
          }
        const ch = art("cargador" + (((st.t >> 3) % 2) + 1), 26, 10);
        if (ch) ctx.drawImage(ch, door.c * T - 2, door.r * T + T / 2 - 6, 26, 10);
      }
      // blinking lights on a few benches
      for (let k = 0; k < 6; k++) {
        const c = (k * 7 + st.mapIdx * 3) % COLS, r = (k * 5 + 2) % ROWS;
        if (grid[r][c] === WALL && (st.t >> 4) % 3 === k % 3) g.circle(c * T + T - 6, r * T + 6, 1.4, k % 2 ? "#ff4a4a" : th.edge);
      }

      // slime trail, drying up
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          if (trail[r][c]) g.circle((c + 0.5) * T, (r + 0.5) * T, 6 + (trail[r][c] / 200) * 3, `rgba(106,232,138,${(trail[r][c] / 200) * 0.25})`);

      // drains and the alarm lasers
      for (const d of drains) {
        const x = (d.c + 0.5) * T, y = (d.r + 0.5) * T;
        const col = ["#7fe0ff", "#ff9ad5", "#ffd23f", "#9aff4a"][(+d.d - 1) % 4];
        const dr = art("desague" + (((st.t >> 4) + d.c) % 2 + 1), 20, 20);
        if (dr) {
          g.circle(x, y, 11, `rgba(127,224,255,${0.08 + 0.06 * Math.sin(st.t * 0.1 + d.c)})`);
          ctx.drawImage(dr, x - 10, y - 10, 20, 20);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(x, y, 9.6, 0, Math.PI * 2);
          ctx.stroke();
          g.text(d.d, x + 8, y - 8, { size: 8, align: "center", color: col });
          continue;
        }
        g.circle(x, y, 9, "#0a0e14");
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(200,210,230,0.6)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const o of [-4, 0, 4]) (ctx.moveTo(x + o, y - 7), ctx.lineTo(x + o, y + 7));
        ctx.stroke();
        g.circle(x, y, 11, `rgba(127,224,255,${0.08 + 0.06 * Math.sin(st.t * 0.1 + d.c)})`);
      }
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const v = grid[r][c];
          const x = c * T, y = r * T;
          if (v === LASER) {
            const horiz = open(c - 1, r) || open(c + 1, r);
            const ph = laserPhase(c, r), on = ph >= 150, warn = ph >= 120 && !on;
            const ex0 = horiz ? [x + T / 2, y + 2] : [x + 2, y + T / 2], ex1 = horiz ? [x + T / 2, y + T - 2] : [x + T - 2, y + T / 2];
            const em = art("laser", 8, 8);
            if (em) {
              g.sprite(em, ex0[0], ex0[1], { rot: horiz ? Math.PI / 2 : 0 });
              g.sprite(em, ex1[0], ex1[1], { rot: horiz ? -Math.PI / 2 : Math.PI });
            } else {
              g.circle(ex0[0], ex0[1], 2.4, "#4a5060");
              g.circle(ex1[0], ex1[1], 2.4, "#4a5060");
            }
            // on: a glowing beam across the corridor; off: a faint dotted
            // line, so you always see where the alarm is; about to switch on: it flickers
            if (on || (warn && (st.t >> 2) % 2)) {
              const fl = on ? 0.85 + 0.15 * Math.sin(st.t * 0.9 + c) : 0.35;
              ctx.lineCap = "round";
              for (const [w, col] of [[7, `rgba(255,40,60,${0.18 * fl})`], [3.2, `rgba(255,60,80,${0.9 * fl})`], [1.1, `rgba(255,230,235,${fl})`]]) {
                ctx.strokeStyle = col;
                ctx.lineWidth = on ? w : w * 0.5;
                ctx.beginPath();
                ctx.moveTo(ex0[0], ex0[1]);
                ctx.lineTo(ex1[0], ex1[1]);
                ctx.stroke();
              }
              ctx.lineCap = "butt";
              if (on) g.circle((ex0[0] + ex1[0]) / 2, (ex0[1] + ex1[1]) / 2, 9, `rgba(255,60,80,${0.14 * fl})`);
            } else {
              ctx.setLineDash([1.5, 2.5]);
              ctx.strokeStyle = "rgba(255,90,110,0.35)";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(ex0[0], ex0[1]);
              ctx.lineTo(ex1[0], ex1[1]);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            // the emitters' lamps: green while off, red while on
            for (const [ex, ey] of [ex0, ex1]) g.circle(ex, ey, 1.3, on ? "#ff3a4a" : warn ? "#ffd23f" : "#7dff9a");
          }
        }

      // droplets and test tubes
      const drop = dropSprite(th.dot, theme);
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const d = dots[r][c];
          if (d === 1) ctx.drawImage(drop, (c + 0.5) * T - 4, (r + 0.5) * T - 4.5, 8, 9);
          else if (d > 1) {
            const x = (c + 0.5) * T, y = (r + 0.5) * T;
            const pulse = 0.5 + 0.5 * Math.sin(st.t * 0.18 + d);
            g.circle(x, y, 9 + pulse * 2, `rgba(255,255,255,${0.06 + pulse * 0.08})`);
            g.circle(x, y, 7, TUBES[d].color + "44");
            g.sprite(tubeSprite(d), x, y + Math.sin(st.t * 0.1 + c) * 1);
          }
        }

      if (fruit && (fruit.t > 120 || (st.t >> 3) % 2)) {
        g.shadow((fruit.c + 0.5) * T, (fruit.r + 0.5) * T + 9, 7, 2.5, 0.3);
        g.sprite(sampleSprite(fruit.kind), (fruit.c + 0.5) * T, (fruit.r + 0.5) * T + Math.sin(st.t * 0.1) * 1.2);
      }
      if (decoy) {
        const x = (decoy.c + 0.5) * T, y = (decoy.r + 0.5) * T;
        const dc = art("senuelo" + (((st.t >> 4) % 2) + 1), 14, 14);
        if (decoy.t > 60 || (st.t >> 2) % 2) {
          if (dc) ctx.drawImage(dc, x - 7, y - 8, 14, 14);
          else drawSlime(ctx, x, y, 6, "down", 0, st.t + 30, { alpha: 0.8 });
        }
      }

      // draws at x and, near the tunnel mouths, again on the other side
      const both = (x, fn) => {
        fn(x);
        if (x < T) fn(x + FW);
        else if (x > FW - T) fn(x - FW);
      };

      // robots (hidden while the slime melts, after the first freeze)
      const showGhosts = !(st.dying > 0 && st.dying <= 80) && st.clearT === 0;
      if (showGhosts)
        for (const gh of ghosts) {
          const x = (gh.x + 0.5) * T;
          let y = (gh.y + 0.5) * T;
          if (gh.state === "house") y += Math.sin(st.t * 0.12 + gh.i * 2) * 2;
          if (gh.state === "eaten") {
            g.text(String(gh.pts), x, y, { size: 12, align: "center", color: "#9aff4a" });
            continue;
          }
          let mode = "normal";
          if (gh.state === "eyes" || gh.state === "entering") mode = "eyes";
          else if (gh.fright) mode = st.fright < 120 && (st.fright >> 3) % 2 ? "flash" : "fright";
          // the security robot's flashlight
          if (gh.i === 3 && mode === "normal" && gh.state === "active") {
            const a = ANGLE[gh.dir];
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a);
            ctx.beginPath();
            ctx.moveTo(6, 0);
            ctx.lineTo(4.5 * T, -1.1 * T);
            ctx.lineTo(4.5 * T, 1.1 * T);
            ctx.closePath();
            ctx.fillStyle = gh.alert > 0 ? "rgba(255,80,60,0.22)" : "rgba(255,240,180,0.13)";
            ctx.fill();
            ctx.restore();
          }
          // the drone's shadow already leans into its next turn
          if (gh.i === 1 && mode === "normal" && gh.state === "active") {
            const [dx, dy] = DIRS[gh.dir];
            const nd = gh.prog > 0.3 ? chooseDir(gh, wrap(gh.c + dx), gh.r + dy, gh.dir) || gh.dir : gh.dir;
            const [sx, sy] = DIRS[nd];
            g.ellipse(x + sx * 6 + 3, y + sy * 6 + 7, 8, 4, "rgba(0,0,0,0.35)");
          }
          const img = robotArt(gh.i, mode, gh.frame, gh.dir, gh.alert > 0) || robotSprite(gh.i, mode, gh.frame);
          const goo = art("baba", 24, 10);
          const lift = gh.i === 1 && mode !== "eyes" ? -3 + Math.sin(st.t * 0.2) * 1.2 : 0;
          // struggling out of the goo: it shakes harder and the goo stretches thin
          const free = gh.stuck > 0 && gh.stuck < UNSTICK ? 1 - gh.stuck / UNSTICK : 0;
          // the same for the ice: it cracks and shakes more and more before it gives
          const thaw = frozen(gh) && st.ice < THAW ? 1 - st.ice / THAW : 0;
          const strain = Math.max(free, thaw);
          const ice = art(thaw ? "hielo-grieta" + Math.ceil(thaw * 3) : "hielo", 26, 26);
          const shake = strain ? Math.sin(st.t * (0.9 + strain)) * (1 + strain * 2.5) : 0;
          both(x, (xx) => {
            g.sprite(img, xx + shake, y + lift - free * 2 * Math.abs(Math.sin(st.t * 0.5)));
            if (st.ice > 0 && mode !== "eyes" && gh.state !== "house") {
              if (ice) ctx.drawImage(ice, xx + shake - 13, y - 13, 26, 26);
              else g.rrect(xx + shake - 12, y - 12, 24, 24, 5, "rgba(170,230,255,0.45)", "rgba(230,250,255,0.9)", 1.2);
            }
            if (gh.stuck > 0) {
              const gw = 24 + free * 8 + (free ? Math.sin(st.t * 0.6) * 2 : 0), gooH = 10 - free * 4;
              ctx.globalAlpha = 1 - free * 0.45;
              if (free) {
                // strands of goo pulling from the robot's base, thinning out
                ctx.strokeStyle = "rgba(150,255,180,0.75)";
                ctx.lineWidth = 2.2 * (1 - free) + 0.6;
                for (const sx of [-7, 0, 7]) {
                  ctx.beginPath();
                  ctx.moveTo(xx + sx, y + 8);
                  ctx.quadraticCurveTo(xx + sx + shake * 0.5, y + 4, xx + sx * 0.7 + shake, y + 1);
                  ctx.stroke();
                }
              }
              if (goo) ctx.drawImage(goo, xx - gw / 2, y + 8 - gooH / 2, gw, gooH);
              else g.ellipse(xx, y + 8, gw / 2, gooH / 2.5, "rgba(106,232,138,0.6)");
              ctx.globalAlpha = 1;
            }
            if (gh.alert > 0 && mode === "normal") g.text("!", xx, y - 16, { size: 13, align: "center", color: "#ff7a3a" });
          });
          if (mode === "fright" && st.t % 9 === gh.i) parts.burst(x + U.rnd(-6, 6), y - 6, 2, ["#ffe23a", "#ffffff"], { speed: 1.2, life: 12 });
        }

      // the slime
      {
        const x = (pac.x + 0.5) * T, y = (pac.y + 0.5) * T;
        const acid = st.fright > 0 && !(st.fright < 120 && (st.fright >> 3) % 2);
        if (st.dying > 0) {
          if (st.dying > 80) drawSlime(ctx, x, y, 9.5, pac.dir, 0.3, st.t, { size: st.size });
          else drawSlime(ctx, x, y, 9.5, pac.dir, 0, st.t, { melt: (80 - st.dying) / 50, alpha: Math.min(1, st.dying / 20), size: st.size });
        } else if (st.freeze === 0 || !ghosts.some((gh) => gh.state === "eaten")) {
          const mouth = pac.moving || st.ready ? Math.abs(Math.sin(pac.mouth)) : 0.2;
          if (acid) g.circle(x, y, 15 * st.size, `rgba(200,255,74,${0.18 + 0.08 * Math.sin(st.t * 0.3)})`);
          // the ghost is wearing off: it blinks back to the plain slime, faster at the end
          const fading = st.ghost > 0 && st.ghost < 120 && (st.ghost >> (st.ghost < 60 ? 2 : 3)) % 2;
          const ghost = st.ghost > 0 && !fading && art("slime-lado1", 26, 26, "fantasma");
          both(x, (xx) => drawSlime(ctx, xx, y, 9.5, pac.dir, st.ready ? 0.2 : mouth, st.t, { moving: pac.moving, phase: pac.mouth, acid, ghost, size: st.size, alpha: ghost || fading ? 1 : st.ghost > 0 ? 0.35 + 0.1 * Math.sin(st.t * 0.3) : 1 }));
        }
      }
      parts.draw();
      floats.draw();
      if (st.ice > 0) g.rect(0, 0, FW, FH, `rgba(170,220,255,${0.06 + (st.ice < 60 && (st.t >> 3) % 2 ? 0 : 0.04)})`);
      ctx.restore();
      if (st.alarm > 0) {
        // red alarm lights sweeping round the frame
        for (const [cx, cy] of [[-2, -2], [FW + 2, -2], [-2, FH + 2], [FW + 2, FH + 2]]) {
          const a = st.t * 0.25;
          g.circle(cx, cy, 7, "#ff3a4a");
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 60, -0.3, 0.3);
          ctx.closePath();
          ctx.fillStyle = "rgba(255,60,80,0.18)";
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
      ctx.restore();

      const spot = g.sideHud(fx, FW,
        [["PUNTOS", String(st.score)], HC.hud(api.hiscore), ["VIDAS", String(Math.max(0, st.lives)), "#ff7a90"]],
        [["NIVEL", String(st.level), "#b06cff"], ["GOTITAS", String(st.dotsLeft), th.dot]],
        k
      );
      // mass for splitting and the samples collected, under the chips of the
      // right-hand column (or under the top chips when the sides are too narrow)
      const side = !!spot;
      const cx = side ? spot.x : W / 2, my = side ? spot.y + 12 : 46;
      const bw = side ? Math.min(78, spot.w - 20) : 120;
      const full = st.mass >= SPLIT;
      g.text(full ? "B: ¡DIVIDIRSE!" : "MASA", cx, my - 8, { size: 10, align: "center", color: full ? "#9aff4a" : "#c8d0e0" });
      g.rrect(cx - bw / 2, my, bw, 7, 3.5, "rgba(0,0,0,0.35)");
      g.rrect(cx - bw / 2, my, (bw * st.mass) / SPLIT, 7, 3.5, full && (st.t >> 3) % 2 ? "#ffffff" : "#6ae88a");
      if (side && st.fruits.length) {
        const n = st.fruits.length;
        st.fruits.forEach((k, i) => g.sprite(sampleSprite(k), cx + (i - (n - 1) / 2) * 20, my + 20));
      }
      if (st.banner > 0 && !st.intro) g.banner(st.bannerText, st.sub, 150 - st.banner);
      if (st.intro) drawIntro();
    }

    // How to play: the slime, the robots, the test tubes and the lab's traps
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 366;
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(6,10,8,0.6)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(14,24,20,0.95)" });
      g.text("SLIME", DW / 2, 32, { size: 36, align: "center", color: g.lin(0, 14, 0, 50, ["#f0ffe8", "#9aff4a", "#2ab84a"]), stroke: "#0a1a10", strokeWidth: 8 });
      drawSlime(ctx, 46, 78, 13, "right", Math.abs(Math.sin(st.t * 0.15)), st.t, { moving: true, phase: st.t * 0.15 });
      g.text("TU SLIME", 74, 62, { size: 12, color: "#9aff4a", shadow: false });
      g.text("cruceta mover   ·   A / B dividirte", 74, 80, { size: 14, weight: 600, color: "#eaffea", shadow: false });
      g.text("Comé 30 gotitas y soltá un señuelo que distrae a los robots. Tu baba los hace patinar.", 74, 97, { size: 10.5, weight: 600, color: "#ffe680", shadow: false });
      g.text("ROBOTS DE LIMPIEZA", 24, 124, { size: 12, color: "#9aff4a", shadow: false });
      const tips = ["te persigue directo", "su sombra avisa el giro", "limpia tu baba", "si te ve, acelera"];
      ROBOTS.forEach((R, i) => {
        const x = 24 + 62 + i * 136;
        g.sprite(robotArt(i, "normal", (st.t >> 3) % 2, "down") || robotSprite(i, "normal", (st.t >> 3) % 2), x, 148);
        g.text(R.name, x, 172, { size: 12, align: "center", color: R.color, shadow: false });
        g.text(tips[i], x, 186, { size: 9.5, weight: 600, align: "center", color: "#d8e8d8", shadow: false });
      });
      g.text("TUBOS DE ENSAYO", 24, 210, { size: 12, color: "#9aff4a", shadow: false });
      [2, 3, 5].forEach((d, i) => {
        const x = 24 + 62 + i * 204;
        g.sprite(tubeSprite(d), x, 232);
        g.text(TUBES[d].name, x, 254, { size: 12, align: "center", color: TUBES[d].color, shadow: false });
        g.text(TUBES[d].desc, x, 268, { size: 9.5, weight: 600, align: "center", color: "#d8e8d8", shadow: false });
      });
      g.text("Desagües que te llevan a otro lado · si cruzás un láser prendido suena la alarma y los robots te persiguen", DW / 2, 294, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      g.text("Comé todas las gotitas del sector para pasar de nivel.", DW / 2, 310, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 340, { size: 16, align: "center", color: "#7dff9a" });
      g.text("Music by Krzysztof Szymanski from Pixabay", DW / 2, 357, { size: 11, weight: 500, align: "center", color: "rgba(220,255,220,0.7)", shadow: false });
      ctx.restore();
    }

    // The end of the run (the engine's ending screen): the lab, the slime on
    // the left and its robots on the right, catching it or running from it
    function ending(kind, t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, f = (t >> 4) % 2;
      if (kind === "win") nightPark(t, W, H, gy, 0, U.clamp(lay.side / 160, 0.6, 1));
      else if (!g.backdrop("slime/costado-" + theme, t, { w: 640, h: 360, dim: kind === "sad" ? 0.4 : 0.2 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#10161e", "#1a1430"]));
      const s = U.clamp(lay.side / 110, 0.6, 1.5);
      const A = (n, w, h) => art(n, Math.round(w * s), Math.round(h * s));
      if (kind === "sad") {
        // melting into a puddle while the guards close in
        const melt = Math.min(5, 1 + Math.floor((t % 300) / 40));
        g.stand(A("slime-derrite" + melt, 100, 100), lay.lx, gy + 14 * s);
        g.stand(A("vigilante-alerta-izq", 86, 86), lay.rx + 16 * s, gy);
        const dr = A("dron-izq" + (f + 1), 70, 70);
        if (dr) g.sprite(dr, lay.rx - 26 * s, gy - 120 * s + Math.sin(t * 0.06) * 6);
      } else if (kind === "record") {
        // jumping for joy; the robots scared stiff. Each jump: stretched in the air, squashed
        // flat on landing
        const x = lay.lx, cyc = (t % 64) / 64;
        let lift = 0, sx = 1, sy = 1;
        if (cyc < 0.72) {
          const u = cyc / 0.72;
          lift = Math.sin(u * Math.PI) * 34 * s;
          const e = 1 - Math.sin(u * Math.PI);
          sx = 1 - 0.08 * e;
          sy = 1 + 0.1 * e;
        } else {
          const q = Math.sin(((cyc - 0.72) / 0.28) * Math.PI);
          sx = 1 + 0.2 * q;
          sy = 1 - 0.18 * q;
        }
        const y = gy - lift;
        const sl = A("slime-quieto" + (f + 1), 100, 100);
        if (sl) {
          g.shadow(x, gy + 12 * s, sl.lw * 0.34 * (1 - lift / (90 * s)), sl.lw * 0.08, 0.4);
          g.sprite(sl, x, gy + 12 * s - lift - (sl.lh * sy) / 2, { sx, sy });
        }
        g.stand(A("vigilante-susto" + (f + 1), 80, 80), lay.rx, gy);
        g.stand(A("aspiradora-susto" + (f + 1), 60, 60), lay.rx - 34 * s, gy);
      } else {
        // free in the park at night: the slime bounces for joy by the open
        // manhole, the lid in the grass, a guard robot peeking out in fright
        const cyc = (t % 46) / 46, lift = cyc < 0.7 ? Math.sin((cyc / 0.7) * Math.PI) * 22 * s : 0;
        const q = cyc >= 0.7 ? Math.sin(((cyc - 0.7) / 0.3) * Math.PI) : 0;
        const sl = A(lift > 4 ? "slime-feliz2" : "slime-feliz1", 100, 100);
        if (sl) {
          g.shadow(lay.lx, gy + 10 * s, sl.lw * 0.34, sl.lw * 0.07, 0.35);
          g.sprite(sl, lay.lx, gy + 12 * s - lift - (sl.lh * (1 - 0.18 * q)) / 2, { sx: 1 + 0.2 * q, sy: 1 - 0.18 * q });
        }
        const lid = A("tapa-alcantarilla", 60, 60);
        if (lid) g.sprite(lid, lay.rx + 34 * s, gy + 4 * s, { sy: 0.34 });
        const hole = A("alcantarilla", 90, 36);
        if (hole) g.sprite(hole, lay.rx - 8 * s, gy - 4 * s);
        guardPeek((t % 260) / 110, lay.rx - 8 * s, gy - 4 * s, 0.9 * s);
        const front = A("alcantarilla-frente", 90, 36);
        if (front) g.sprite(front, lay.rx - 8 * s, gy - 4 * s);
        fireflies(t, W, H, 8);
      }
    }

    // ------------------------------------------------------------ the escape
    // a repeatable random number for the scene's stars, flies and drops
    const hash = (n) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    // draws an illustration if it's loaded: centred at (x, y), w x h
    const put = (name, w, h, x, y, o) => {
      const img = art(name, Math.round(w), Math.round(h));
      if (img) g.sprite(img, x, y, o);
      return img;
    };
    // The park at night outside the lab, the whole screen: the sky with its
    // stars and the moon, hills, the lab far off on the right (its windows
    // flashing red while the alarm sounds, then dark), trees, a lamp post
    // and the grass. gy: where the grass is in front; alarm 0..1; k: scale
    function nightPark(t, W, H, gy, alarm, k) {
      const sky = g.cached(`slime-noche-${Math.round(W)}`, W, H, (c) => {
        c.fillStyle = g.lin(0, 0, 0, H, ["#060a1e", "#141a3e", "#2a2a5a", "#3a3060"], c);
        c.fillRect(0, 0, W, H);
        // two rows of hills, the far one bluer
        const hill = (y0, amp, col, seed) => {
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(0, H);
          for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, y0 - amp * (0.5 + 0.5 * Math.sin(x * 0.008 + seed) * Math.sin(x * 0.019 + seed * 2)));
          c.lineTo(W, H);
          c.fill();
        };
        hill(H * 0.62, 40, "#1a2442", 1);
        hill(H * 0.7, 26, "#122030", 3);
        // the field, lit by the moon at the top
        c.fillStyle = g.lin(0, H * 0.72, 0, H, ["#1e3a2e", "#12281e", "#0a160e"], c);
        c.beginPath();
        c.moveTo(0, H * 0.76);
        c.quadraticCurveTo(W * 0.5, H * 0.7, W, H * 0.77);
        c.lineTo(W, H);
        c.lineTo(0, H);
        c.fill();
        // a path across the grass
        c.fillStyle = "rgba(120,130,150,0.18)";
        c.beginPath();
        c.moveTo(W * 0.3, H);
        c.quadraticCurveTo(W * 0.5, H * 0.82, W * 0.75, H * 0.75);
        c.lineTo(W * 0.8, H * 0.75);
        c.quadraticCurveTo(W * 0.6, H * 0.84, W * 0.45, H);
        c.fill();
      });
      ctx.drawImage(sky, 0, 0, W, H);
      for (let i = 0; i < 60; i++) {
        const x = hash(i) * W, y = hash(i + 99) * H * 0.6, tw = 0.5 + 0.5 * Math.sin(t * 0.05 + i * 2.1);
        g.circle(x, y, i % 7 ? 0.8 : 1.4, `rgba(230,236,255,${0.35 + 0.55 * tw})`);
      }
      // the moon and its glow
      put("luna", 110 * k, 110 * k, W * 0.17, 66 * k + 10);
      // the lab: dark windows, red ones over them while the alarm is on
      const lx = W * 0.8, ly = H * 0.775 - 58 * k;
      put("laboratorio", 240 * k, 120 * k, lx, ly);
      if (alarm > 0) {
        const blink = (t >> 4) % 2 ? 1 : 0.35;
        put("laboratorio-alarma", 240 * k, 120 * k, lx, ly, { alpha: alarm * blink });
        // the siren on the dome: a red beam going round
        const sx = lx + 30 * k, sy = ly - 44 * k;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        g.circle(sx, sy, 10 * k, g.rad(sx, sy, 0, 10 * k, [`rgba(255,80,60,${alarm})`, "rgba(255,40,40,0)"]));
        ctx.translate(sx, sy);
        ctx.rotate(t * 0.12);
        ctx.fillStyle = g.lin(0, 0, 90 * k, 0, [`rgba(255,60,50,${0.45 * alarm})`, "rgba(255,40,40,0)"]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(90 * k, -10 * k);
        ctx.lineTo(90 * k, 10 * k);
        ctx.fill();
        ctx.restore();
      }
      // trees on the left, the lamp post on the right with its warm light
      put("arbol", 84 * k, 105 * k, W * 0.33, H * 0.74 - 52 * k, { alpha: 0.75 });
      put("arbol", 130 * k, 162 * k, W * 0.05, gy - 78 * k);
      const fx = W * 0.92;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      g.circle(fx, gy - 108 * k, 60 * k, g.rad(fx, gy - 108 * k, 0, 60 * k, ["rgba(255,210,120,0.4)", "rgba(255,180,80,0)"]));
      ctx.fillStyle = g.lin(0, gy - 108 * k, 0, gy, ["rgba(255,210,120,0.16)", "rgba(255,210,120,0.04)"]);
      ctx.beginPath();
      ctx.moveTo(fx - 8 * k, gy - 108 * k);
      ctx.lineTo(fx + 8 * k, gy - 108 * k);
      ctx.lineTo(fx + 46 * k, gy + 4);
      ctx.lineTo(fx - 46 * k, gy + 4);
      ctx.fill();
      ctx.restore();
      put("farola", 40 * k, 130 * k, fx, gy - 62 * k);
    }
    // a soft glow of colour (r,g,b) squashed into an ellipse
    function softGlow(x, y, rx, ry, rgb, a) {
      if (a <= 0) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      g.circle(0, 0, rx, g.rad(0, 0, 0, rx, [`rgba(${rgb},${a})`, `rgba(${rgb},${a * 0.4})`, `rgba(${rgb},0)`]));
      ctx.restore();
    }
    // the grass in front of everything, along the bottom
    function frontGrass(W, H, k) {
      const img = art("pasto", Math.round(160 * k), Math.round(40 * k));
      if (img) for (let x = -20; x < W + 20; x += img.lw - 2) ctx.drawImage(img, x, H - img.lh + 6, img.lw, img.lh);
    }
    // fireflies drifting and blinking over the grass
    function fireflies(t, W, H, n) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < n; i++) {
        const x = (hash(i + 7) * W + Math.sin(t * 0.011 + i) * 40 + t * 0.15 * (i % 2 ? 1 : -1) + W) % W;
        const y = H * (0.6 + hash(i + 17) * 0.3) + Math.sin(t * 0.023 + i * 3) * 14;
        const b = Math.max(0, Math.sin(t * 0.05 + i * 1.9));
        if (b < 0.05) continue;
        g.circle(x, y, 9 * b, g.rad(x, y, 0, 9 * b, [`rgba(220,255,120,${0.6 * b})`, "rgba(180,255,80,0)"]));
        g.circle(x, y, 1.4, `rgba(255,255,200,${b})`);
      }
      ctx.restore();
    }
    // a robot guard peeking out of the hole at (x, y): u 0..1 through the
    // peek (up, a look of fright, back down); drawn only above the rim
    function guardPeek(u, x, y, k) {
      if (u <= 0 || u >= 1) return;
      const up = u < 0.2 ? u / 0.2 : u > 0.8 ? (1 - u) / 0.2 : 1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 60 * k, y - 120 * k, 120 * k, 120 * k);
      ctx.clip();
      const fr = u > 0.3 ? "vigilante-susto" + (((u * 40) | 0) % 2 + 1) : "vigilante-arr1";
      put(fr, 60 * k, 60 * k, x + (u > 0.3 ? Math.sin(u * 90) * 1.5 : 0), y + 26 * k - up * 40 * k);
      ctx.restore();
      if (u > 0.3 && u < 0.8) g.text("!", x + 22 * k, y - 40 * k - Math.sin(u * 30) * 2, { size: 18 * k, align: "center", color: "#ffd84a", stroke: "#2a1a08", strokeWidth: 4 });
    }

    // The won game's full screen (the engine's ending, part 1): night in the
    // park outside the lab. The manhole lid rattles and flies off, the slime
    // squeezes out of the hole, pops into the air, lands with a splat, grows
    // to its biggest and bounces for joy under the moon dropping glowing
    // droplets; far off the lab's alarm flashes red and dies out, a guard
    // robot peeks out of the hole and ducks back in fright, a frog jumps in
    // surprise and the fireflies come out. t: the engine's clock (frames)
    const ESC = { rattle: 16, pop: 44, out: 58, land: 72, grow: 84, free: 104 };
    function victory(t, lay) {
      const W = lay.W, H = lay.H, gy = H - 34, k = 1;
      const alarm = t < 200 ? 1 : Math.max(0, 1 - (t - 200) / 60);
      nightPark(t, W, H, gy, alarm, k);
      fireflies(t, W, H, 14);
      const mx = W * 0.64, my = gy - 4, sx0 = W * 0.44;
      // the frog by the grass, startled when the slime lands and every so often
      const fu = t - ESC.land;
      const scared = (fu > 0 && fu < 70) || (t > 300 && (t - 300) % 260 < 50);
      const hop = fu > 0 && fu < 18 ? Math.sin((fu / 18) * Math.PI) * 16 : 0;
      put(scared ? "rana2" : "rana1", 66, 60, W * 0.2, gy - 22 - hop);
      // the hole, and the lid: rattling on it, then flying off and landing
      put("alcantarilla", 100, 40, mx, my);
      const lu = t - ESC.pop;
      if (lu < 0) {
        const r = t > ESC.rattle ? (t - ESC.rattle) / (ESC.pop - ESC.rattle) : 0;
        const j = r > 0 ? Math.sin(t * 2.1) * 2 * r : 0;
        softGlow(mx, my - 4, 60 * (0.6 + r * 0.4), 22, "140,255,120", 0.45 * r);
        put("tapa-alcantarilla", 92, 92, mx + j, my - 1 - Math.abs(j), { sy: 0.34, rot: j * 0.02 });
      } else {
        const fl = Math.min(lu, 50), x = mx + fl * 2.4, y = my - (9 * fl - 0.18 * fl * fl);
        const land = lu >= 50 ? Math.max(0, Math.sin(((lu - 50) / 14) * Math.PI) * (lu < 64 ? 6 : 0)) : 0;
        if (lu < 50) put("tapa-alcantarilla", 92, 92, x, y, { rot: lu * 0.25, sy: Math.max(0.15, Math.abs(Math.cos(lu * 0.21))) });
        else put("tapa-alcantarilla", 92, 92, x, y + 4 - land, { sy: 0.34 });
        // the bang: green mist bursting out of the hole
        if (lu < 30) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < 8; i++) {
            const a = -Math.PI * (0.15 + 0.7 * hash(i + 40)), d = lu * (1.5 + hash(i + 50) * 2);
            const px = mx + Math.cos(a) * d * 1.6, py = my + Math.sin(a) * d, pr = 8 + lu * 0.8;
            g.circle(px, py, pr, g.rad(px, py, 0, pr, [`rgba(160,255,140,${0.35 * (1 - lu / 30)})`, "rgba(160,255,140,0)"]));
          }
          ctx.restore();
        }
      }
      // the guard robot peeking out after it's gone
      guardPeek(t > 140 ? ((t - 140) % 320) / 110 : 0, mx, my, 1);
      // the slime: squeezing out, in the air, splat, growing, then free
      const SK = 2;
      if (t >= ESC.pop && t < ESC.out) {
        const e = (t - ESC.pop) / (ESC.out - ESC.pop);
        ctx.save();
        ctx.beginPath();
        ctx.rect(mx - 60, 0, 120, my + 2);
        ctx.clip();
        put("slime-sale1", 52 * SK, 64 * SK, mx, my + 60 - e * 66 - 26 * SK + 6, { sx: 0.8 + 0.2 * e });
        ctx.restore();
      } else if (t >= ESC.out && t < ESC.land) {
        const e = (t - ESC.out) / (ESC.land - ESC.out);
        put("slime-sale2", 52 * SK, 64 * SK, U.lerp(mx, sx0, e), my - 34 - Math.sin(e * Math.PI) * 70 + e * 20, { rot: -0.4 * Math.sin(e * Math.PI) });
      } else if (t >= ESC.land && t < ESC.grow) {
        const e = (t - ESC.land) / (ESC.grow - ESC.land);
        put("slime-sale3", 52 * SK, 64 * SK, sx0, gy - 26 * SK, { sx: 1 + 0.15 * Math.sin(e * Math.PI), sy: 1 - 0.15 * Math.sin(e * Math.PI) });
      } else if (t >= ESC.grow) {
        // grows with a wobble, then hops: stretched in the air, squashed on landing
        const ge = Math.min(1, (t - ESC.grow) / (ESC.free - ESC.grow));
        const grow = 2 + 0.4 * (1 - Math.cos(ge * Math.PI) * Math.exp(-ge * 2) * (ge < 1 ? 1 : 0)) + (ge < 1 ? Math.sin(ge * 14) * 0.18 * (1 - ge) : 0);
        const kk = ge < 1 ? grow : 2.4;
        let lift = 0, sx = 1, sy = 1, cyc = 0, n = 0;
        if (ge >= 1) {
          const ph = t - ESC.free;
          n = Math.floor(ph / 46);
          cyc = (ph % 46) / 46;
          if (cyc < 0.7) {
            const u = cyc / 0.7;
            lift = Math.sin(u * Math.PI) * 30;
            const e = 1 - Math.sin(u * Math.PI);
            sx = 1 - 0.08 * e;
            sy = 1 + 0.1 * e;
          } else {
            const q = Math.sin(((cyc - 0.7) / 0.3) * Math.PI);
            sx = 1 + 0.2 * q;
            sy = 1 - 0.18 * q;
          }
        }
        const x = sx0 + (ge >= 1 ? Math.sin((t - ESC.free) * 0.013) * W * 0.06 : 0);
        const img = art(lift > 6 ? "slime-feliz2" : "slime-feliz1", Math.round(52 * kk), Math.round(52 * kk));
        // the glow it casts on the grass
        softGlow(x, gy + 6, 34 * kk, 12, "120,255,140", 0.3 - lift * 0.004);
        g.shadow(x, gy + 10, 38 * kk * 0.5 * (1 - lift / 120), 6, 0.35);
        if (img) g.sprite(img, x, gy + 10 - lift - (img.lh * sy) / 2 + img.lh * 0.06, { sx, sy });
        // the sparkle burst as it grows
        if (ge < 1) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2, d = 30 + ge * 60;
            g.circle(x + Math.cos(a) * d, gy - 50 + Math.sin(a) * d * 0.7, 3 * (1 - ge) + 1, `rgba(200,255,180,${1 - ge})`);
          }
          ctx.restore();
        }
        // droplets thrown off at each landing, glowing as they fall
        if (ge >= 1) {
          const ph = (t - ESC.free) % 46 - 32;
          if (ph >= 0 || n > 0) {
            const q = ph >= 0 ? ph : ph + 46;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            for (let i = 0; i < 4; i++) {
              const dir = i % 2 ? 1 : -1, sp = 1.6 + hash(n * 4 + i) * 1.8;
              const dx = dir * sp * q * 1.2, dy = -sp * 3 * q + 0.22 * q * q;
              const yy = Math.min(gy + 8, gy - 14 + dy), al = Math.max(0, 1 - q / 46);
              g.circle(x + dx, yy, 6, g.rad(x + dx, yy, 0, 6, [`rgba(180,255,160,${0.7 * al})`, "rgba(120,255,140,0)"]));
              g.circle(x + dx, yy, 2, `rgba(220,255,210,${al})`);
            }
            ctx.restore();
          }
        }
      }
      // the near rim of the hole over whatever is coming out of it
      put("alcantarilla-frente", 100, 40, mx, my);
      frontGrass(W, H, 1);
    }

    return {
      update,
      draw,
      ending,
      victory,
      get song() {
        return song;
      },
      // test hook: lets automated tests set up situations
      intro: () => !!st.intro,
      _peek: () => ({ st, pac, ghosts, open, get decoy() { return decoy; }, get fruit() { return fruit; }, get dots() { return dots; } }),
    };
  }

  Retro.register({
    id: "slime",
    art: "slime",
    title: "SLIME",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#b8ff8a", sad: ["TE ATRAPARON", "Los robots te devolvieron al frasco"], record: ["¡SLIME LEGENDARIO!", "Te atraparon, pero nadie juntó tantas gotitas"], win: "Escapaste del laboratorio: ¡libre al fin!" },
    hardcore: Retro.hardcoreDef("slime"),
    desc: "Escapá del laboratorio comiéndote todo",
    color: "#7dff4a",
    // the loading screen: the slime bouncing along the bar
    runner: { frames: ["slime-slime-lado1", "slime-slime-lado2", "slime-slime-lado3", "slime-slime-lado4"], w: 54, h: 54, fps: 8, dy: 2 },
    music,
    levels: MAPS.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js),
    // the code-drawn one below while it isn't loaded
    iconArt: "slime-icono",
    icon(c, w, h) {
      const ill = g.asset("slime-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        c.drawImage(ill, (w - 160 * k) / 2, (h - 64 * k) / 2, 160 * k, 64 * k);
        return;
      }
      const th = THEMES[0];
      c.fillStyle = g.lin(0, 0, 0, h, th.floor, c);
      c.fillRect(0, 0, w, h);
      const bar = (x, y, bw, bh) => {
        g.rrect(x, y, bw, bh, 7, th.edge, null, 0, c);
        g.rrect(x + 2.5, y + 2.5, bw - 5, bh - 5, 5, th.fill[1], null, 0, c);
      };
      bar(-10, h * 0.12, w * 0.45, 16);
      bar(w * 0.62, h * 0.12, w * 0.5, 16);
      bar(-10, h - 22, w + 20, 30);
      const drop = dropSprite(th.dot, 0);
      for (let x = w * 0.5; x < w * 0.86; x += 14) c.drawImage(drop, x - 4, h * 0.55 - 4.5, 8, 9);
      c.drawImage(tubeSprite(2), w * 0.92 - 8, h * 0.55 - 11, 16, 22);
      drawSlime(c, w * 0.36, h * 0.55, 15, "right", 0.7, 10, { moving: true });
      const rb = robotArt(0, "normal", 0, "right") || robotSprite(0, "normal", 0);
      c.drawImage(rb, w * 0.08 - 16, h * 0.55 - 16, 32, 32);
    },
  });
})();
