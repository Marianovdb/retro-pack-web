// DINAMITA — a miner drops dynamite in dark mine galleries, clears the
// monsters and finds the exit. The helmet lamp only lights a cone ahead.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;
  const COLS = 15, ROWS = 13, T = 26;
  const FW = COLS * T, FH = ROWS * T;
  const FY = (H - FH) / 2;
  const FUSE = 150, FLAME = 34;

  // "Beneath the Crystal Arch" (up to 2:52.6, without its fade-out): a recorded track, looped by the engine
  const music = { file: "music/darkcave.mp3" };

  // the mine, deeper and darker zone by zone; dark = how black the unlit field is
  const THEMES = [
    { a: "#8e6e4c", b: "#866744", hard: ["#a89a8c", "#5e544c"], soft: ["#dca060", "#8e5628"], edge: "#3a2a1c", dark: 0.5 }, // entrada
    { a: "#6a6258", b: "#625a50", hard: ["#8a8a96", "#40404c"], soft: ["#5a5a6a", "#1c1c26"], edge: "#24201c", dark: 0.65 }, // carbón
    { a: "#3c4a72", b: "#37446b", hard: ["#6a7286", "#262c3c"], soft: ["#a6f2ff", "#4a86d8"], edge: "#1c2440", dark: 0.78 }, // cristales
    { a: "#5a3632", b: "#52302c", hard: ["#7e5e58", "#3c2622"], soft: ["#ff9a4a", "#b03a1a"], edge: "#2a1210", dark: 0.87 }, // lava
    { a: "#4a5048", b: "#444a42", hard: ["#8a8a78", "#4a4a3c"], soft: ["#ece0c4", "#9a8a68"], edge: "#1e221c", dark: 0.93 }, // catacumbas
  ];
  const MAPS = Retro.LEVELS.darkcave;
  const ITEM_OF = { X: "door", b: "bomb", r: "fire", s: "speed", l: "light", c: "remote" };
  const ENEMY_OF = { g: "arana", d: "murcielago", f: "zombie", m: "momia" };
  const MAX_LIGHT = 5;

  // wander: chance of turning at each cell; eyes: where they glow in the
  // dark, relative to the sprite's centre
  const ENEMY = {
    arana: { speed: 0.03, pts: 100, color: "#b48ae8", dark: "#3a2458", wander: 0.12, eye: "#ff4a5a", eyes: [[-2.5, -6], [2.5, -6], [-5, -4], [5, -4]] },
    murcielago: { speed: 0.05, pts: 200, color: "#a08aa8", dark: "#3e2e46", wander: 0.35, eye: "#ffa030", eyes: [[-2.5, -2], [2.5, -2]], fly: true },
    zombie: { speed: 0.04, pts: 400, color: "#8ac46a", dark: "#3a6a2a", wander: 0.3, eye: "#b8ff5a", eyes: [[-3.5, -7], [3.5, -7]], chase: true },
    momia: { speed: 0.025, pts: 600, color: "#e8dcb8", dark: "#8a7a58", wander: 0.15, eye: "#ffb03a", eyes: [[-3, -6], [3, -6]], hp: 2 },
  };

  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  // ---------------------------------------------------------------- sprites
  // The illustrations (web/assets/darkcave, tools/art/darkcave.js) for the
  // mine, the miner, the monsters, the dynamite and the power-ups. Palettes
  // per zone for the rock, the floor, the debris and the fire. Every sprite falls back to the code-drawn one below.
  const art = (name, w, h, pal) => g.asset("darkcave/" + name, w, h, pal);
  const ZONE_ROCK = [["viga", "farol"], ["veta-oro", "viga"], ["hielo"], ["fisura"], ["nicho", "cadenas"]];
  const ZONE_DECO = [["rieles", "pico"], ["vagoneta", "pico"], ["charco"], ["huesos"], ["telarana", "vela", "huesos"]];
  // what gives off its own light in the dark
  const GLOWS = { fisura: [1, 0.4], nicho: [0.8, 0.45], vela: [0.9, 0.5] };
  // where the monsters' eyes glow, by view (relative to the sprite's centre)
  const EYES = {
    arana: { frente: [[-0.9, 3.2], [0.9, 3.2], [-2.05, 3.8], [2.05, 3.8]], lado: [[3.2, 0.9], [3.2, -0.9], [3.8, 2.05], [3.8, -2.05]], espalda: [] },
    murcielago: { frente: [[-1.3, -4], [1.3, -4]] },
    zombie: { frente: [[-0.95, -8.5], [0.95, -8.5]], lado: [[2.65, -8.5]], espalda: [] },
    momia: { frente: [[-0.9, -8.9], [0.9, -8.9]], lado: [[2.3, -8.9]], espalda: [] },
  };

  {
    const pals = (k) => Object.fromEntries(THEMES.map((th, i) => ["z" + i, k(th, i)]));
    const rock = pals((th) => ({ c1: th.hard[0], c2: mixHex(th.hard[0], th.hard[1]), c3: th.hard[1] }));
    const floor = pals((th) => ({ c1: th.a, c2: th.b }));
    const debris = pals((th) => ({ c1: th.soft[0], c2: th.soft[1] }));
    const fire = pals((th, i) => (i === 2 ? { c1: "#f0ffff", c2: "#7ad8ff", c3: "#2a6ad8" } : i === 3 ? { c1: "#ffe27a", c2: "#ff5a1a", c3: "#8a1006" } : { c1: "#fffbe8", c2: "#ffb02a", c3: "#d8300a" }));
    const ash = Object.fromEntries(Object.keys(ENEMY).map((k) => [k, { c1: ENEMY[k].dark }]));
    const P = {};
    for (let m = 0; m < 16; m++) P["roca-" + m] = rock;
    for (let v = 1; v <= 4; v++) P["piso" + v] = floor;
    for (let k = 1; k <= 3; k++) P["escombro" + k] = debris;
    for (let f = 1; f <= 4; f++) for (const part of ["centro", "brazo", "punta"]) P[`fuego-${part}${f}`] = fire;
    for (let f = 1; f <= 4; f++) P["ceniza" + f] = ash;
    Retro.assets.palettes.darkcave = P;
  }
  function mixHex(a, b) {
    const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    return "#" + h(a).map((v, i) => Math.round((v + h(b)[i]) / 2).toString(16).padStart(2, "0")).join("");
  }
  // the monster's illustration for its state and the way it faces
  function enemyArt(e, near) {
    const view = e.dir === "down" ? "frente" : e.dir === "up" ? "espalda" : "lado";
    const f = ((st0.t >> 3) % 4) + 1;
    let name;
    if (e.dying) return art("ceniza" + Math.min(4, 1 + Math.floor((1 - e.dying / 40) * 4)), 30, 32, e.type);
    if (e.type === "murcielago") name = near && (st0.t >> 5) % 3 === 0 ? "murcielago-chilla" : "murcielago-frente" + f;
    else if (e.type === "arana") name = near && view !== "espalda" ? "arana-alza" : `arana-${view}${f}`;
    else if (e.type === "zombie") name = near ? `zombie-alerta-${view}` : `zombie-${view}${f}`;
    else name = `momia-${e.hurt ? "herida-" : ""}${view}${f}`;
    return { img: art(name, 30, 32), view: e.type === "murcielago" ? "frente" : view };
  }
  const st0 = { t: 0 }; // the frame counter, for sprite helpers outside create()
  const CRUMBLE = 60; // burnt by a blast: charred until dying gets here, then crumbles
  function hardTile(th) {
    return g.cached("din-hard" + th, T, T, (c) => {
      const t = THEMES[th];
      g.rrect(1, 2, T - 2, T - 2, 7, "rgba(0,0,0,0.25)", null, 0, c);
      g.rrect(1, 1, T - 2, T - 3, 7, g.lin(0, 0, T, T, t.hard, c), null, 0, c);
      g.rrect(4, 3.5, T - 12, 5, 2.5, "rgba(255,255,255,0.3)", null, 0, c);
      // rough rock: a crack and a couple of pits
      c.strokeStyle = "rgba(0,0,0,0.25)";
      c.lineWidth = 1.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(T - 7, 6);
      c.lineTo(T - 10, 11);
      c.lineTo(T - 7, 15);
      c.stroke();
      g.circle(7, T - 8, 1.8, "rgba(0,0,0,0.2)", null, 0, c);
      g.circle(T - 9, T - 6, 1.3, "rgba(0,0,0,0.2)", null, 0, c);
    });
  }
  // breakable blocks: a timber crate, a lump of coal, crystals, a cracked
  // stone with embers inside, an ossuary brick with a skull
  function softTile(th) {
    return g.cached("din-soft" + th, T, T, (c) => {
      const t = THEMES[th];
      g.rrect(1.5, 2.5, T - 3, T - 3, 6, "rgba(0,0,0,0.22)", null, 0, c);
      g.rrect(1.5, 1.5, T - 3, T - 4, th === 1 ? 9 : 6, g.lin(0, 0, 0, T, t.soft, c), null, 0, c);
      c.lineCap = "round";
      c.lineJoin = "round";
      const line = (col, w, pts) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      if (th === 0) {
        for (const x of [9, 17]) line("rgba(60,30,10,0.35)", 1.4, [[x, 3], [x, T - 4]]);
        line("rgba(60,30,10,0.45)", 2.2, [[4, T - 5], [T - 4, 4]]);
        for (const [x, y] of [[4.5, 4.5], [T - 4.5, 4.5], [4.5, T - 5.5], [T - 4.5, T - 5.5]]) g.circle(x, y, 1, "#5a3818", null, 0, c);
      } else if (th === 1) {
        c.fillStyle = "rgba(255,255,255,0.12)";
        c.beginPath();
        c.moveTo(5, 9);
        c.lineTo(11, 4);
        c.lineTo(15, 10);
        c.closePath();
        c.fill();
        line("rgba(0,0,0,0.35)", 1.2, [[11, 4], [15, 10], [T - 5, 13], [13, T - 6]]);
        g.circle(8, T - 8, 1.4, "#ffd23f", null, 0, c);
        g.circle(T - 7, 7, 1, "#ffd23f", null, 0, c);
      } else if (th === 2) {
        c.fillStyle = "rgba(255,255,255,0.35)";
        for (const [x, w, h] of [[6, 4, 12], [12, 5, 16], [18, 4, 10]]) {
          c.beginPath();
          c.moveTo(x, T - 5);
          c.lineTo(x + w / 2, T - 5 - h);
          c.lineTo(x + w, T - 5);
          c.closePath();
          c.fill();
        }
        line("rgba(30,60,140,0.35)", 1, [[4, 9], [T - 4, 15]]);
      } else if (th === 3) {
        line("rgba(0,0,0,0.25)", 1.6, [[4, T / 2 - 0.5], [T - 4, T / 2 - 0.5]]);
        line("#ffe14a", 1.2, [[7, 5], [10, 9], [8, T / 2 - 1]]);
        line("#ffe14a", 1.2, [[T - 8, T / 2 + 1], [T - 11, T - 8], [T - 7, T - 5]]);
      } else {
        line("rgba(80,60,30,0.3)", 1.4, [[4, 7], [T - 4, 7]]);
        line("rgba(80,60,30,0.3)", 1.4, [[4, T - 7], [T - 4, T - 7]]);
        g.circle(T / 2, T / 2 - 1, 4.2, "#fffaf0", null, 0, c);
        g.rrect(T / 2 - 2.5, T / 2 + 1.5, 5, 3, 1, "#fffaf0", null, 0, c);
        g.circle(T / 2 - 1.6, T / 2 - 1, 1.1, "#3a2a1a", null, 0, c);
        g.circle(T / 2 + 1.6, T / 2 - 1, 1.1, "#3a2a1a", null, 0, c);
      }
      g.rrect(4, 3.5, 8, 3.5, 1.75, "rgba(255,255,255,0.35)", null, 0, c);
    });
  }
  // the miner's illustration (tools/art/darkcave.js): the view for where he
  // faces, 4 walking frames, crouched while laying dynamite (lay), or an
  // ending's mood; flip it when he faces left. null without the art
  function minerArt(dir, frame, mood, k, lay) {
    k = k || 1;
    const view = dir === "down" ? "frente" : dir === "up" ? "espalda" : "lado";
    const name = mood ? { sad: "triste", gold: "oro", cheer: "festejo" }[mood] + ((frame % 2) + 1) : lay ? "pone-" + view : view + ((frame % 4) + 1);
    return art("minero-" + name, 30 * k, 34 * k);
  }
  const miner = (dir, frame, mood, k, lay) => minerArt(dir, frame, mood, k, lay) || playerSprite(dir, frame % 2, mood, k);
  // the code-drawn miner, while the art loads: red helmet with a brass lamp, bushy eyebrows and moustache,
  // a blue kerchief, plaid sleeves, patched overalls with a belt, and the
  // pickaxe slung on his back. mood (for the endings, facing down): "sad"
  // (lamp out, brows up, a tear), "gold" (a nugget held up) or "cheer"
  // (both arms up); k draws him k times bigger, still sharp
  function playerSprite(dir, frame, mood, k) {
    k = k || 1;
    return g.cached(`din-pl-${dir}-${frame}-${mood || ""}-${k}`, 30 * k, 34 * k, (c) => {
      c.scale(k, k);
      const cx = 15, cy = 17;
      const up = mood === "cheer" ? [-1, 1] : mood === "gold" ? [1] : [];
      const vx = dir === "left" ? -1 : dir === "right" ? 1 : 0;
      const back = dir === "up";
      c.lineCap = "round";
      c.lineJoin = "round";
      const line = (col, w, pts) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      // the pickaxe: across the back from behind, peeking over a shoulder otherwise
      const ps = back ? 1 : vx ? -vx : -1;
      const hx = back ? cx + 7 : cx + ps * 9, hy = back ? cy - 2 : cy - 9;
      line("#5a3414", 2.8, [[cx - ps * 6, cy + 10], [hx, hy]]);
      line("#a8743a", 1.4, [[cx - ps * 6, cy + 10], [hx, hy]]);
      c.strokeStyle = "#9aa0b0";
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(hx - ps * 5, hy - 2);
      c.quadraticCurveTo(hx, hy - 3.5, hx + ps * 4.5, hy + 2.5);
      c.stroke();
      line("rgba(255,255,255,0.55)", 0.9, [[hx - ps * 4, hy - 2.4], [hx, hy - 2.6]]);
      // boots with a sole and a shine on the toe
      for (const [sx, up] of [[-5, frame ? -1 : 0], [5, frame ? 0 : -1]]) {
        const bx = cx + sx + vx, by = cy + 12 + up;
        g.ellipse(bx, by, 4.6, 3.1, "#4a2c16", c);
        g.rrect(bx - 4.6, by + 0.9, 9.2, 1.8, 0.9, "#1e120a", null, 0, c);
        if (!back) g.circle(bx - 1.6 + vx * 1.5, by - 1.2, 1.1, "rgba(255,230,200,0.35)", null, 0, c);
      }
      // plaid sleeves (the raised arms come later, over the body)
      for (const sx of [-1, 1]) {
        if (up.includes(sx)) continue;
        const ax = cx + sx * 8, ay = cy + 1.5 + sx * frame * 0.5 + (mood === "sad" ? 1.5 : 0);
        g.ellipse(ax, ay, 3, 4, "#d8462a", c);
        line("rgba(80,10,10,0.45)", 0.8, [[ax - 2.4, ay - 0.5], [ax + 2.4, ay - 0.5]]);
        line("rgba(80,10,10,0.45)", 0.8, [[ax - sx * 0.4, ay - 3.6], [ax - sx * 0.4, ay + 3.4]]);
      }
      // overalls
      c.beginPath();
      c.ellipse(cx, cy + 5, 8.5, 7.5, 0, 0, Math.PI * 2);
      c.fillStyle = g.lin(0, cy - 2, 0, cy + 12, ["#b07e44", "#6e4a22"], c);
      c.fill();
      const ox = vx * 2;
      if (back) {
        // crossed straps, the lamp battery on the belt and its cable
        line("#5a3a1a", 1.8, [[cx - 6, cy - 1], [cx + 4, cy + 7]]);
        line("#5a3a1a", 1.8, [[cx + 6, cy - 1], [cx - 4, cy + 7]]);
        g.rrect(cx - 8, cy + 7, 16, 2.4, 1, "#3a2414", null, 0, c);
        g.rrect(cx - 3.5, cy + 5, 7, 5.5, 1.4, "#3a3e4c", "#1a1c24", 0.8, c);
        line("#1a1c24", 1, [[cx, cy + 5], [cx + 1.5, cy], [cx - 0.5, cy - 4]]);
      } else {
        // plaid shirt under the bib, the straps with brass buttons
        g.rrect(cx - 5 + ox, cy - 1.5, 10, 5, 2, "#d8462a", null, 0, c);
        line("rgba(80,10,10,0.4)", 0.7, [[cx - 5 + ox, cy + 1], [cx + 5 + ox, cy + 1]]);
        g.rrect(cx - 4 + ox, cy + 1.5, 8, 6.5, 1.5, "#9a6a34", null, 0, c);
        for (const sx of [-1, 1]) {
          line("#7a5026", 1.6, [[cx + sx * 4.2 + ox, cy + 2], [cx + sx * 5.5 + ox * 0.5, cy - 2]]);
          g.circle(cx + sx * 3.4 + ox, cy + 2.6, 1, "#ffd23f", "#8a5a10", 0.5, c);
        }
        // a stitched pocket, the belt and its buckle
        c.setLineDash([0.9, 0.9]);
        g.rrect(cx - 2.4 + ox, cy + 3.6, 4.8, 3, 0.8, null, "rgba(255,220,160,0.55)", 0.6, c);
        c.setLineDash([]);
        g.rrect(cx - 8.2, cy + 8, 16.4, 2.2, 1, "#3a2414", null, 0, c);
        g.rrect(cx - 1.6 + ox, cy + 7.7, 3.2, 2.8, 0.6, null, "#ffd23f", 0.8, c);
        // a patch on one knee
        g.rrect(cx + 1.8 - ox, cy + 10, 3.6, 2.2, 0.5, "#c89858", null, 0, c);
      }
      // gloves with cuffs
      for (const sx of [-1, 1]) {
        if (up.includes(sx)) continue;
        const gx = cx + sx * (mood === "sad" ? 8.4 : 9), gy = cy + 4.5 + (mood === "sad" ? 3 : (frame ? 1 : -1) * sx);
        g.rrect(gx - 2.6, gy - 3.6, 5.2, 1.8, 0.8, "#c88a3a", null, 0, c);
        g.circle(gx, gy, 2.9, "#e8b060", null, 0, c);
        g.circle(gx - 0.9, gy - 0.9, 0.9, "rgba(255,255,255,0.35)", null, 0, c);
      }
      // kerchief knotted at the neck
      if (!back) {
        c.fillStyle = "#3a7ad8";
        c.beginPath();
        c.moveTo(cx - 5.5 + ox, cy + 2);
        c.lineTo(cx + 5.5 + ox, cy + 2);
        c.lineTo(cx + ox, cy + 6);
        c.closePath();
        c.fill();
        for (const [dx, dy] of [[-2.5, 3], [2.5, 3], [0, 4.6]]) g.circle(cx + dx + ox, cy + dy, 0.55, "#e8f0ff", null, 0, c);
      }
      // ears and head
      const skin = "#ffd2b0";
      if (back) for (const sx of [-1, 1]) g.circle(cx + sx * 8.2, cy - 3.5, 2, skin, null, 0, c);
      else if (vx) g.circle(cx - vx * 4.5, cy - 3.5, 2, skin, "#e8a888", 0.6, c);
      else for (const sx of [-1, 1]) g.circle(cx + sx * 8.2, cy - 3.5, 2, skin, "#e8a888", 0.6, c);
      g.circle(cx, cy - 4, 8.5, back ? "#6a3a1a" : skin, null, 0, c);
      if (back) {
        // a few locks of hair
        for (const sx of [-4, 0, 4]) line("rgba(30,15,5,0.45)", 0.8, [[cx + sx, cy - 3], [cx + sx * 1.1, cy + 3]]);
      } else {
        const ex = vx * 3;
        // rosy cheeks and a smudge of soot
        for (const sx of [-1, 1]) g.ellipse(cx + sx * 5 + ex * 0.6, cy - 0.8, 1.9, 1.2, "rgba(255,110,90,0.35)", c);
        g.ellipse(cx - 5 + ex * 0.6, cy + 0.4, 1.3, 0.8, "rgba(70,45,30,0.3)", c);
        // eyes with whites and a glint, under bushy eyebrows
        for (const sx of [-1, 1]) {
          const x = cx + sx * 3 + ex;
          g.ellipse(x, cy - 3, 1.5, 1.8, "#fff", c);
          g.circle(x + vx * 0.5, cy - 2.8, 1.05, "#2a1a10", null, 0, c);
          g.circle(x + vx * 0.5 - 0.4, cy - 3.3, 0.4, "#fff", null, 0, c);
          if (mood === "sad") line("#5a2e12", 1.3, [[x - sx * 1.8, cy - 6.2], [x + sx * 1.8, cy - 4.7]]);
          else line("#5a2e12", 1.3, [[x - 1.8, cy - 5.2 + sx * 0.3], [x + 1.8, cy - 5.2 - sx * 0.3]]);
        }
        // big nose
        g.circle(cx + ex * 1.5, cy - 0.9, 1.9, "#f6a888", null, 0, c);
        g.circle(cx + ex * 1.5 - 0.6, cy - 1.5, 0.6, "rgba(255,255,255,0.5)", null, 0, c);
        // bushy moustache over a little smile (a frown when sad, wide open
        // when he cheers)
        if (mood === "sad") line("#8a3a2a", 0.8, [[cx - 1.6 + ex, cy + 3.8], [cx + ex, cy + 3], [cx + 1.6 + ex, cy + 3.8]]);
        else if (mood) g.ellipse(cx + ex, cy + 3.6, 2.2, 1.6, "#5a1a10", c);
        else line("#8a3a2a", 0.8, [[cx - 1.5 + ex, cy + 3], [cx + ex, cy + 3.5], [cx + 1.5 + ex, cy + 3]]);
        c.fillStyle = "#6a3a1a";
        c.beginPath();
        c.ellipse(cx - 2.6 + ex, cy + 1.3, 3.4, 1.9, -0.25, 0, Math.PI * 2);
        c.ellipse(cx + 2.6 + ex, cy + 1.3, 3.4, 1.9, 0.25, 0, Math.PI * 2);
        c.fill();
        line("rgba(255,200,150,0.35)", 0.6, [[cx - 4.5 + ex, cy + 0.9], [cx - 1.5 + ex, cy + 0.5]]);
        line("rgba(255,200,150,0.35)", 0.6, [[cx + 1.5 + ex, cy + 0.5], [cx + 4.5 + ex, cy + 0.9]]);
        // a tear rolling down
        if (mood === "sad") {
          const ty = cy - 1.2 + frame * 1.6;
          c.fillStyle = g.rad(cx + 3.6, ty, 0.2, 1.4, ["#ffffff", "#8ad0ff", "#3a8ad8"], c);
          c.beginPath();
          c.moveTo(cx + 3.6, ty - 1.6);
          c.quadraticCurveTo(cx + 4.8, ty + 0.4, cx + 3.6, ty + 0.9);
          c.quadraticCurveTo(cx + 2.4, ty + 0.4, cx + 3.6, ty - 1.6);
          c.fill();
        }
      }
      // helmet: a dome with a ridge, the brim and a shine
      c.beginPath();
      c.arc(cx, cy - 7.5, 9.5, Math.PI, 0);
      c.closePath();
      c.fillStyle = g.rad(cx - 3, cy - 13.5, 1, 12, ["#ffb08a", "#e8401a", "#9a2410"], c);
      c.fill();
      g.rrect(cx - 1.4 - vx * 2, cy - 16.8, 2.8, 9, 1.4, "rgba(150,30,10,0.55)", null, 0, c);
      g.rrect(cx - 10.5, cy - 8.5, 21, 3, 1.5, "#b8300f", null, 0, c);
      g.rrect(cx - 10, cy - 6.5, 20, 1, 0.5, "rgba(60,10,0,0.4)", null, 0, c);
      g.ellipse(cx - 4.5, cy - 13.5, 2.6, 1.3, "rgba(255,255,255,0.4)", c);
      if (!back) {
        // the lamp: a bracket, a brass rim and a bright lens
        const lx = cx + vx * 6.5;
        g.rrect(lx - 1.6, cy - 9, 3.2, 3, 0.8, "#5a5a6a", null, 0, c);
        if (mood !== "sad") g.circle(lx, cy - 11.5, 4.8, "rgba(255,240,150,0.35)", null, 0, c);
        g.circle(lx, cy - 11.5, 3.2, "#c8962a", "#6a4a10", 0.6, c);
        // out of oil when he's sad: a cold grey glass
        c.fillStyle = g.rad(lx - 0.6, cy - 12.1, 0.3, 2.3, mood === "sad" ? ["#c8ccd8", "#7a7e8c", "#4a4e5a"] : ["#ffffff", "#fff6b0", "#ffd24a"], c);
        c.beginPath();
        c.arc(lx, cy - 11.5, 2.2, 0, Math.PI * 2);
        c.fill();
      } else {
        // the back of the lamp, where the cable comes out
        g.rrect(cx - 2, cy - 9, 4, 3, 1, "#5a5a6a", null, 0, c);
      }
      // raised arms: plaid sleeves up past the helmet, a glove at the top
      // (with the gold nugget, shining, when he shows it off)
      for (const sx of up) {
        const sh = [cx + sx * 7.5, cy + 1], gx = cx + sx * (11 + frame * 0.6), gy = cy - 10 - frame;
        line("#8a2412", 4.6, [sh, [gx, gy + 2]]);
        line("#d8462a", 3.4, [sh, [gx, gy + 2]]);
        line("rgba(80,10,10,0.45)", 0.8, [[sh[0] + sx * 0.8, sh[1] - 4], [gx - sx * 0.2, gy + 4]]);
        g.rrect(gx - 2.6, gy + 1.4, 5.2, 1.8, 0.8, "#c88a3a", null, 0, c);
        g.circle(gx, gy, 2.9, "#e8b060", null, 0, c);
        g.circle(gx - 0.9, gy - 0.9, 0.9, "rgba(255,255,255,0.35)", null, 0, c);
        if (mood === "gold") {
          const nx = gx - 0.5, ny = gy - 3.2;
          g.circle(nx, ny, 6, "rgba(255,220,90,0.35)", null, 0, c);
          c.fillStyle = g.rad(nx - 1.2, ny - 1.2, 0.3, 3.6, ["#fff8c0", "#ffd23f", "#b07a10"], c);
          c.strokeStyle = "#7a5008";
          c.lineWidth = 0.6;
          c.beginPath();
          [[-3, 0.6], [-1.8, -2.4], [0.8, -2.8], [3, -1], [2.6, 1.8], [-0.4, 2.6]].forEach(([x, y], i) => (i ? c.lineTo(nx + x, ny + y) : c.moveTo(nx + x, ny + y)));
          c.closePath();
          c.fill();
          c.stroke();
          g.circle(nx - 1, ny - 1.2, 0.8, "#ffffff", null, 0, c);
          // a glint that turns with the frames
          line("rgba(255,255,255,0.9)", 0.5, [[nx + 2.4, ny - 4.4 + frame], [nx + 2.4, ny - 2.2 + frame]]);
          line("rgba(255,255,255,0.9)", 0.5, [[nx + 1.3, ny - 3.3 + frame], [nx + 3.5, ny - 3.3 + frame]]);
        }
      }
    });
  }
  // sprite centre is (15, 16): ENEMY[type].eyes are offsets from there
  function enemySprite(type, frame, hurt) {
    return g.cached(`din-en-${type}-${frame}-${hurt ? 1 : 0}`, 30, 32, (c) => {
      const E = ENEMY[type];
      const cx = 15;
      c.lineCap = "round";
      c.lineJoin = "round";
      const line = (col, w, pts) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      const eyes = (r) => {
        for (const [dx, dy] of E.eyes) {
          g.circle(cx + dx, 16 + dy, r + 0.8, "rgba(0,0,0,0.5)", null, 0, c);
          g.circle(cx + dx, 16 + dy, r, E.eye, null, 0, c);
        }
      };
      if (type === "arana") {
        // eight jointed legs, alternating step
        for (const sx of [-1, 1])
          for (let k = 0; k < 4; k++) {
            const st = (k + (sx > 0 ? 1 : 0) + frame) % 2 ? 1.5 : -1.5;
            const y0 = 13 + k * 2.5, y1 = 7 + k * 5.5 + st;
            line(E.dark, 2, [[cx + sx * 4, y0], [cx + sx * 10, y0 - 4 + k], [cx + sx * 13, y1]]);
          }
        g.ellipse(cx, 21, 8, 7.5, g.rad(cx - 3, 17, 1, 10, [E.color, "#6a4a9a", E.dark], c), null, 0, c);
        c.fillStyle = "#ff3a4a";
        c.beginPath();
        c.moveTo(cx - 2.5, 18);
        c.lineTo(cx + 2.5, 18);
        c.lineTo(cx - 2.5, 24);
        c.lineTo(cx + 2.5, 24);
        c.closePath();
        c.fill();
        g.circle(cx, 11, 5.8, g.rad(cx - 2, 9, 1, 7, [E.color, E.dark], c), null, 0, c);
        line("#fff", 1.4, [[cx - 1.8, 15], [cx - 1.4, 17.5]]);
        line("#fff", 1.4, [[cx + 1.8, 15], [cx + 1.4, 17.5]]);
        eyes(1.3);
      } else if (type === "murcielago") {
        // wings up on one frame, down on the other
        const wy = frame ? 8 : -6;
        for (const sx of [-1, 1]) {
          c.beginPath();
          c.moveTo(cx + sx * 3, 13);
          c.lineTo(cx + sx * 13, 13 + wy * 0.6);
          c.lineTo(cx + sx * 14, 16 + wy);
          c.quadraticCurveTo(cx + sx * 11, 15 + wy * 0.6, cx + sx * 10, 18 + wy * 0.7);
          c.quadraticCurveTo(cx + sx * 7, 16 + wy * 0.4, cx + sx * 6, 19 + wy * 0.4);
          c.quadraticCurveTo(cx + sx * 5, 17, cx + sx * 3, 19);
          c.closePath();
          c.fillStyle = g.lin(0, 8, 0, 26, [E.color, E.dark], c);
          c.fill();
        }
        g.ellipse(cx, 18, 5, 6.5, E.dark, null, 0, c);
        for (const sx of [-1, 1]) {
          c.fillStyle = E.dark;
          c.beginPath();
          c.moveTo(cx + sx * 1.5, 11);
          c.lineTo(cx + sx * 4.5, 6.5);
          c.lineTo(cx + sx * 4.5, 12);
          c.fill();
        }
        g.circle(cx, 14, 4.6, g.rad(cx - 1.5, 12.5, 1, 6, [E.color, E.dark], c), null, 0, c);
        line("#fff", 1.2, [[cx - 1.4, 16.5], [cx - 1.2, 18.3]]);
        line("#fff", 1.2, [[cx + 1.4, 16.5], [cx + 1.2, 18.3]]);
        eyes(1.3);
      } else if (type === "zombie") {
        // shuffling legs, ragged shirt, arms reaching out
        const lf = frame ? 1.5 : -1.5;
        g.rrect(cx - 6, 24 + lf * 0.5, 4.5, 6, 2, "#3a3050", null, 0, c);
        g.rrect(cx + 1.5, 24 - lf * 0.5, 4.5, 6, 2, "#3a3050", null, 0, c);
        c.beginPath();
        c.moveTo(cx - 7.5, 15);
        c.lineTo(cx + 7.5, 15);
        c.lineTo(cx + 7.5, 25);
        for (let k = 0; k < 5; k++) c.lineTo(cx + 7.5 - (k + 0.5) * 3, 25 + (k % 2 ? 0 : 2));
        c.lineTo(cx - 7.5, 25);
        c.closePath();
        c.fillStyle = g.lin(0, 15, 0, 27, ["#7a8ab0", "#4a5478"], c);
        c.fill();
        line("rgba(30,30,50,0.5)", 1, [[cx + 2, 17], [cx + 4, 21]]);
        for (const sx of [-1, 1]) {
          const ay = 18 + (sx * lf > 0 ? -1.5 : 1);
          line(E.dark, 4.5, [[cx + sx * 6.5, 16.5], [cx + sx * 8, ay + 3]]);
          g.circle(cx + sx * 8, ay + 4, 2.8, E.color, null, 0, c);
        }
        g.circle(cx, 9, 7.5, g.rad(cx - 2.5, 6, 1, 9, ["#c8f0a8", E.color, E.dark], c), null, 0, c);
        for (const [x, y, r] of [[-4.5, 3.5, 2.6], [-1, 2, 2.4], [3, 2.6, 2.2], [5.5, 5, 1.6]]) g.circle(cx + x, y, r, "#2a3a1a", null, 0, c);
        line("#2a1a10", 1.4, [[cx - 3, 13], [cx + 3, 12.5]]);
        g.rrect(cx - 1.6, 12.3, 1.4, 1.6, 0.4, "#fffbe0", null, 0, c);
        line("#5a2a2a", 0.8, [[cx + 4, 4.5], [cx + 6, 8]]);
        eyes(1.6);
      } else {
        // the mummy; once hurt, bandages come loose and hang
        const sh = frame ? 1 : -1;
        g.rrect(cx - 6, 24, 5, 6, 2, E.dark, null, 0, c);
        g.rrect(cx + 1, 24, 5, 6, 2, E.dark, null, 0, c);
        g.rrect(cx - 7.5, 14, 15, 13, 5, g.lin(0, 14, 0, 27, [E.color, "#c8b88e"], c), null, 0, c);
        for (const sx of [-1, 1]) {
          line(E.dark, 5, [[cx + sx * 6.5, 16], [cx + sx * 9, 19 + sx * sh]]);
          line(E.color, 3.4, [[cx + sx * 6.5, 16], [cx + sx * 9, 19 + sx * sh]]);
        }
        g.circle(cx, 10, 7, g.rad(cx - 2.5, 7, 1, 9, ["#fffaf0", E.color, "#b8a87e"], c), null, 0, c);
        for (const [y, tilt] of [[6, 1], [13, -1], [17, 1], [21, -1], [25, 1]]) line("rgba(120,100,60,0.45)", 1, [[cx - 6.5, y - tilt], [cx + 6.5, y + tilt]]);
        g.rrect(cx - 6, 8.5, 12, 3.4, 1.7, "#2a2018", null, 0, c);
        if (hurt) {
          line(E.color, 2.2, [[cx + 6.5, 18], [cx + 10, 24 + sh], [cx + 9, 29]]);
          line(E.color, 2.2, [[cx - 5, 5], [cx - 10, 7 - sh], [cx - 12, 12]]);
          g.circle(cx + 3, 20, 1.6, "rgba(160,40,30,0.6)", null, 0, c);
          g.circle(cx - 4, 16, 1.2, "rgba(160,40,30,0.6)", null, 0, c);
        }
        eyes(1.4);
      }
    });
  }
  // a bundle of three dynamite sticks with a fuse, centred at (x, y)
  function dynamite(c, x, y, k) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    for (const dx of [-4, 4, 0]) {
      g.rrect(dx - 2.6, -6, 5.2, 12, 2, g.lin(dx - 2.6, 0, dx + 2.6, 0, ["#ff8a7a", "#d8242a", "#8a1014"], c), null, 0, c);
      g.rrect(dx - 2.6, -6, 5.2, 1.6, 0.8, "#f0d8b0", null, 0, c);
    }
    g.rrect(-7, -1.2, 14, 2.6, 1, "#2a1a10", null, 0, c);
    c.strokeStyle = "#c9a36a";
    c.lineWidth = 1.5;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, -6);
    c.quadraticCurveTo(1, -10, 4, -10);
    c.stroke();
    c.restore();
  }
  // a C4 charge with a receiver: no fuse, it goes off with the remote (B)
  function c4(c, x, y, k, led) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    g.rrect(-8, -5.5, 16, 11, 2, g.lin(0, -6, 0, 6, ["#b8b88a", "#7a7a52"], c), "#4a4a30", 1, c);
    g.rrect(-8, -1.5, 16, 3, 0.5, "#3a3a2a", null, 0, c);
    g.rrect(-4, -8.5, 8, 4, 1, "#2a2a32", null, 0, c);
    c.strokeStyle = "#ff4a3a";
    c.lineWidth = 1.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-3, -5.5);
    c.quadraticCurveTo(-6, -7, -5, -2);
    c.stroke();
    c.strokeStyle = "#4a8aff";
    c.beginPath();
    c.moveTo(3, -5.5);
    c.quadraticCurveTo(6, -7, 5, -2);
    c.stroke();
    c.strokeStyle = "#8a8a9a";
    c.beginPath();
    c.moveTo(2.5, -8.5);
    c.lineTo(5, -13);
    c.stroke();
    if (led) g.circle(-1.5, -6.5, 3, "rgba(255,40,40,0.4)", null, 0, c);
    g.circle(-1.5, -6.5, 1.2, led ? "#ff3a3a" : "#5a1a1a", null, 0, c);
    c.restore();
  }
  function itemSprite(kind) {
    const ill = art("mejora-" + kind, 24, 24);
    if (ill) return ill;
    return g.cached("din-item-" + kind, 24, 24, (c) => {
      const col = { bomb: "#ff6a6a", fire: "#ff8a3d", speed: "#48d690", light: "#ffd23f", remote: "#b06cff" }[kind];
      g.rrect(1, 2, 22, 22, 7, "rgba(0,0,0,0.25)", null, 0, c);
      g.rrect(1, 1, 22, 21, 7, g.lin(0, 0, 0, 22, ["#ffffff", col], c), "rgba(255,255,255,0.8)", 1.5, c);
      if (kind === "bomb") {
        dynamite(c, 12, 14, 1);
      } else if (kind === "remote") {
        // the detonator: a box with a big red button and an antenna
        c.strokeStyle = "#3a3a4a";
        c.lineWidth = 1.4;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(15, 9);
        c.lineTo(18, 3.5);
        c.stroke();
        g.circle(18, 3.5, 1.6, "#ff3a3a", null, 0, c);
        g.rrect(6, 8, 12, 12, 3, "#2a2a38", null, 0, c);
        g.circle(12, 13, 3.2, "#ff3a3a", null, 0, c);
        g.circle(11, 12, 1, "rgba(255,255,255,0.6)", null, 0, c);
        g.rrect(8.5, 17, 7, 1.6, 0.8, "#7a7a8a", null, 0, c);
      } else if (kind === "light") {
        // a miner's lamp shining
        c.strokeStyle = "#a86a00";
        c.lineWidth = 1.4;
        c.lineCap = "round";
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (k - 2) * 0.55;
          c.beginPath();
          c.moveTo(12 + Math.cos(a) * 6.5, 12 + Math.sin(a) * 6.5);
          c.lineTo(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9);
          c.stroke();
        }
        g.circle(12, 13, 5, "#5a5a6a", null, 0, c);
        g.circle(12, 13, 3.6, "#fffbe0", null, 0, c);
        g.rrect(7, 17, 10, 3, 1.5, "#e8401a", null, 0, c);
      } else if (kind === "fire") {
        c.beginPath();
        c.moveTo(12, 4);
        c.bezierCurveTo(18, 10, 18, 14, 17, 16);
        c.arc(12, 15, 5, 0.1, Math.PI - 0.1);
        c.bezierCurveTo(6, 12, 9, 9, 12, 4);
        c.fillStyle = "#ff5a1f";
        c.fill();
        g.circle(12, 15.5, 2.6, "#fff2a0", null, 0, c);
      } else {
        c.fillStyle = "#1f5e3c";
        for (const ox of [-3, 3]) {
          c.beginPath();
          c.moveTo(7 + ox, 6);
          c.lineTo(13 + ox, 11.5);
          c.lineTo(7 + ox, 17);
          c.lineTo(10 + ox, 11.5);
          c.closePath();
          c.fill();
        }
      }
    });
  }

  // ---------------------------------------------------------------- game
  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = {
      score: 0, lives: 3, level: api.level || 1, t: 0, loop: 0, mapIdx: 0,
      maxBombs: 1, range: 2, speed: 0.072, light: 0, lampA: Math.PI / 2,
      banner: 0, bannerText: "", clearT: 0, time: 0,
    };
    // starting further in gives the power-ups you'd have collected by then
    const boost = Math.floor((st.level - 1) / 5);
    st.maxBombs += boost;
    st.range += boost;
    st.light = Math.min(boost, MAX_LIGHT);
    // the remote control turns up from level 15 on: on that level and on every
    // later one until you find it (see buildLevel)
    st.remote = false;
    // or what you had when you last cleared the level before this one
    const UP_KEYS = ["maxBombs", "range", "speed", "light", "remote"];
    const saved = !(api.opts && api.opts.hardcore) && Retro.upgrades.get("darkcave", st.level);
    if (saved) for (const k of UP_KEYS) if (k in saved) st[k] = saved[k];
    // Hardcore: one run from level 1 with only the lives you keep (plus one
    // for clearing each zone); every lap of 20 is harder and multiplies the
    // points. Saved at the start of each level, wiped when you lose.
    const HC = !!(api.opts && api.opts.hardcore);
    const HC_SAVE = "darkcave.hcsave";
    const HC_KEYS = ["level", "score", "lives", "maxBombs", "range", "speed", "light", "remote"];
    if (HC) {
      const sv = Retro.store.get(HC_SAVE, null);
      Object.assign(st, { level: 1, maxBombs: 1, range: 2, light: 0, remote: false });
      if (sv) for (const k of HC_KEYS) st[k] = sv[k];
    }
    // hardcore: the points count double from the start, one more every lap
    const mult = () => (HC ? st.loop + 2 : 1);
    const addScore = (n) => (st.score += n * mult());
    let grid, items, bombs, explosions, flames, breaking, enemies, player, theme;
    // looks only: debris of broken blocks and the spots that glow by themselves
    let debris = [], lights = [];
    // the Muki (from level 10): out of the enemies, so it never keeps the door shut
    let muki = null;
    const REMOTE_FROM = 15;
    const MUKI_FROM = 10, MUKI_EAT = 24, MUKI_BOOM = 300, MUKI_BURP = 36, MUKI_PULSE = 60;

    const key = (c, r) => c + "," + r;
    const bombAt = (c, r) => bombs.find((b) => b.c === c && b.r === r);

    function free(c, r, ent) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || grid[r][c] !== 0) return false;
      const b = bombAt(c, r);
      return !b || (ent && ent.pass && ent.pass.has(b));
    }

    function buildLevel() {
      const idx = (st.level - 1) % MAPS.length;
      const def = MAPS[idx];
      st.loop = Math.floor((st.level - 1) / MAPS.length);
      st.mapIdx = idx;
      st.name = def.name;
      theme = def.theme % THEMES.length;
      api.reached(st.level);
      grid = [];
      items = new Map();
      enemies = [];
      let start = [1, 1];
      def.map.forEach((line, r) => {
        const row = [];
        [...line].forEach((ch, c) => {
          if (ch === "#") row.push(1);
          else if (ch === "+" || ITEM_OF[ch]) {
            row.push(2);
            if (ITEM_OF[ch]) items.set(key(c, r), { kind: ITEM_OF[ch], shown: false });
          } else {
            row.push(0);
            if (ch === "P") start = [c, r];
            if (ENEMY_OF[ch]) {
              const type = ENEMY_OF[ch];
              enemies.push({ type, x: c, y: r, tx: c, ty: r, dir: U.pick(Object.keys(DIRS)), dying: 0, frame: 0, hp: ENEMY[type].hp || 1, inv: 0, hurt: false });
            }
          }
        });
        grid.push(row);
      });
      // the C4: from level 15 on, while you don't have it, one block hides it
      // (level 15's own, or a random one well away from the start); once you
      // have it, the block it would hide is a plain one
      const remoteAt = [...items].find(([, it]) => it.kind === "remote");
      if (st.remote || st.level < REMOTE_FROM) {
        if (remoteAt) items.delete(remoteAt[0]);
      } else if (!remoteAt) {
        const spots = [];
        grid.forEach((row, r) => row.forEach((v, c) => {
          if (v === 2 && !items.has(key(c, r)) && Math.abs(c - start[0]) + Math.abs(r - start[1]) >= 6) spots.push(key(c, r));
        }));
        if (spots.length) items.set(U.pick(spots), { kind: "remote", shown: false });
      }
      // hardcore: the first lap is the normal game; from the second one,
      // half as many monsters again every lap (up to 2.5 times as many), of
      // the kinds the level already has, on free floor well away from the start
      if (HC && st.loop) {
        const spots = [];
        grid.forEach((row, r) => row.forEach((v, c) => {
          if (v === 0 && Math.abs(c - start[0]) + Math.abs(r - start[1]) >= 7 && !enemies.some((e) => e.x === c && e.y === r)) spots.push([c, r]);
        }));
        const kinds = enemies.map((e) => e.type);
        for (let n = Math.ceil((kinds.length * Math.min(st.loop, 3)) / 2); n > 0 && spots.length; n--) {
          const [c, r] = spots.splice(U.irnd(0, spots.length - 1), 1)[0];
          const type = U.pick(kinds);
          enemies.push({ type, x: c, y: r, tx: c, ty: r, dir: U.pick(Object.keys(DIRS)), dying: 0, frame: 0, hp: ENEMY[type].hp || 1, inv: 0, hurt: false });
        }
      }

      startAt = start;
      breaking = [];
      enterLevel();
    }

    // Into the level, at its start: when it's built, and again after losing
    // a life. Then the mine stays as it was (the broken rock, the power-ups
    // you took, the monsters you killed): only the dynamite and the fire go,
    // and the monsters standing at the way in step back so you aren't caught
    // there.
    let startAt = [1, 1];
    function enterLevel(again) {
      const start = startAt;
      for (const b of breaking) {
        grid[b.r][b.c] = 0;
        const it = items.get(key(b.c, b.r));
        if (it) it.shown = true;
      }
      breaking = [];
      bombs = [];
      explosions = [];
      flames = new Map();
      const near = (c, r) => Math.abs(c - start[0]) + Math.abs(r - start[1]) < 5;
      // (bare floor you can get to, digging if need be)
      const away = [], seen = new Set([key(...start)]), todo = [start];
      while (todo.length) {
        const [c, r] = todo.pop();
        if (grid[r][c] === 0 && !near(c, r) && !enemies.some((e) => e.x === c && e.y === r)) away.push([c, r]);
        for (const [dx, dy] of Object.values(DIRS)) {
          const nc = c + dx, nr = r + dy;
          if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || grid[nr][nc] === 1 || seen.has(key(nc, nr))) continue;
          seen.add(key(nc, nr));
          todo.push([nc, nr]);
        }
      }
      for (const e of enemies) {
        if (!again || !near(Math.round(e.x), Math.round(e.y)) || !away.length) continue;
        const [c, r] = away.splice(U.irnd(0, away.length - 1), 1)[0];
        Object.assign(e, { x: c, y: r, tx: c, ty: r });
      }
      player = { x: start[0], y: start[1], dir: "down", alive: true, dying: 0, pass: new Set(), walk: 0, last: null };
      muki = mukiSpawn(start);
      st.lampA = Math.PI / 2;
      st.time = 200 * 60;
      // the monsters stand still for a moment when you come in: time to look
      // around and move first
      st.calm = 75;
      st.banner = 100;
      st.bannerText = (HC ? "HARDCORE · " : "") + tr("NIVEL {n}", { n: st.level });
      st.bannerSubColor = null;
      st.bannerSub = mult() > 1 ? tr(st.name) + " · " + tr("puntos x{n}", { n: mult() }) : null;
      if (HC) Retro.store.set(HC_SAVE, Object.fromEntries(HC_KEYS.map((k) => [k, st[k]])));
    }
    buildLevel();
    // starting from level 1 opens with a how-to-play screen; A starts the game
    st.intro = st.level === 1 && !HC;
    // hardcore left mid-level: the mine as it was (the rock you broke, the
    // monsters you killed, the dynamite and the fire)
    api.persist({
      save: () => ({ st, grid, items, bombs, explosions, flames, breaking, enemies, player, theme, muki, startAt }),
      load: (s) => {
        Object.assign(st, s.st);
        ({ grid, items, bombs, explosions, flames, breaking, enemies, player, theme, muki, startAt } = s);
        debris = [];
        lights = [];
      },
    });

    // Grid movement with corner assist; positions are in tile units.
    function tryMove(e, dx, dy, sp) {
      if (dx) {
        const ry = Math.round(e.y);
        const off = ry - e.y;
        if (Math.abs(off) > 0.001) {
          if (free(Math.round(e.x) + dx, ry, e)) e.y += Math.sign(off) * Math.min(sp, Math.abs(off));
          else return false;
          return true;
        }
        const nx = e.x + dx * sp;
        const front = dx > 0 ? Math.ceil(nx) : Math.floor(nx);
        if (!free(front, ry, e)) {
          const snap = dx > 0 ? Math.floor(nx) : Math.ceil(nx);
          const moved = snap !== e.x;
          e.x = snap;
          return moved;
        }
        e.x = nx;
        return true;
      }
      const rx = Math.round(e.x);
      const off = rx - e.x;
      if (Math.abs(off) > 0.001) {
        if (free(rx, Math.round(e.y) + dy, e)) e.x += Math.sign(off) * Math.min(sp, Math.abs(off));
        else return false;
        return true;
      }
      const ny = e.y + dy * sp;
      const front = dy > 0 ? Math.ceil(ny) : Math.floor(ny);
      if (!free(rx, front, e)) {
        const snap = dy > 0 ? Math.floor(ny) : Math.ceil(ny);
        const moved = snap !== e.y;
        e.y = snap;
        return moved;
      }
      e.y = ny;
      return true;
    }

    function explode(b) {
      bombs.splice(bombs.indexOf(b), 1);
      api.sfx("boom");
      const ex = { c: b.c, r: b.r, arms: {}, t: FLAME, seed: Math.random() * 100 };
      const bx = (b.c + 0.5) * T, by = (b.r + 0.5) * T;
      parts.burst(bx, by, 16, ["#fff6c0", "#ffd23f", "#ff8a3d"], { speed: 4.5, min: 1.5, life: 28, r: 2.2, rmin: 0.8, gravity: 0.12, drag: 0.96, up: 1 });
      flames.set(key(b.c, b.r), FLAME);
      for (const [name, [dx, dy]] of Object.entries(DIRS)) {
        let n = 0;
        for (let i = 1; i <= st.range; i++) {
          const c = b.c + dx * i, r = b.r + dy * i;
          const cell = grid[r][c];
          if (cell === 1) break;
          if (cell === 2) {
            if (!breaking.find((k) => k.c === c && k.r === r)) {
              breaking.push({ c, r, t: 24 });
              for (let k = 0; k < 4; k++) debris.push({ x: (c + 0.5) * T, y: (r + 0.5) * T, vx: U.rnd(-1.6, 1.6), vy: U.rnd(-2.6, -0.8), rot: 0, vr: U.rnd(-0.25, 0.25), n: (k % 3) + 1, t: 36 });
              parts.burst((c + 0.5) * T, (r + 0.5) * T, 7, THEMES[theme].soft, { speed: 2.5, life: 30, r: 2.6, rmin: 1, gravity: 0.15, up: 1 });
            }
            break;
          }
          n = i;
          flames.set(key(c, r), FLAME);
          const other = bombAt(c, r);
          if (other) other.t = Math.min(other.t, 4);
          const it = items.get(key(c, r));
          if (it && it.shown && it.kind !== "door" && it.kind !== "remote") {
            items.delete(key(c, r));
            parts.burst((c + 0.5) * T, (r + 0.5) * T, 8, ["#fff", "#ffb400"], { speed: 2 });
          }
        }
        ex.arms[name] = n;
      }
      explosions.push(ex);
      // smoke and grit thrown out, and the whole mine shakes
      parts.burst(bx, by, 10, ["#4a4048", "#6a6068", "#2a2428"], { speed: 2.2, life: 40, r: 3.4, rmin: 1.6, drag: 0.94, up: 0.6 });
      parts.burst(bx, by, 8, THEMES[theme].soft, { speed: 3.4, life: 30, r: 1.6, rmin: 0.8, gravity: 0.2, up: 1.2 });
      st.shake = 9;
    }

    // the 20th level cleared: in hardcore the next lap is worth more; in a
    // normal game, beating it the first time opens the hardcore mode
    function lapDone() {
      if (HC) {
        st.banner = 150;
        st.bannerText = "¡VUELTA COMPLETA!";
        st.bannerSub = tr("Ahora todo vale x{n}", { n: mult() + 1 });
        return;
      }
      // the game is won: the engine's ending celebrates and opens the hardcore
      if (st.loop === 0) api.win(st.score);
    }

    // dying costs one of each power-up (never below where the game starts);
    // the remote control, being only one, is kept. Returns what was lost.
    function loseUpgrades() {
      const lost = [];
      if (st.maxBombs > 1) (st.maxBombs--, lost.push(st.remote ? "−1 C4" : "−1 DINAMITA"));
      if (st.range > 2) (st.range--, lost.push("−1 FUEGO"));
      if (st.speed > 0.0721) (st.speed = Math.max(0.072, st.speed - 0.014), lost.push("−VELOCIDAD"));
      if (st.light > 0) (st.light--, lost.push("−1 LUZ"));
      return lost;
    }

    // ---- the Muki, the goblin of the Andean mines: from level 10 on, one
    // per level. It can't be killed and doesn't count to open the way out; it
    // chases you, a little slower than you walk, and swallows any dynamite or
    // C4 it reaches. That goes off inside it: it swells and shrinks for five
    // seconds without moving (time to get away), belches the smoke and comes on.
    const mukiFloor = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && grid[r][c] === 0;
    function mukiSpawn(start) {
      if (st.level < MUKI_FROM) return null;
      // on bare floor as far as it gets from where you come in
      const spots = [];
      grid.forEach((row, r) => row.forEach((v, c) => {
        if (v === 0 && !enemies.some((e) => e.x === c && e.y === r)) spots.push([c, r, Math.abs(c - start[0]) + Math.abs(r - start[1])]);
      }));
      spots.sort((a, b) => b[2] - a[2]);
      const [c, r] = U.pick(spots.slice(0, 4));
      return { x: c, y: r, tx: c, ty: r, dir: "down", state: "hidden", t: 150, puff: 0 };
    }
    // the first step of the shortest way to the miner over the floor (bombs
    // don't stop it: it eats them); when he's walled in, towards the cell it
    // can reach nearest to him; null to stay put
    function mukiStep(m) {
      const pc = Math.round(player.x), pr = Math.round(player.y);
      const from = new Map([[key(m.tx, m.ty), null]]);
      const q = [[m.tx, m.ty]];
      let best = [m.tx, m.ty], bd = Math.abs(m.tx - pc) + Math.abs(m.ty - pr);
      while (q.length) {
        const [c, r] = q.shift();
        if (c === pc && r === pr) {
          best = [c, r];
          break;
        }
        for (const [dx, dy] of Object.values(DIRS)) {
          const nc = c + dx, nr = r + dy, k = key(nc, nr);
          if (from.has(k) || !mukiFloor(nc, nr)) continue;
          from.set(k, [c, r]);
          q.push([nc, nr]);
          const d = Math.abs(nc - pc) + Math.abs(nr - pr);
          if (d < bd) (bd = d), (best = [nc, nr]);
        }
      }
      let cur = best;
      if (cur[0] === m.tx && cur[1] === m.ty) return null;
      while (from.get(key(cur[0], cur[1]))[0] !== m.tx || from.get(key(cur[0], cur[1]))[1] !== m.ty) cur = from.get(key(cur[0], cur[1]));
      return cur;
    }
    // how swollen it is (0..1) during the blast: a quick swell and a slower
    // shrink, every second, each a bit weaker
    const mukiPuff = (m) => {
      const u = MUKI_BOOM - m.t, q = (u % MUKI_PULSE) / MUKI_PULSE;
      return (q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75) * (1 - (u / MUKI_BOOM) * 0.45);
    };
    function updateMuki() {
      const m = muki;
      if (!m) return;
      const x = (m.x + 0.5) * T, y = (m.y + 0.5) * T;
      if (m.state === "hidden") {
        if (st.calm > 0 || --m.t > 0) return;
        // out of the rock in a cloud of grit
        m.state = "walk";
        parts.burst(x, y, 18, ["#8a8690", "#6a666e", "#4a464e"].concat(THEMES[theme].soft), { speed: 2.4, life: 40, r: 4, rmin: 1.5, drag: 0.95, up: 0.6 });
        st.shake = Math.max(st.shake, 6);
        api.sfx("hit");
        if (!Retro.store.get("darkcave.muki", false)) {
          Retro.store.set("darkcave.muki", true);
          st.banner = 150;
          st.bannerText = "¡CUIDADO! EL MUKI";
          st.bannerSub = "Se come tu dinamita y no muere";
          st.bannerSubColor = "#9ff4ff";
        }
        return;
      }
      if (m.state === "eat") {
        if (--m.t <= 0) {
          m.state = "boom";
          m.t = MUKI_BOOM;
        }
      } else if (m.state === "boom") {
        m.puff = mukiPuff(m);
        const u = MUKI_BOOM - m.t;
        if (u % MUKI_PULSE === 0) {
          // another blast inside: a muffled boom, smoke out of the ears, sparks
          api.sfx(u ? "hit" : "boom");
          st.shake = Math.max(st.shake, u ? 3 : 6);
          for (const s of [-1, 1]) parts.burst(x + s * 7, y - 13, 4, ["rgba(150,145,140,0.6)", "rgba(110,105,110,0.5)"], { speed: 0.9, life: 46, r: 6, rmin: 2.5, gravity: -0.04, drag: 0.96, up: 1 });
          parts.burst(x, y - 4, 8, ["#fff0a0", "#ffb02a", "#ff5a10"], { speed: 2.2, life: 22, r: 1.6, rmin: 0.6, gravity: 0.08, up: 0.8 });
        }
        if (--m.t <= 0) {
          m.state = "burp";
          m.t = MUKI_BURP;
          m.puff = 0;
          parts.burst(x, y - 6, 10, ["rgba(160,155,150,0.6)", "rgba(110,105,110,0.5)"], { speed: 1.4, life: 50, r: 7, rmin: 3, gravity: -0.03, drag: 0.96, up: 0.8 });
          api.sfx("pop");
        }
      } else if (m.state === "burp") {
        if (--m.t <= 0) m.state = "walk";
      } else {
        // walking cell to cell, a step behind the miner
        const sp = 0.058 + Math.min(st.level, 20) * 0.0004;
        if (m.x === m.tx && m.y === m.ty) {
          const nx = player.alive ? mukiStep(m) : null;
          if (nx) {
            m.dir = nx[0] > m.tx ? "right" : nx[0] < m.tx ? "left" : nx[1] > m.ty ? "down" : "up";
            m.tx = nx[0];
            m.ty = nx[1];
          }
        }
        m.x = m.x < m.tx ? Math.min(m.x + sp, m.tx) : Math.max(m.x - sp, m.tx);
        m.y = m.y < m.ty ? Math.min(m.y + sp, m.ty) : Math.max(m.y - sp, m.ty);
        // a bomb under it: swallowed whole, it never goes off out here
        const b = bombs.find((b) => Math.abs(b.c - m.x) < 0.3 && Math.abs(b.r - m.y) < 0.3);
        if (b) {
          bombs.splice(bombs.indexOf(b), 1);
          player.pass.delete(b);
          m.state = "eat";
          m.t = MUKI_EAT;
          api.sfx("place");
          parts.burst((b.c + 0.5) * T, (b.r + 0.5) * T, 6, ["#c8402a", "#ffd23f", "#6a666e"], { speed: 1.4, life: 20, r: 1.6, rmin: 0.6, up: 0.6 });
        }
      }
      // stunned (chewing, blowing up inside, burping) it's harmless: you can walk
      // over it, and if you're still on top when it wakes up you get to step off
      const touch = player.alive && Math.abs(m.x - player.x) < 0.7 && Math.abs(m.y - player.y) < 0.7;
      if (m.state !== "walk") m.over = touch;
      else if (!touch) m.over = false;
      else if (!m.over) killPlayer("monstruo", "el Muki");
    }
    function drawMuki() {
      const m = muki;
      if (!m || m.state === "hidden") return;
      const x = (m.x + 0.5) * T, y = (m.y + 0.5) * T;
      const view = m.dir === "down" ? "frente" : m.dir === "up" ? "espalda" : "lado";
      let name, sx = 1, sy = 1;
      if (m.state === "eat") name = `muki-come-${view === "espalda" ? "frente" : view}${m.t > MUKI_EAT / 2 ? 1 : 2}`;
      else if (m.state === "boom") {
        const n = Math.round(m.puff * 4);
        name = n ? "muki-infla" + n : "muki-frente2";
        sx = 1 + m.puff * 0.1;
        sy = 1 + m.puff * 0.07;
      } else if (m.state === "burp") name = "muki-eructa";
      else name = `muki-${view}${((st.t >> 3) % 4) + 1}`;
      const flip = view === "lado" && m.dir === "left" && m.state !== "boom" && m.state !== "burp";
      g.shadow(x, y + 10, 10 + m.puff * 4, 3.2, 0.25);
      // the fire inside lights up the tunnel around it
      if (m.puff > 0) {
        const r = 16 + m.puff * 12;
        g.circle(x, y - 2, r, g.rad(x, y - 2, 0, r, [`rgba(255,170,70,${0.32 * m.puff})`, "rgba(255,90,20,0)"]));
      }
      const img = art(name, 30, 32);
      if (img) g.sprite(img, x, y - 2 - (sy - 1) * 14, { flip, sx, sy });
      else {
        g.circle(x, y, 10 * sx, g.rad(x - 3, y - 4, 1, 11, ["#a8acb4", "#7c8088", "#3a3e46"]));
        g.circle(x - 3, y - 3, 1.6, "#6af0ff");
        g.circle(x + 3, y - 3, 1.6, "#6af0ff");
      }
    }

    // cause: "fuego" (his own blast: burnt to charcoal, then ash),
    // "monstruo" or "tiempo"
    function killPlayer(cause, who) {
      if (!player.alive) return;
      if (window.retroLog) retroLog.cause(who || { fuego: "su propia dinamita", monstruo: "un monstruo", tiempo: "se acabó el tiempo" }[cause] || cause);
      player.alive = false;
      player.cause = cause;
      player.dying = cause === "fuego" ? 110 : 80;
      st.shake = Math.max(st.shake, cause === "fuego" ? 12 : 8);
      parts.burst((player.x + 0.5) * T, (player.y + 0.5) * T, 16, cause === "fuego" ? ["#ffffff", "#ffd23f", "#ff7a22", "#3a302c"] : ["#ffffff", "#ffd23f", "#e0401c", "#c8402a"], { speed: 3, life: 32 });
      api.sfx("die");
    }

    function update(inp) {
      st.t++;
      st0.t = st.t;
      for (const d of debris) (d.vy += 0.18), (d.x += d.vx), (d.y += d.vy), (d.rot += d.vr), d.t--;
      debris = debris.filter((d) => d.t > 0);
      if (st.intro) {
        st.introT = (st.introT || 0) + 1;
        if (st.introT > 20 && (inp.pressed.a || inp.pressed.b)) {
          st.intro = false;
          api.sfx("select");
        }
        return;
      }
      if (st.banner > 0) st.banner--;
      if (st.shake > 0) st.shake--;

      if (st.clearT > 0) {
        if (--st.clearT === 0) {
          if (!HC) Retro.upgrades.set("darkcave", st.level + 1, Object.fromEntries(UP_KEYS.map((k) => [k, st[k]])));
          // the free version ends here
          if (api.freeStop(st.level, st.score)) return;
          st.level++;
          buildLevel();
        }
        parts.update();
        floats.update();
        return;
      }

      if (player.alive && st.time > 0) {
        st.time--;
        if (st.time === 0) killPlayer("tiempo");
        if (st.time < 30 * 60 && st.time % 60 === 0) api.sfx("tick");
      }

      // player
      const p = player;
      if (p.alive) {
        for (const d of ["up", "down", "left", "right"]) if (inp.pressed[d]) p.last = d;
        let want = p.last && inp.held[p.last] ? p.last : ["left", "right", "up", "down"].find((d) => inp.held[d]);
        if (want) {
          p.dir = want;
          const [dx, dy] = DIRS[want];
          if (tryMove(p, dx, dy, st.speed)) {
            // footsteps, alternating pitch, faster with the speed power-up
            if (p.walk % 12 === 0) api.sfx(p.walk % 24 ? "step2" : "step");
            p.walk++;
          }
        }
        if (p.lay > 0) p.lay--;
        // release bombs the player has walked off
        for (const b of p.pass) if (Math.abs(p.x - b.c) >= 0.99 || Math.abs(p.y - b.r) >= 0.99 || !bombs.includes(b)) p.pass.delete(b);
        // with the remote, A lays C4 (no fuse) and B sets all of it off
        if (st.remote && inp.pressed.b && bombs.some((b) => b.remote)) {
          for (const b of bombs) if (b.remote) b.t = 1;
          api.sfx("tick");
        }
        if ((st.remote ? inp.pressed.a : inp.pressed.a || inp.pressed.b) && bombs.length < st.maxBombs) {
          const c = Math.round(p.x), r = Math.round(p.y);
          if (!bombAt(c, r) && grid[r][c] === 0) {
            const b = { c, r, t: st.remote ? Infinity : FUSE, remote: st.remote };
            bombs.push(b);
            p.lay = 12;
            p.pass.add(b);
            api.sfx("place");
          }
        }
        // pick up items
        const c = Math.round(p.x), r = Math.round(p.y);
        const it = items.get(key(c, r));
        if (it && it.shown && Math.abs(p.x - c) < 0.4 && Math.abs(p.y - r) < 0.4) {
          if (it.kind === "door") {
            if (!enemies.length) {
              st.clearT = 150;
              st.banner = 130;
              st.bannerText = "¡NIVEL SUPERADO!";
              // not the "−1 FUEGO" left over from a death earlier in the level
              st.bannerSub = st.bannerSubColor = null;
              const bonus = (1000 + Math.floor(st.time / 60) * 10) * mult();
              st.score += bonus;
              floats.add((c + 0.5) * T, r * T, "+" + bonus, "#ffd84a");
              api.sfx("clear");
              if (HC && st.level % 5 === 0) {
                // a zone cleared: one more life to carry on
                st.lives++;
                floats.add((c + 0.5) * T, (r - 1) * T, "+1 VIDA", "#ff7a90");
                api.sfx("life");
              }
              if (st.level % MAPS.length === 0) lapDone();
            }
          } else {
            items.delete(key(c, r));
            if (it.kind === "bomb") st.maxBombs = Math.min(st.maxBombs + 1, 8);
            if (it.kind === "fire") st.range = Math.min(st.range + 1, 8);
            if (it.kind === "speed") st.speed = Math.min(st.speed + 0.014, 0.12);
            if (it.kind === "light") st.light = Math.min(st.light + 1, MAX_LIGHT);
            if (it.kind === "remote") {
              st.remote = true;
              st.banner = 130;
              st.bannerText = "¡CONTROL REMOTO!";
              st.bannerSub = "Tu dinamita ahora es C4: A lo pone, B lo detona";
            }
            addScore(it.kind === "remote" ? 1000 : 300);
            floats.add((c + 0.5) * T, r * T, { bomb: st.remote ? "+1 C4" : "+1 DINAMITA", fire: "+1 FUEGO", speed: "¡VELOCIDAD!", light: "+1 LUZ", remote: "+" + 1000 * mult() }[it.kind], "#7dff9a");
            api.sfx("power");
          }
        }
        if (flames.has(key(c, r))) killPlayer("fuego");
      } else if (p.cause === "fuego" && p.dying > 1) {
        // charred: smoke and embers rise, then he crumbles with a thud of ash
        const x = (p.x + 0.5) * T, y = (p.y + 0.5) * T;
        if (--p.dying > CRUMBLE && p.dying % 5 === 0) parts.burst(x + U.rnd(-6, 6), y - 10, 1, ["#6a666e", "#8a8690", "#4a464e"], { speed: 0.4, up: 0.9, gravity: -0.01, life: 40, rmin: 2, r: 4 });
        if (p.dying > CRUMBLE && p.dying % 9 === 0) parts.burst(x + U.rnd(-8, 8), y + U.rnd(-6, 8), 1, ["#ffd27a", "#ff7a22"], { speed: 0.6, up: 0.8, life: 24, rmin: 0.8, r: 1.4 });
        if (p.dying === CRUMBLE) {
          st.shake = Math.max(st.shake, 5);
          parts.burst(x, y, 22, ["#a8a49e", "#6e6a66", "#2a2220", "#ff7a22"], { speed: 2.2, up: 0.6, gravity: 0.08, life: 36, rmin: 1, r: 2.4 });
          api.sfx("pop");
        }
      } else if (--p.dying === 0) {
        st.lives--;
        if (st.lives <= 0) {
          // in hardcore, losing ends the run for good
          if (HC) Retro.store.set(HC_SAVE, null);
          api.gameOver(st.score);
        }
        else {
          const lost = loseUpgrades();
          enterLevel(true);
          if (lost.length) (st.bannerSub = lost.map((t) => tr(t)).join(" · ")), (st.bannerSubColor = "#ff6a7a");
        }
        return;
      }

      // the lamp swings round to where the miner faces
      const want = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[p.dir];
      let da = want - st.lampA;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      st.lampA += da * 0.25;

      // bombs
      for (const b of bombs.slice()) if (--b.t <= 0) explode(b);
      for (const [k, v] of flames) (v <= 1 ? flames.delete(k) : flames.set(k, v - 1));
      explosions = explosions.filter((e) => --e.t > 0);
      // embers drifting up off the fire, and smoke as it dies down
      for (const e of explosions) {
        if (e.t === 8) {
          parts.burst((e.c + 0.5) * T, (e.r + 0.5) * T, 5, ["rgba(120,105,95,0.4)", "rgba(160,145,130,0.3)"], { speed: 0.8, life: 50, r: 9, rmin: 5, gravity: -0.03, drag: 0.97 });
          for (const [name, [dx, dy]] of Object.entries(DIRS))
            if (e.arms[name]) parts.burst((e.c + dx * e.arms[name] + 0.5) * T, (e.r + dy * e.arms[name] + 0.5) * T, 1, ["rgba(140,125,110,0.35)"], { speed: 0.5, life: 40, r: 7, rmin: 4, gravity: -0.03, drag: 0.97 });
        }
        if (e.t < 8 || Math.random() > 0.7) continue;
        const [name, [dx, dy]] = U.pick(Object.entries(DIRS));
        const i = Math.floor(Math.random() * (e.arms[name] + 1));
        parts.burst((e.c + dx * i + 0.5) * T + U.rnd(-8, 8), (e.r + dy * i + 0.5) * T, 1, ["#ffd23f", "#ff8a3d", "#fff6c0"], { speed: 0.6, min: 0.1, life: 32, r: 1.7, rmin: 0.8, gravity: -0.04, drag: 0.97, up: 0.6 });
      }
      breaking = breaking.filter((b) => {
        if (--b.t > 0) return true;
        grid[b.r][b.c] = 0;
        const it = items.get(key(b.c, b.r));
        if (it) it.shown = true;
        parts.burst((b.c + 0.5) * T, (b.r + 0.5) * T, 10, THEMES[theme].soft.concat(["#fff"]), { speed: 2.5, life: 26 });
        return false;
      });

      // enemies
      if (st.calm > 0) st.calm--;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        const E = ENEMY[e.type];
        if (e.dying) {
          if (--e.dying === 0) enemies.splice(i, 1);
          continue;
        }
        if (e.inv > 0) e.inv--;
        e.frame = (st.t >> (E.fly ? 3 : 4)) % 2;
        if (st.calm > 0) continue;
        // an unwrapped mummy hurries
        // (in hardcore they don't get faster lap after lap: there are more;
        // every lap they go from slow to fast again)
        const sp = (E.speed + (st.mapIdx + 1) * 0.0008) * (e.hurt ? 1.4 : 1);
        // Enemies walk cell to cell towards (tx, ty) and only pick a new
        // direction once they land exactly on it.
        if (e.x === e.tx && e.y === e.ty) {
          const cx = e.tx, cy = e.ty;
          let [dx, dy] = DIRS[e.dir];
          const blocked = !free(cx + dx, cy + dy);
          if (blocked || U.chance(E.wander)) {
            let opts = Object.keys(DIRS).filter((d) => free(cx + DIRS[d][0], cy + DIRS[d][1]));
            if (E.chase && player.alive && Math.abs(player.x - cx) + Math.abs(player.y - cy) < 6) {
              const toward = opts.filter((d) => {
                const [ddx, ddy] = DIRS[d];
                return Math.abs(player.x - cx - ddx) + Math.abs(player.y - cy - ddy) < Math.abs(player.x - cx) + Math.abs(player.y - cy);
              });
              if (toward.length) opts = toward;
            }
            if (opts.length) e.dir = U.pick(opts);
            [dx, dy] = DIRS[e.dir];
            if (!free(cx + dx, cy + dy)) continue;
          }
          e.tx = cx + dx;
          e.ty = cy + dy;
        } else if (!free(e.tx, e.ty)) {
          // a bomb was dropped on the cell ahead: turn back
          const [dx, dy] = DIRS[e.dir];
          e.dir = { up: "down", down: "up", left: "right", right: "left" }[e.dir];
          e.tx -= dx;
          e.ty -= dy;
        }
        e.x = e.x < e.tx ? Math.min(e.x + sp, e.tx) : Math.max(e.x - sp, e.tx);
        e.y = e.y < e.ty ? Math.min(e.y + sp, e.ty) : Math.max(e.y - sp, e.ty);
        if (!e.inv && flames.has(key(Math.round(e.x), Math.round(e.y))) && --e.hp > 0) {
          // tough: it loses bandages and shrugs off this blast
          e.inv = FLAME + 6;
          e.hurt = true;
          parts.burst((e.x + 0.5) * T, (e.y + 0.5) * T, 10, [E.color, "#fffaf0"], { speed: 2.5 });
          api.sfx("hit");
        } else if (!e.inv && e.hp <= 0) {
          e.dying = 40;
          addScore(E.pts);
          floats.add((e.x + 0.5) * T, e.y * T, String(E.pts * mult()), E.color);
          parts.burst((e.x + 0.5) * T, (e.y + 0.5) * T, 14, [E.color, E.dark, "#fff"], { speed: 3 });
          api.sfx("pop");
        } else if (player.alive && Math.abs(e.x - player.x) < 0.7 && Math.abs(e.y - player.y) < 0.7) {
          killPlayer("monstruo");
        }
      }
      // chime when the exit opens
      if (st.lastEnemies && !enemies.length) api.sfx("power");
      st.lastEnemies = enemies.length;
      updateMuki();

      parts.update();
      floats.update();
    }

    // the mine as one picture: floor, decoration, rock joined to its
    // neighbours and its details; also where things glow on their own
    function drawFieldArt() {
      const pal = "z" + theme;
      const get = (n, p) => Retro.assets.get("darkcave/" + n, p);
      if (!get("roca-0", pal)) return false;
      const hash = (cc, r, k) => ((cc * 73856093) ^ (r * 19349663) ^ (k * 83492791)) >>> 0;
      // what decorates each cell (the same every time for a map)
      const decoAt = (cc, r) => (grid[r][cc] === 0 && hash(cc, r, 2) % 11 === 0 ? ZONE_DECO[theme][hash(cc, r, 3) % ZONE_DECO[theme].length] : null);
      const detailAt = (cc, r) => (grid[r][cc] === 1 && r > 0 && cc > 0 && r < ROWS - 1 && cc < COLS - 1 && hash(cc, r, 4) % 3 === 0 ? ZONE_ROCK[theme][hash(cc, r, 5) % ZONE_ROCK[theme].length] : null);
      const rockAt = (cc, r) => cc < 0 || r < 0 || cc >= COLS || r >= ROWS || grid[r][cc] === 1;
      if (lights.map !== st.mapIdx) {
        lights = [];
        lights.map = st.mapIdx;
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) {
            const n = detailAt(cc, r) || decoAt(cc, r);
            if (n && GLOWS[n]) lights.push([(cc + 0.5) * T, (r + 0.5) * T, ...GLOWS[n]]);
          }
      }
      const img = g.cached(`svg:darkcave/campo-${st.mapIdx}-${theme}`, FW, FH, (c) => {
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) {
            c.drawImage(get("piso" + ((hash(cc, r, 1) % 4) + 1), pal), cc * T, r * T, T, T);
            const n = decoAt(cc, r);
            if (n) c.drawImage(get("deco-" + n), cc * T, r * T, T, T);
          }
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) {
            if (grid[r][cc] !== 1) continue;
            const n = detailAt(cc, r);
            const m = (rockAt(cc, r - 1) ? 1 : 0) | (rockAt(cc + 1, r) ? 2 : 0) | (rockAt(cc, r + 1) ? 4 : 0) | (rockAt(cc - 1, r) ? 8 : 0);
            c.drawImage(get("roca-" + m, pal), cc * T, r * T, T, T);
            // the ice zone's rock is frozen solid
            if (theme === 2) c.drawImage(get("escarcha-" + m), cc * T, r * T, T, T);
            if (n) c.drawImage(get("detalle-" + n), cc * T, r * T, T, T);
          }
      });
      ctx.drawImage(img, 0, 0, FW, FH);
      return true;
    }
    function drawField() {
      if (drawFieldArt()) return;
      const th = THEMES[theme];
      const floor = g.cached("din-floor" + st.mapIdx, FW, FH, (c) => {
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) {
            c.fillStyle = (r + cc) % 2 ? th.a : th.b;
            c.fillRect(cc * T, r * T, T, T);
          }
        const hard = hardTile(theme);
        for (let r = 0; r < ROWS; r++)
          for (let cc = 0; cc < COLS; cc++) if (grid[r][cc] === 1) c.drawImage(hard, cc * T, r * T, T, T);
      });
      ctx.drawImage(floor, 0, 0, FW, FH);
    }

    const enemyY = (e) => (e.y + 0.5) * T - 2 + Math.sin(st.t * 0.15 + e.x * 3) * (ENEMY[e.type].fly ? 3 : 1.5);

    // Darkness: a black layer over the field with holes cut where there's
    // light — the helmet's cone, a small halo round the miner, flames,
    // burning fuses and the open exit. Monsters' eyes glow on top.
    // The darkness is soft: it's drawn at no more than 1.5 pixels per point
    // (a quarter of the pixels on a phone) and stretched, and every round
    // glow is one ready-made gradient stamped with drawImage instead of a
    // new gradient filled each frame: with long blasts there are a hundred
    // and more of them.
    let darkC = null, darkS = 0, glowImg = null;
    function drawDark() {
      const th = THEMES[theme];
      const s = Math.min(Retro.scale, 1.5);
      if (!glowImg) {
        glowImg = document.createElement("canvas");
        glowImg.width = glowImg.height = 96;
        const gc = glowImg.getContext("2d");
        const gr = gc.createRadialGradient(48, 48, 0, 48, 48, 48);
        gr.addColorStop(0, "rgba(0,0,0,1)");
        gr.addColorStop(0.55, "rgba(0,0,0,0.75)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        gc.fillStyle = gr;
        gc.fillRect(0, 0, 96, 96);
      }
      if (!darkC || darkS !== s) {
        darkC = document.createElement("canvas");
        darkC.width = Math.ceil(FW * s);
        darkC.height = Math.ceil(FH * s);
        darkS = s;
      }
      const c = darkC.getContext("2d");
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.clearRect(0, 0, darkC.width, darkC.height);
      c.setTransform(s, 0, 0, s, 0, 0);
      c.fillStyle = `rgba(6,4,12,${th.dark})`;
      c.fillRect(0, 0, FW, FH);
      c.globalCompositeOperation = "destination-out";
      const glow = (x, y, r, k) => {
        if (k <= 0) return;
        c.globalAlpha = Math.min(1, k);
        c.drawImage(glowImg, x - r, y - r, r * 2, r * 2);
      };
      const p = player;
      const lamp = p.alive ? 1 : Math.min(1, p.dying / 80);
      if (lamp > 0) {
        const px = (p.x + 0.5) * T, py = (p.y + 0.5) * T - 3;
        const flick = 1 + Math.sin(st.t * 0.37) * 0.015 + Math.sin(st.t * 1.3) * 0.01;
        const len = T * (2.5 + 0.9 * st.light) * flick;
        glow(px, py, T * 1.3, lamp);
        c.globalAlpha = 1;
        // the beam: a bright core and a softer, wider edge
        for (const [half, k] of [[0.95, 0.35], [0.62, 1]]) {
          const gr = c.createRadialGradient(px, py, T * 0.3, px, py, len);
          gr.addColorStop(0, `rgba(0,0,0,${k * lamp})`);
          gr.addColorStop(0.7, `rgba(0,0,0,${k * lamp * 0.8})`);
          gr.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = gr;
          c.beginPath();
          c.moveTo(px, py);
          c.arc(px, py, len, st.lampA - half, st.lampA + half);
          c.closePath();
          c.fill();
        }
      }
      for (const [k, v] of flames) {
        const [fc, fr] = k.split(",").map(Number);
        glow((fc + 0.5) * T, (fr + 0.5) * T, T * 1.8, Math.min(1, (v / FLAME) * 1.6));
      }
      for (const [x, y, r, k] of lights) glow(x, y, T * r * (1 + Math.sin(st.t * 0.07 + x) * 0.06), k);
      for (const b of bombs) {
        if (b.remote) glow((b.c + 0.5) * T, (b.r + 0.5) * T - 4, T * 0.8, (st.t >> 4) % 2 ? 0.5 : 0.3);
        else glow((b.c + 0.5) * T + 4, (b.r + 0.5) * T - 9, T * (0.9 + Math.random() * 0.15), 0.6);
      }
      for (const [k, it] of items) {
        if (!it.shown) continue;
        const [ic, ir] = k.split(",").map(Number);
        const open = it.kind === "door" && !enemies.length;
        glow((ic + 0.5) * T, (ir + 0.5) * T, T * (open ? 1.6 : 0.8), open ? 0.55 + 0.15 * Math.sin(st.t * 0.15) : 0.3);
      }
      c.globalAlpha = 1;
      ctx.drawImage(darkC, 0, 0, FW, FH);
      // eyes in the dark
      ctx.save();
      ctx.globalAlpha = th.dark * 0.9;
      const illustrated = !!art("zombie-frente1", 30, 32);
      for (const e of enemies) {
        if (e.dying) continue;
        const E = ENEMY[e.type];
        const x = (e.x + 0.5) * T, y = enemyY(e);
        let eyes = E.eyes;
        if (illustrated) {
          const view = e.type === "murcielago" ? "frente" : e.dir === "down" ? "frente" : e.dir === "up" ? "espalda" : "lado";
          eyes = EYES[e.type][view].map(([dx, dy]) => [view === "lado" && e.dir === "left" ? -dx : dx, dy]);
        }
        for (const [dx, dy] of eyes) {
          g.circle(x + dx, y + dy, 2.6, E.eye + "55");
          g.circle(x + dx, y + dy, 1.4, E.eye);
        }
      }
      if (muki && muki.state !== "hidden" && muki.dir !== "up") {
        const x = (muki.x + 0.5) * T, y = (muki.y + 0.5) * T - 2 - muki.puff * 1.6;
        const side = muki.dir !== "down" && muki.state === "walk";
        for (const dx of side ? [muki.dir === "left" ? -4.7 : 4.7] : [-2, 2]) {
          g.circle(x + dx, y - 6, 1.8, "#6af0ff44");
          g.circle(x + dx, y - 6, 0.9, "#c8fbff");
        }
      }
      ctx.restore();
    }

    // the blast: a flash and a ring of dust, then the fire runs out along
    // each arm, every burning cell a flickering knot of flame that licks
    // upwards, white-hot in the middle and dark red at the edges
    const FIRE = [["rgba(170,24,10,0.6)", 0.72], ["#ff4a14", 0.58], ["#ff9a1f", 0.45], ["#ffe066", 0.31], ["#fffbe8", 0.17]];
    // the blast with the illustrated fire: centre, arms and tips; false without the art
    function drawBlastArt(e) {
      const pal = "z" + theme;
      const age = FLAME - e.t, k = e.t / FLAME;
      const f = U.clamp(1 + Math.floor((1 - k) * 4), 1, 4);
      const centre = art("fuego-centro" + f, T, T, pal), arm = art("fuego-brazo" + f, T, T, pal), tip = art("fuego-punta" + f, T, T, pal);
      if (!centre || !arm || !tip) return false;
      const cx = (e.c + 0.5) * T, cy = (e.r + 0.5) * T;
      if (age < 12) {
        const q = age / 12;
        g.circle(cx, cy, T * (0.5 + q * 1.6), `rgba(255,248,220,${0.55 * (1 - q)})`);
      }
      const grow = U.clamp(age / 4, 0.4, 1);
      const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
      for (const [name, [dx, dy]] of Object.entries(DIRS)) {
        const n = Math.min(e.arms[name], Math.floor((age - 1) / 1.2));
        for (let i = 1; i <= n; i++) g.sprite(i === e.arms[name] ? tip : arm, cx + dx * i * T, cy + dy * i * T, { rot: ANG[name], sy: grow });
      }
      g.sprite(centre, cx, cy, { sx: grow * 1.15, sy: grow * 1.15 });
      // dust and pebbles falling from the roof as it ends
      if (age > 10) {
        const dust = art("polvo" + (((st.t >> 3) % 2) + 1), 20, 16);
        if (dust) (ctx.globalAlpha = k), ctx.drawImage(dust, cx - 10, cy - 18 + (1 - k) * 8, 20, 16), (ctx.globalAlpha = 1);
      }
      return true;
    }
    function drawBlast(e) {
      if (drawBlastArt(e)) return;
      const age = FLAME - e.t, k = e.t / FLAME;
      const cx = (e.c + 0.5) * T, cy = (e.r + 0.5) * T;
      if (age < 12) {
        const q = age / 12;
        g.circle(cx, cy, T * (0.5 + q * 1.6), `rgba(255,248,220,${0.55 * (1 - q)})`);
        g.circle(cx, cy, T * (0.6 + q * 2.4), null, `rgba(255,200,140,${0.6 * (1 - q)})`, 3 * (1 - q) + 0.5);
      }
      // x, y, direction, distance from the dynamite, last cell of its arm
      const cells = [[cx, cy, 0, 0, 0, false]];
      for (const [name, [dx, dy]] of Object.entries(DIRS))
        for (let i = 1; i <= e.arms[name]; i++) cells.push([cx + dx * i * T, cy + dy * i * T, dx, dy, i, i === e.arms[name]]);
      const size = (i) => U.clamp((age - i * 1.2) / 4, 0, 1) * (0.35 + 0.65 * Math.pow(k, 0.6)) * (i ? 1 - i * 0.03 : 1.2);
      // a warm glow under it all
      for (const [x, y, , , i] of cells) {
        const s = size(i);
        if (s) g.circle(x, y, T * 1.1 * s, g.rad(x, y, 1, T * 1.1 * s, ["rgba(255,150,40,0.45)", "rgba(255,80,20,0)"]));
      }
      FIRE.forEach(([col, rk], l) => {
        // the arms as one band, as far as the fire has run
        for (const [name, [dx, dy]] of Object.entries(DIRS)) {
          const n = Math.min(e.arms[name], Math.floor((age - 1) / 1.2));
          const w = T * rk * size(1) * 1.1;
          if (n < 1 || !w) continue;
          const len = n * T;
          g.rrect(cx + Math.min(0, dx * len) - (dx ? 0 : w / 2), cy + Math.min(0, dy * len) - (dy ? 0 : w / 2), dx ? len : w, dy ? len : w, w / 2, col);
        }
        for (const [x, y, dx, dy, i, tip] of cells) {
          const r = T * rk * size(i);
          if (!r) continue;
          const seed = e.seed + i * 7.1 + dx * 3.3 + dy * 5.7;
          // bridge back to the previous cell so the arm is one tongue of fire
          if (i) g.circle(x - dx * T * 0.5, y - dy * T * 0.5, r * 0.95, col);
          const fx = x + (tip ? dx * r * 0.3 : 0), fy = y + (tip ? dy * r * 0.3 : 0);
          for (let j = 0; j < 3; j++) {
            const a = st.t * 0.35 + seed + j * 2.1;
            const rr = r * (tip ? 0.8 : 1) * (0.8 + 0.2 * Math.sin(a * 2.1 + j));
            g.circle(fx + Math.sin(a * 1.3) * r * 0.35, fy + Math.cos(a) * r * 0.3 - j * r * 0.18, rr, col);
          }
          if (l < 3) {
            const flick = 0.5 + 0.5 * Math.sin(st.t * 0.5 + seed);
            g.circle(fx + Math.sin(st.t * 0.3 + seed) * r * 0.3, fy - r * (0.7 + flick * 0.4), r * (0.3 + flick * 0.25), col);
          }
        }
      });
    }

    function draw() {
      const W = Retro.W;
      const fx = (W - FW) / 2;
      const th = THEMES[theme];
      // the sides: the mine of this zone (painted, tools/art/darkcave.js), dust and
      // the sparks of the lanterns in the air
      if (!g.backdrop("darkcave/costado-" + theme, st.t, { w: 640, h: 360, dim: 0.3 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#1a1f3d", "#2b1d4a"]));
      g.motes(st.t, 22, theme === 3 ? ["#ffb04a", "#ff6a2a"] : theme === 2 ? ["#bff0ff", "#7ad8ff"] : ["#ffd890", "#c8b8a0"], { vy: theme === 3 ? 0.4 : 0.15, r: 1.1, alpha: 0.5 });
      // the field shrinks to fit between the on-screen controls
      const k = g.fieldK(FW + 16);
      ctx.save();
      g.zoom(k);
      g.rrect(fx - 8, FY - 6, FW + 16, FH + 14, 18, "rgba(0,0,0,0.35)");
      g.rrect(fx - 6, FY - 6, FW + 12, FH + 12, 16, th.edge);

      ctx.save();
      const sh = st.shake > 0 ? (Math.random() - 0.5) * st.shake : 0;
      ctx.translate(fx + sh, FY + sh * 0.5);
      ctx.save();
      g.rrPath(ctx, 0, 0, FW, FH, 12);
      ctx.clip();
      drawField();

      // items (revealed)
      for (const [k, it] of items) {
        if (!it.shown) continue;
        const [c, r] = k.split(",").map(Number);
        const x = (c + 0.5) * T, y = (r + 0.5) * T;
        const lift = it.kind === "door" && art(enemies.length ? "salida" : "salida-abierta", T, T);
        if (lift) {
          if (!enemies.length) g.circle(x, y, 18, `rgba(255,190,90,${0.2 + 0.1 * Math.sin(st.t * 0.15)})`);
          ctx.drawImage(lift, x - T / 2, y - T / 2, T, T);
        } else if (it.kind === "door") {
          const open = !enemies.length;
          const pulse = open ? 0.5 + 0.5 * Math.sin(st.t * 0.15) : 0;
          // the way out: a cave mouth in a mound of rock, boarded up while
          // monsters remain
          if (open) g.circle(x, y + 2, 16, `rgba(255,190,90,${0.2 + pulse * 0.2})`);
          ctx.beginPath();
          ctx.moveTo(x - 12.5, y + 12);
          ctx.lineTo(x - 12.5, y + 1);
          ctx.arc(x, y + 1, 12.5, Math.PI, 0);
          ctx.lineTo(x + 12.5, y + 12);
          ctx.closePath();
          ctx.fillStyle = g.lin(0, y - 12, 0, y + 12, ["#b8aa98", "#6e6050"]);
          ctx.fill();
          for (const [sx, sy, r] of [[-8, -4, 3.2], [-2, -9, 3.4], [5, -8, 3], [9.5, -2, 2.8], [-10, 5, 2.6], [10, 6, 2.6]])
            g.circle(x + sx, y + sy, r, "rgba(255,255,255,0.13)", "rgba(40,30,20,0.3)", 1);
          ctx.beginPath();
          ctx.moveTo(x - 7, y + 12);
          ctx.lineTo(x - 7, y + 4);
          ctx.arc(x, y + 4, 7, Math.PI, 0);
          ctx.lineTo(x + 7, y + 12);
          ctx.closePath();
          ctx.fillStyle = open ? g.rad(x, y + 8, 1, 10, [`rgba(255,${200 + pulse * 40},120,1)`, "#8a4a1a", "#1a0e08"]) : "#120a06";
          ctx.fill();
          if (!open) {
            // crossed planks nailed over the mouth
            for (const [dy, rot] of [[1, -0.18], [6, 0.12], [10, -0.06]]) {
              ctx.save();
              ctx.translate(x, y + dy);
              ctx.rotate(rot);
              g.rrect(-9.5, -2, 19, 4, 1, "#c08a4a", "#5a3818", 1);
              g.circle(-7, 0, 0.9, "#3a2410");
              g.circle(7, 0, 0.9, "#3a2410");
              ctx.restore();
            }
          }
        } else {
          g.sprite(itemSprite(it.kind), x, y + Math.sin(st.t * 0.1) * 1.2);
        }
      }

      // soft blocks
      const soft = art("bloque" + theme, T, T) || softTile(theme);
      for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) if (grid[r][c] === 2 && !breaking.find((b) => b.c === c && b.r === r)) ctx.drawImage(soft, c * T, r * T, T, T);
      for (const b of breaking) {
        const k = b.t / 24;
        g.sprite(soft, (b.c + 0.5) * T, (b.r + 0.5) * T, { sx: 0.4 + k * 0.6, sy: 0.4 + k * 0.6, alpha: k, rot: (1 - k) * 0.6 });
      }

      for (const d of debris) {
        const img = art("escombro" + d.n, 8, 8, "z" + theme);
        if (img) g.sprite(img, d.x, d.y, { rot: d.rot, alpha: Math.min(1, d.t / 12) });
      }

      // bombs
      for (const b of bombs) {
        const x = (b.c + 0.5) * T, y = (b.r + 0.5) * T;
        const c4Art = b.remote && art((st.t >> 4) % 2 ? "c4-2" : "c4-1", 24, 26);
        if (c4Art) {
          g.shadow(x, y + 9, 9, 3.5);
          ctx.drawImage(c4Art, x - 12, y - 14, 24, 26);
          continue;
        }
        if (b.remote) {
          g.shadow(x, y + 9, 9, 3.5);
          c4(ctx, x, y + 3, 1.15, (st.t >> 4) % 2);
          continue;
        }
        const tnt = art("dinamita" + U.clamp(1 + Math.floor((1 - b.t / FUSE) * 5), 1, 5), 24, 26);
        if (tnt) {
          // shaking and redder in the last moments
          const j = b.t < 50 ? (Math.random() - 0.5) * 1.6 : 0;
          g.shadow(x, y + 9, 9, 3.5);
          ctx.drawImage(tnt, x - 12 + j, y - 16, 24, 26);
          continue;
        }
        const k = 1.15 * (1 + 0.08 * Math.sin((FUSE - b.t) * (b.t < 50 ? 0.6 : 0.25)));
        g.shadow(x, y + 9, 9, 3.5);
        dynamite(ctx, x, y + 2, k);
        const sx = x + 4 * k, sy = y + 2 - 10 * k;
        const sp = 2.5 + Math.random() * 2;
        g.circle(sx, sy, sp + 2, "rgba(255,180,40,0.45)");
        g.circle(sx, sy, sp * 0.6, "#fff6c0");
      }

      // flames
      for (const e of explosions) drawBlast(e);

      // enemies
      for (const e of enemies) {
        const x = (e.x + 0.5) * T, y = (e.y + 0.5) * T;
        const fly = ENEMY[e.type].fly;
        g.shadow(x, y + 10, fly ? 6 : 8, fly ? 2 : 3, 0.2);
        const near = Math.abs(e.x - player.x) + Math.abs(e.y - player.y) < (e.type === "zombie" ? 4 : 2.2);
        const ill = enemyArt(e, near);
        if (ill && (ill.img || ill.lw)) {
          if (e.dying) {
            g.sprite(ill, x, y - 2);
            continue;
          }
          g.sprite(ill.img, x, enemyY(e), { flip: ill.view === "lado" && e.dir === "left", alpha: e.inv && (st.t >> 2) % 2 ? 0.4 : undefined });
          continue;
        }
        const img = enemySprite(e.type, e.frame, e.hurt);
        if (e.dying) {
          const k = e.dying / 40;
          g.sprite(img, x, y - (1 - k) * 8, { sx: k, sy: 1 + (1 - k) * 0.6, alpha: k });
        } else g.sprite(img, x, enemyY(e), e.inv && (st.t >> 2) % 2 ? { alpha: 0.4 } : null);
      }
      drawMuki();

      // player
      const p = player;
      {
        const x = (p.x + 0.5) * T, y = (p.y + 0.5) * T;
        const ill = minerArt(p.dir, (p.walk >> 3) % 4, null, 1, p.lay > 0);
        const img = ill || playerSprite(p.dir, (p.walk >> 3) % 2);
        const flip = !!ill && p.dir === "left";
        const burnt = !p.alive && p.cause === "fuego" && art("minero-carbon1", 30, 34);
        if (p.alive) {
          if (!ill) g.shadow(x, y + 11, 9, 3.5);
          g.sprite(img, x, y - 4, flip ? { flip } : null);
        } else if (burnt) {
          // charred, flickering; then crumbling into a pile that fades out
          const f = p.dying > CRUMBLE ? null : Math.min(5, 1 + Math.floor(((CRUMBLE - p.dying) / (CRUMBLE - 12)) * 5));
          const ill = f ? art("minero-cenizas" + f, 30, 34) : art("minero-carbon" + (((st.t >> 3) % 2) + 1), 30, 34);
          const jit = p.dying > CRUMBLE + 20 ? U.rnd(-0.6, 0.6) : 0;
          g.sprite(ill, x + jit, y - 4, { alpha: Math.min(1, p.dying / 12) });
        } else {
          const k = p.dying / 80;
          g.sprite(img, x, y - 4 - (1 - k) * 10, { rot: (1 - k) * 8, sx: k, sy: k, alpha: Math.min(1, k * 2), flip });
        }
      }
      drawDark();
      parts.draw();
      floats.draw();
      ctx.restore();
      ctx.restore();

      const secs = Math.ceil(st.time / 60);
      ctx.restore();

      g.sideHud(fx, FW,
        [["PUNTOS", String(st.score)], HC ? ["HARDCORE", "x" + mult(), "#ff6a7a"] : ["RÉCORD", String(Math.max(api.hiscore, st.score)), "#ffd84a"], ["VIDAS", String(Math.max(0, st.lives)), "#ff7a90"]],
        [["NIVEL", String(st.level), "#b06cff"], ["TIEMPO", String(secs), secs <= 30 ? "#ff7a90" : "#7fe0ff"], [st.remote ? "C4 · FUEGO" : "DINAMITA · FUEGO", st.maxBombs + " · " + st.range, "#ffb46a"], ["LUZ", String(st.light + 1), "#ffe680"]],
        k
      );
      if (st.banner > 0 && !st.intro) g.banner(st.bannerText, st.bannerSub || (st.clearT ? null : tr(st.name) + " · " + tr("{n} monstruos", { n: enemies.length })), 100 - st.banner, st.bannerSub && st.bannerSubColor);
      if (st.intro) drawIntro();
    }

    // The end of the run (the engine's ending screen): the mine painted
    // behind, the miner on the left and, on the right, what the mine left
    // him with: a spider coming down in the dark, a vein of gold, the way out
    function ending(kind, t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, f = (t >> 4) % 2;
      if (kind !== "win" && !g.backdrop("darkcave/costado-" + theme, t, { w: 640, h: 360, dim: kind === "sad" ? 0.5 : 0.2 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#1a1f3d", "#2b1d4a"]));
      const s = U.clamp(lay.side / 120, 0.6, 1.5);
      const k = Math.round(s * 7) / 2; // the miner, about 3.5x
      const A = (name, w, h) => art(name, Math.round(w * s), Math.round(h * s));
      if (kind === "sad") {
        g.rect(0, 0, W, H, "rgba(0,0,0,0.3)");
        g.stand(miner("down", f, "sad", k), lay.lx, gy);
        const sy = 150 + Math.sin(t * 0.025) * 14;
        ctx.strokeStyle = "rgba(220,220,240,0.35)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(lay.rx, 0);
        ctx.lineTo(lay.rx, sy - 30 * s);
        ctx.stroke();
        const sp = A("arana-frente" + (((t >> 3) % 4) + 1), 84, 90);
        if (sp) g.sprite(sp, lay.rx, sy);
      } else if (kind === "record") recordVein(t, lay, s, k, A);
      else wayOut(t, lay, s, k, A);
    }

    // twinkles over gold: each at its own beat, a quick flash and gone
    function twinkles(pts, t, size, A) {
      const tw = A("destello", size, size);
      if (!tw) return;
      pts.forEach(([x, y], i) => {
        const v = Math.sin(t * 0.07 + i * 2.1);
        if (v > 0.55) g.sprite(tw, x, y, { sx: (v - 0.55) * 2.2, sy: (v - 0.55) * 2.2, rot: t * 0.02 });
      });
    }
    // The record: a boulder with veins of gold on the right; the miner picks
    // at it (raised, over, strike: sparks, the rock jolts, a nugget jumps
    // out and lands by his boots), four strikes, then he holds a nugget up;
    // a glint runs along the veins, they twinkle and glow. On the left, the
    // heap of gold of the run.
    const PICK = { swing: 40, strikes: 4, show: 130 };
    function recordVein(t, lay, s, k, A) {
      const W = lay.W, gy = lay.ground;
      const cyc = PICK.swing * PICK.strikes + PICK.show, u = t % cyc;
      const strike = u < PICK.swing * PICK.strikes ? u % PICK.swing : -1, n = Math.min(PICK.strikes, Math.floor(u / PICK.swing));
      const since = strike >= 18 ? strike - 18 : -1;
      // the heap on the left, glowing and twinkling
      const hx = lay.lx, hy = gy;
      g.circle(hx, hy - 30 * s, 70 * s, g.rad(hx, hy - 30 * s, 4, 70 * s, [`rgba(255,216,74,${0.22 + 0.08 * Math.sin(t * 0.05)})`, "rgba(255,216,74,0)"]));
      const heap = A("oro-monton", 110, 74);
      if (heap) g.sprite(heap, hx, hy - 37 * s + 4 * s);
      twinkles([[hx - 30 * s, hy - 24 * s], [hx + 8 * s, hy - 52 * s], [hx + 34 * s, hy - 18 * s], [hx - 6 * s, hy - 30 * s]], t, 26, A);
      // the vein, jolting when it's struck
      const VS = 124, vx = lay.rx + 22 * s + (since >= 0 && since < 8 ? Math.sin(since * 2.4) * 2 * s * (1 - since / 8) : 0), vy = gy - (58 / 64 - 0.5) * VS * s;
      g.circle(vx, vy, 80 * s, g.rad(vx, vy, 6, 80 * s, [`rgba(255,210,80,${0.25 + 0.12 * Math.sin(t * 0.06) + (since >= 0 && since < 12 ? 0.3 * (1 - since / 12) : 0)})`, "rgba(255,210,80,0)"]));
      const vein = A("veta-grande", VS, VS);
      if (vein) g.sprite(vein, vx, vy);
      // the glint along the veins: a slanted band of light sweeping across
      const glint = A("veta-grande-brillo", VS, VS), gp = (t % 110) / 45;
      if (glint && gp < 1) {
        const x0 = vx - (VS * s) / 2, bx = x0 - 30 * s + gp * (VS + 60) * s;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(bx, vy - (VS * s) / 2);
        ctx.lineTo(bx + 22 * s, vy - (VS * s) / 2);
        ctx.lineTo(bx - 10 * s, vy + (VS * s) / 2);
        ctx.lineTo(bx - 32 * s, vy + (VS * s) / 2);
        ctx.clip();
        ctx.globalCompositeOperation = "lighter";
        g.sprite(glint, vx, vy, { alpha: 0.85 });
        ctx.restore();
      }
      const P = (x, y) => [vx + ((x - 32) / 64) * VS * s, vy + ((y - 32) / 64) * VS * s];
      twinkles([P(16, 41), P(33, 29), P(44, 52), P(53, 21), P(39, 16)], t + 40, 30, A);
      // the miner, facing the vein
      const mk = k * 0.85, mx = lay.rx - 56 * s, frame = strike < 0 ? -1 : strike < 12 ? 1 : strike < 18 ? 2 : strike < 32 ? 3 : 1;
      // the nuggets knocked out so far, by his boots; this strike's in flight
      const spots = [[-10, 2], [8, 3], [-2, 0], [16, 1]];
      for (let i = 0; i < n; i++) {
        const nu = A("pepita" + ((i % 2) + 1), 18, 15);
        if (nu) g.sprite(nu, mx + 30 * s + spots[i][0] * s, gy - 6 * s + spots[i][1] * s);
      }
      if (since >= 0 && n < PICK.strikes) {
        const q = Math.min(1, since / 26), from = P(10, 44), to = [mx + 30 * s + spots[n][0] * s, gy - 6 * s + spots[n][1] * s];
        const x = from[0] + (to[0] - from[0]) * q, y = from[1] + (to[1] - from[1]) * q - Math.sin(q * Math.PI) * 40 * s;
        const nu = A("pepita" + (((since >> 2) % 2) + 1), 18, 15);
        if (nu && q < 1) g.sprite(nu, x, y, { rot: since * 0.4 });
      }
      if (frame > 0) {
        const m = art("minero-pica" + frame, Math.round(30 * mk), Math.round(34 * mk));
        if (m) g.stand(m, mx, gy);
      } else {
        // holding a nugget up, hopping
        const hop = Math.abs(Math.sin((u - PICK.swing * PICK.strikes) * 0.12)) * 8 * s;
        g.stand(miner("down", (t >> 4) % 2, "gold", mk), mx, gy - hop);
      }
      // sparks where the pick bites: short bright streaks flying back
      if (since >= 0 && since < 12) {
        const [ix, iy] = P(8, 40), q = since / 12;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (let i = 0; i < 9; i++) {
          const ang = Math.PI * (0.65 + (i / 8) * 0.8), r0 = q * 34 * s, r1 = r0 + 7 * s * (1 - q);
          ctx.strokeStyle = i % 3 ? `rgba(255,220,120,${1 - q})` : `rgba(255,255,255,${1 - q})`;
          ctx.lineWidth = 1.6 * s * (1 - q * 0.6);
          ctx.beginPath();
          ctx.moveTo(ix + Math.cos(ang) * r0, iy + Math.sin(ang) * r0 + q * q * 20 * s);
          ctx.lineTo(ix + Math.cos(ang) * r1, iy + Math.sin(ang) * r1 + q * q * 20 * s);
          ctx.stroke();
        }
        if (since < 4) g.circle(ix, iy, 14 * s, g.rad(ix, iy, 1, 14 * s, ["rgba(255,250,220,0.9)", "rgba(255,200,80,0)"]));
        ctx.restore();
      }
    }
    // ------------------------------------------------------------ the way out
    // Dawn outside the mine, the whole screen: the sky going from night blue
    // to pink and gold, the sun coming up behind the mountains on the right,
    // the meadow; cached per width. sun 0..1: how far it's up
    function dawn(t, W, H, sun) {
      const sky = g.cached(`dc-alba-${Math.round(W)}`, W, H, (c) => {
        c.fillStyle = g.lin(0, 0, 0, H * 0.75, ["#2a3a7a", "#7a5aa0", "#e88a8a", "#ffc878"], c);
        c.fillRect(0, 0, W, H);
        c.fillStyle = g.lin(0, H * 0.7, 0, H, ["#6a9a3a", "#3a6a24", "#24461a"], c);
        c.beginPath();
        c.moveTo(0, H * 0.76);
        c.quadraticCurveTo(W * 0.5, H * 0.7, W, H * 0.75);
        c.lineTo(W, H);
        c.lineTo(0, H);
        c.fill();
      });
      ctx.drawImage(sky, 0, 0, W, H);
      // the sun, its halo, and slow rays turning from it
      const sx = W * 0.74, sy = H * 0.62 - sun * H * 0.2;
      g.circle(sx, sy, W * 0.5, g.rad(sx, sy, 10, W * 0.5, [`rgba(255,230,160,${0.55 * sun})`, `rgba(255,170,120,${0.18 * sun})`, "rgba(255,150,120,0)"]));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.002);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, l = W * 0.8, w = 0.06 + (i % 3) * 0.02;
        ctx.fillStyle = g.rad(0, 0, 20, l, [`rgba(255,240,200,${0.1 * sun})`, "rgba(255,240,200,0)"]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - w) * l, Math.sin(a - w) * l);
        ctx.lineTo(Math.cos(a + w) * l, Math.sin(a + w) * l);
        ctx.fill();
      }
      ctx.restore();
      g.circle(sx, sy, 26, g.rad(sx - 6, sy - 6, 2, 26, ["#ffffff", "#fff4c8", "#ffd27a"]));
      // the mountains in front of it
      const mk = Math.max(1, (W + 20) / 640);
      const mt = art("montanas", Math.round(640 * mk), Math.round(180 * mk));
      if (mt) ctx.drawImage(mt, -10, H * 0.765 - mt.lh, mt.lw, mt.lh);
    }
    // the swallows crossing the sky
    function swallows(t, W, H, n) {
      for (let i = 0; i < n; i++) {
        const u = ((t * (0.7 + i * 0.15) + i * 260) % (W + 200)) - 100;
        const y = H * (0.12 + i * 0.07) + Math.sin(t * 0.04 + i * 2) * 10;
        const b = art("pajaro" + (((t >> 3) + i) % 2 + 1), 28, 18);
        if (b) g.sprite(b, u, y, { sx: 0.8 + i * 0.15, sy: 0.8 + i * 0.15 });
      }
    }
    // gold dust floating in the sunlight
    function goldDust(t, W, H) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 24; i++) {
        const p = ((t * (0.15 + (i % 5) * 0.04) + i * 53) % 400) / 400;
        const x = (i * 97) % W + Math.sin(t * 0.02 + i) * 12, y = H * 0.9 - p * H * 0.7;
        const a = Math.sin(p * Math.PI) * (0.5 + 0.5 * Math.sin(t * 0.1 + i));
        g.circle(x, y, 1 + (i % 3) * 0.6, `rgba(255,230,140,${a})`);
      }
      ctx.restore();
    }
    // the four monsters' eyes in the dark of the tunnel at (x, y): they
    // blink, back away from the light (smaller, deeper) and go out; e 0..1
    const GLARE = [
      { dx: -26, dy: -28, col: "255,60,40", n: 4, r: 1.6, at: 0 }, // the spider: a cluster
      { dx: 22, dy: -40, col: "255,220,60", n: 2, r: 2.2, at: 0.15 }, // the bat
      { dx: -8, dy: 8, col: "140,255,90", n: 2, r: 2.6, at: 0.3 }, // the zombie
      { dx: 24, dy: 20, col: "160,220,255", n: 2, r: 2.4, at: 0.45 }, // the mummy
    ];
    function tunnelEyes(t, x, y, e, k) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const [i, E] of GLARE.entries()) {
        const q = U.clamp((e - E.at) / 0.45, 0, 1);
        if (q >= 1) continue;
        const sh = 1 - q * 0.6, a = 1 - q;
        if ((t + i * 37) % 140 < 8) continue; // a blink
        const ex = x + (E.dx * (1 - q * 0.5)) * k, ey = y + (E.dy * (1 - q * 0.5) - q * 6) * k;
        const pts = E.n === 4 ? [[-3, 0], [3, 0], [-1.6, -3], [1.6, -3]] : [[-4, 0], [4, 0]];
        for (const [px, py] of pts) {
          const r = E.r * sh * k;
          g.circle(ex + px * sh * k, ey + py * sh * k, r * 3, g.rad(ex + px * sh * k, ey + py * sh * k, 0, r * 3, [`rgba(${E.col},${0.5 * a})`, `rgba(${E.col},0)`]));
          g.circle(ex + px * sh * k, ey + py * sh * k, r, `rgba(${E.col},${a})`);
        }
      }
      ctx.restore();
    }
    // the cart at (x, y on the rails), the wheels turned to x
    function goldCart(x, gy, s, bob, A) {
      const CW = 100 * s, CH = 70 * s, wr = 15 * s, wy = gy - 3 * s - wr;
      const cart = A("vagoneta-oro", 100, 70);
      if (cart) g.sprite(cart, x, wy - (26 / 28 - 0.5) * CH + bob);
      const wheel = A("rueda", 30, 30);
      if (wheel) for (const ox of [-0.25, 0.25]) g.sprite(wheel, x + ox * CW, wy, { rot: x / wr });
      return wy - CH * 0.62 + bob; // the top of the gold
    }

    // The won game's full screen (the engine's ending, part 1): pitch dark
    // but for the miner's lamp at the mouth of the mine; the sun comes up,
    // daylight floods in and dazzles him (he shields his eyes, squints, peeks),
    // the monsters' eyes in the tunnel behind back away and go out; he pushes
    // the cart full of gold out along the rails, it bounces and stops, and he
    // holds a nugget up to the sun while nuggets jump out of the cart and
    // twinkle; swallows cross the sky, gold dust floats in the light.
    const OUT = { light: 40, dazzle: [44, 60, 76], push: 92, stop: 200 };
    function victory(t, lay) {
      const W = lay.W, H = lay.H, gy = H - 30, s = 1.5;
      const A = (name, w, h) => art(name, Math.round(w * s), Math.round(h * s));
      const sun = U.clamp((t - OUT.light) / 90, 0, 1), day = U.clamp((t - OUT.light) / 24, 0, 1);
      dawn(t, W, H, 0.3 + 0.7 * (1 - Math.pow(1 - sun, 2)));
      swallows(t, W, H, 3);
      // the mouth of the mine on the left, the boards torn off by it
      const mw = 220 * 1.38, mh = 260 * 1.38, mx = Math.max(mw * 0.3, W * 0.12), my = gy + 10 - mh / 2;
      const mouth = art("boca-mina", Math.round(mw), Math.round(mh));
      if (mouth) g.sprite(mouth, mx, my);
      const ox = mx + 10 * 1.38, oy = my + 46 * 1.38; // the tunnel's middle
      tunnelEyes(t, ox, oy - 10, U.clamp((t - OUT.light - 20) / 130, 0, 1), 1.6);
      const boards = A("tablas-rotas", 80, 32);
      if (boards) g.sprite(boards, mx + mw * 0.42, gy + 2);
      // the rails out of the mine, across the meadow
      const rail = art("riel", 64, 18);
      if (rail) for (let x = ox - 30; x < W + 64; x += 63) ctx.drawImage(rail, x, gy - 8, 64, 18);
      // the cart and the miner: at the mouth, pushed out, then parked
      const x0 = ox + 150, x1 = Math.max(x0 + 60, W * 0.64);
      const pu = U.clamp((t - OUT.push) / (OUT.stop - OUT.push), 0, 1);
      const ease = pu < 1 ? pu * pu * (3 - 2 * pu) : 1;
      const cx = U.lerp(x0, x1, ease);
      const bump = t > OUT.stop && t < OUT.stop + 16 ? Math.sin(((t - OUT.stop) / 16) * Math.PI * 2) * 3 * (1 - (t - OUT.stop) / 16) : 0;
      const bob = pu > 0 && pu < 1 ? Math.abs(Math.sin(cx * 0.08)) * 2.5 : 0;
      const mk = 3, ms = (n) => art(n, Math.round(30 * mk), Math.round(34 * mk));
      // the miner: in the tunnel, dazzled, pushing, then cheering with a nugget
      let m, mxp = ox, hop = 0;
      if (t < OUT.dazzle[0]) m = ms("minero-frente1");
      else if (t < OUT.push) m = ms("minero-encandilado" + (t < OUT.dazzle[1] ? 1 : t < OUT.dazzle[2] ? 2 : 3));
      else if (pu < 1) (m = ms("minero-empuja" + (((t >> 3) % 4) + 1))), (mxp = U.lerp(ox, cx - 100, Math.min(1, pu * 4)));
      else {
        mxp = x1 - 128;
        hop = Math.abs(Math.sin((t - OUT.stop) * 0.11)) * 10;
        m = ms("minero-oro" + (((t >> 4) % 2) + 1));
      }
      if (m) {
        g.shadow(mxp, gy - 2, 26, 5, 0.3);
        g.sprite(m, mxp, gy - m.lh / 2 + 4 - hop);
      }
      // the sun glints off the nugget he holds up
      if (pu >= 1 && m) {
        const nx = mxp + 19, ny = gy - m.lh + 22 - hop;
        g.circle(nx, ny, 26, g.rad(nx, ny, 0, 26, [`rgba(255,240,150,${0.5 + 0.2 * Math.sin(t * 0.2)})`, "rgba(255,220,100,0)"]));
        twinkles([[nx, ny - 4]], t, 34, A);
      }
      // dust kicked up behind the wheels while it rolls
      if (pu > 0 && pu < 1)
        for (let i = 0; i < 4; i++) {
          const q = (t * 0.05 + i / 4) % 1, px = cx - 70 - q * 30, py = gy - 8 - q * 12, r = 6 + q * 12;
          g.circle(px, py, r, g.rad(px, py, 1, r, [`rgba(200,170,120,${0.35 * (1 - q)})`, "rgba(200,170,120,0)"]));
        }
      const top = goldCart(cx + bump, gy, s, bob, A);
      twinkles([[cx - 30, top + 4], [cx + 24, top], [cx, top - 6]], t, 26, A);
      // nuggets jumping out of the cart, landing in the grass and twinkling
      if (pu >= 1) {
        const NJ = 54;
        for (let j = 0; j < 3; j++) {
          const q = (t - OUT.stop - j * 18) % NJ;
          if (t - OUT.stop - j * 18 < 0) continue;
          const u = q / 34, dir = j % 2 ? 1 : -1, n = Math.floor((t - OUT.stop - j * 18) / NJ);
          const dist = (40 + ((n * 37 + j * 23) % 50)) * dir;
          const px = cx + u * dist, py = U.lerp(top, gy - 6, Math.min(1, u)) - Math.sin(Math.min(1, u) * Math.PI) * 50;
          const nu = A("pepita" + ((j % 2) + 1), 18, 15);
          if (nu && u <= 1) g.sprite(nu, px, py, { rot: q * 0.3 });
          else if (nu) {
            g.sprite(nu, cx + dist, gy - 6, { alpha: Math.max(0, 1 - (q - 34) / 20) });
            if (q - 34 < 10) twinkles([[cx + dist, gy - 10]], 40, 26, A);
          }
        }
      }
      // the grass in front
      const grass = art("pasto-dia", 160, 36);
      if (grass) for (let x = -10; x < W + 10; x += 158) ctx.drawImage(grass, x, H - 30, 160, 36);
      goldDust(t, W, H);
      // the dark before dawn: only the lamp shines, a hole in the black
      if (day < 1) {
        const lx = mxp, ly = gy - 84;
        ctx.save();
        ctx.fillStyle = `rgba(4,3,8,${0.96 * (1 - day)})`;
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(lx, ly, 90, 0, Math.PI * 2, true);
        ctx.fill();
        ctx.fillStyle = g.rad(lx, ly, 20, 90, ["rgba(4,3,8,0)", `rgba(4,3,8,${0.96 * (1 - day)})`]);
        ctx.beginPath();
        ctx.arc(lx, ly, 90, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        g.circle(lx, ly, 10, g.rad(lx, ly, 0, 10, ["rgba(255,250,200,0.9)", "rgba(255,230,140,0)"]));
      }
      // the flash of the sunrise
      if (t >= OUT.light && t < OUT.light + 30) g.rect(0, 0, W, H, `rgba(255,248,220,${0.8 * Math.pow(1 - (t - OUT.light) / 30, 2)})`);
    }

    // The win, next to the score card: the same dawn outside the mine; the
    // miner by the parked cart holds a nugget up to the sun, the mouth of
    // the mine on the right with the last eyes going out in the dark
    function wayOut(t, lay, s, k, A) {
      const W = lay.W, H = lay.H, gy = lay.ground;
      dawn(t, W, H, 1);
      swallows(t, W, H, 2);
      const mw = 220 * s * 0.8, mh = 260 * s * 0.8, mx = lay.rx + 20 * s, my = gy + 6 * s - mh / 2;
      const mouth = art("boca-mina", Math.round(mw), Math.round(mh));
      if (mouth) g.sprite(mouth, mx, my, { flip: true });
      tunnelEyes(t, mx - 8 * s * 0.8, my + 30 * s * 0.8, 0.5 + 0.5 * Math.abs(Math.sin(t * 0.004)), s);
      const rail = A("riel", 64, 18);
      if (rail) for (let x = -10; x < mx; x += rail.lw - 1) ctx.drawImage(rail, x, gy - 8 * s, rail.lw, rail.lh);
      const top = goldCart(lay.lx + 26 * s, gy, s * 0.8, 0, A);
      twinkles([[lay.lx + 6 * s, top + 4 * s], [lay.lx + 40 * s, top]], t, 22, A);
      const hop = Math.abs(Math.sin(t * 0.11)) * 8 * s;
      g.stand(miner("down", (t >> 4) % 2, "gold", k * 0.8), lay.lx - 30 * s, gy - hop);
      goldDust(t, W, H);
    }

    // How to play: the miner and his lamp, the monsters, the power-ups
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 366;
      // fit between the on-screen controls when the screen is narrow
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(6,4,12,0.6)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(26,18,14,0.95)" });
      g.text("DARK CAVE", DW / 2, 34, {
        size: 36, align: "center",
        color: g.lin(0, 16, 0, 52, ["#fff6c0", "#ffb21f", "#ff5a2a"]),
        stroke: "#2a140a", strokeWidth: 8,
      });
      // the miner, the controls and the lamp
      g.sprite(miner("down", (st.t >> 3) % 4, null, 1.3), 52, 82);
      g.text("TU MINERO", 84, 70, { size: 12, color: "#ffc88a", shadow: false });
      g.text("cruceta mover   ·   A / B poner dinamita", 84, 89, { size: 14, weight: 600, color: "#fff2e0", shadow: false });
      g.text("Las minas están a oscuras: tu lámpara alumbra hacia donde mirás, y las explosiones también.", 84, 106, { size: 10.5, weight: 600, color: "#ffe680", shadow: false });
      // the monsters
      g.text("MONSTRUOS", 24, 134, { size: 12, color: "#ffc88a", shadow: false });
      const fr = (st.t >> 4) % 2;
      const mons = [["arana", "Araña", "lenta"], ["murcielago", "Murciélago", "rápido y loco"], ["zombie", "Zombie", "te persigue"], ["momia", "Momia", "aguanta 2 explosiones"], ["muki", "Muki", "desde el nivel 10"]];
      mons.forEach(([type, name, desc], i) => {
        const x = DW / 2 + (i - 2) * 112, E = ENEMY[type] || { color: "#9ff4ff" };
        // the illustration, walking towards us (the code-drawn one without it)
        const ill = art(`${type}-frente${((st.t >> 3) % 4) + 1}`, 40, 43);
        if (ill) g.sprite(ill, x, 158);
        else g.sprite(enemySprite(type, fr), x, 160);
        g.text(name, x, 188, { size: 13, align: "center", color: E.color, shadow: false });
        g.text(E.pts ? E.pts + " pts · " + tr(desc) : tr(desc), x, 203, { size: 10, weight: 600, align: "center", color: "#e8d8c8", shadow: false, max: 110 });
        if (!E.pts) g.text("no muere · come dinamita", x, 216, { size: 10, weight: 600, align: "center", color: "#9ff4ff", shadow: false, max: 110 });
      });
      // the power-ups
      g.text("MEJORAS (escondidas en los bloques; al morir perdés una de cada)", 24, 228, { size: 12, color: "#ffc88a", shadow: false });
      const info = [["bomb", "Dinamita", "una más a la vez"], ["fire", "Fuego", "explosión más larga"], ["speed", "Velocidad", "caminás más rápido"], ["light", "Luz", "lámpara más potente"]];
      info.forEach(([kind, name, desc], i) => {
        const x = DW / 2 + (i - 1.5) * 128;
        g.sprite(itemSprite(kind), x, 252);
        g.text(name, x, 274, { size: 13, align: "center", color: "#fff2e0", shadow: false });
        g.text(desc, x, 288, { size: 10, weight: 600, align: "center", color: "#e8d8c8", shadow: false });
      });
      g.text("Eliminá a todos los monstruos (al Muki no hace falta) y escapá por la cueva escondida bajo un bloque:", DW / 2, 305, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      g.text("está tapada con tablas hasta que no quede ninguno. ¡Cuidado con tu propia explosión!", DW / 2, 318, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      g.text("Para frenar al Muki, dejale una dinamita en el camino: se la come y queda aturdido 5 segundos.", DW / 2, 331, { size: 10.5, weight: 600, align: "center", color: "#9ff4ff", shadow: false });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 350, { size: 16, align: "center", color: "#7dff9a" });
      ctx.restore();
    }

    // test hook: lets automated tests set up situations
    return { update, draw, ending, victory, intro: () => !!st.intro, _peek: () => ({ st, get player() { return player; }, get enemies() { return enemies; }, get bombs() { return bombs; }, get grid() { return grid; }, get explosions() { return explosions; }, get muki() { return muki; }, get items() { return items; } }) };
  }

  Retro.register({
    id: "darkcave",
    art: "darkcave",
    title: "DARK CAVE",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#ffd890", sad: ["TE TRAGÓ LA MINA", "La oscuridad se quedó con tu lámpara"], record: ["¡MINERO LEGENDARIO!", "No saliste, pero te llevás oro de récord"], win: "Saliste de la mina más profunda con todo el oro" },
    // unlocked by clearing level 20 (or with the cheat); its run is saved per level
    hardcore: {
      unit: "nivel",
      unlocked: () => Retro.full() && (Retro.store.get("darkcave.hardcore", false) || Retro.cheat()),
      save: () => Retro.store.get("darkcave.hcsave", null),
    },
    // the power-ups add up from level to level: the level picker can start it all over
    resettable: true,
    desc: "Dinamita en minas oscuras",
    color: "#ff8a3d",
    // the loading screen: the miner walking along the bar, his lamp lit
    runner: { frames: ["darkcave-minero-lado1", "darkcave-minero-lado2", "darkcave-minero-lado3", "darkcave-minero-lado4"], w: 56, h: 63, fps: 9, dy: 1 },
    music,
    levels: MAPS.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js),
    // the code-drawn one below while it isn't loaded
    iconArt: "darkcave-icono",
    icon(c, w, h) {
      const ill = g.asset("darkcave-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        c.drawImage(ill, (w - 160 * k) / 2, (h - 64 * k) / 2, 160 * k, 64 * k);
        return;
      }
      const t = THEMES[0];
      for (let y = 0; y < h; y += 20) for (let x = 0; x < w; x += 20) {
        c.fillStyle = ((x + y) / 20) % 2 ? t.a : t.b;
        c.fillRect(x, y, 20, 20);
      }
      const draw = (img, x, y, k) => c.drawImage(img, x - (img.lw * k) / 2, y - (img.lh * k) / 2, img.lw * k, img.lh * k);
      draw(hardTile(0), w * 0.15, h * 0.3, 1.2);
      draw(softTile(0), w * 0.85, h * 0.3, 1.2);
      draw(hardTile(0), w * 0.85, h * 0.75, 1.2);
      g.rrect(w * 0.3, h * 0.6, w * 0.4, 12, 6, "rgba(255,120,30,0.85)", null, 0, c);
      g.circle(w * 0.5, h * 0.64, 12, "#ffb21f", null, 0, c);
      g.circle(w * 0.5, h * 0.64, 6, "#fff6c8", null, 0, c);
      dynamite(c, w * 0.5, h * 0.82, 1.3);
      draw(playerSprite("down", 0), w * 0.33, h * 0.36, 1.3);
      draw(enemySprite("arana", 0), w * 0.68, h * 0.4, 1.2);
    },
  });
})();
