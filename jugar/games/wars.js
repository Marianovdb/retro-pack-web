// WARS — protect your base from waves of enemy tanks.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;
  const T = 26, S = 13, N = 13, CN = 26; // tile, sub-cell, tiles per side, cells per side
  const F = N * T;
  const FY = (H - F) / 2;
  const TS = 26; // tank size
  const EMPTY = 0, BRICK = 1, STEEL = 2, RUBBLE = 3, TREE = 4;
  // a mound of rubble (S on the map) takes this many shots, yours or theirs;
  // the only thing that never breaks is the core's armour (¡MURALLA!)
  const RUBBLE_HP = 30;

  // "Single Steel Bastion" (0:18.4 to 1:34, from its first drum hit): a recorded track, looped by the engine
  const music = { file: "music/wars.mp3" };

  const MAPS = Retro.LEVELS.wars;

  const TYPES = {
    basico: { speed: 0.7, bullet: 3.6, hp: 1, pts: 100 },
    rapido: { speed: 1.35, bullet: 3.6, hp: 1, pts: 200 },
    potente: { speed: 0.9, bullet: 6, hp: 1, pts: 300 },
    blindado: { speed: 0.7, bullet: 4, hp: 4, pts: 400 },
  };
  // your engine (driving: motor1/motor2 in turns; standing: ralenti), and
  // the enemies' shots, one per kind of tank, a little softer than yours
  Object.assign(Retro.SFX, {
    // a shot into rubble: a dull thud and gravel; the mound coming down
    escombro: [{ w: "tri", f: 130, f2: 60, d: 0.08, v: 0.3 }, { n: 1, d: 0.1, v: 0.18, f: 1100, f2: 250 }],
    derrumbe: [{ n: 1, d: 0.5, v: 0.36, f: 1600, f2: 120 }, { w: "tri", f: 90, f2: 40, d: 0.35, v: 0.35 }, { n: 1, d: 0.25, v: 0.14, f: 4000, f2: 900, t: 0.12 }],
    motor1: [{ w: "p25", f: 150, d: 0.07, v: 0.07 }],
    motor2: [{ w: "p25", f: 175, d: 0.07, v: 0.07 }],
    ralenti: [{ w: "p25", f: 98, f2: 92, d: 0.12, v: 0.045 }],
    // your mine: laid with a metal clunk; blowing up under a tank
    "mina-pone": [{ w: "p50", f: 220, f2: 140, d: 0.06, v: 0.14 }, { w: "tri", f: 520, d: 0.04, v: 0.1, t: 0.06 }],
    "mina-explota": [{ n: 1, d: 0.6, v: 0.5, f: 1800, f2: 80 }, { w: "tri", f: 110, f2: 30, d: 0.5, v: 0.45 }],
    "tiro-pulso": [{ w: "p25", f: 1100, f2: 260, d: 0.11, v: 0.12 }],
    "tiro-laser": [{ w: "p12", f: 1900, f2: 600, d: 0.09, v: 0.1 }, { w: "p25", f: 2400, f2: 1200, d: 0.05, v: 0.05, t: 0.02 }],
    "tiro-torpedo": [{ w: "p50", f: 420, f2: 90, d: 0.18, v: 0.15 }, { n: 1, d: 0.14, v: 0.12, f: 1400, f2: 200 }],
    // the Potente's missile: the launch, the warning beeps over the mark and
    // the whistle as it comes down
    "misil-sale": [{ n: 1, d: 0.35, v: 0.2, f: 600, f2: 3000 }, { w: "p25", f: 180, f2: 520, d: 0.3, v: 0.08 }],
    "misil-aviso": [{ w: "p12", f: 1760, d: 0.05, v: 0.09 }],
    "misil-cae": [{ w: "p25", f: 2600, f2: 500, d: 0.5, v: 0.1 }, { n: 1, d: 0.5, v: 0.05, f: 4000, f2: 1200 }],
    "tiro-riel": [{ w: "p12", f: 2600, f2: 1400, d: 0.05, v: 0.1 }, { n: 1, d: 0.06, v: 0.08, f: 6000, hp: 1 }, { w: "p50", f: 300, f2: 80, d: 0.1, v: 0.1, t: 0.02 }],
  });
  // the keys are the original power-ups; what the player sees is the label
  const POWERS = {
    estrella: { color: "#ffd23f", label: "¡SOBRECARGA!" },
    casco: { color: "#7fe0ff", label: "¡ESCUDO!" },
    reloj: { color: "#b06cff", label: "¡PULSO EMP!" },
    granada: { color: "#ff5a5a", label: "¡BOMBARDEO!" },
    pala: { color: "#c8d2e4", label: "¡MURALLA!" },
    tanque: { color: "#7dff9a", label: "+1 VIDA" },
    mina: { color: "#ff9a3a", label: "+1 MINA" },
  };
  const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  // ---------------------------------------------------------------- sprites
  // The illustrations (web/assets/wars, tools/art/wars.js); every
  // sprite falls back to the code-drawn one below while they aren't loaded.
  const art = (name, w, h, pal) => g.asset("wars/" + name, w, h, pal);
  // four districts of the city, five levels each: rooftops and asphalt
  const DISTRICTS = [
    { roof: ["#5a6478", "#343c52", "#ff9a46"], street: ["#22262f", "#d8d8c8"] }, // centro
    { roof: ["#4a6a7a", "#2a4050", "#5ad8ff"], street: ["#1e2a32", "#ffd23f"] }, // puerto
    { roof: ["#6a5a4a", "#3e342a", "#ffd23f"], street: ["#2a2622", "#e8c86a"] }, // zona industrial
    { roof: ["#8a4a4a", "#5a2a2a", "#7dff9a"], street: ["#262a26", "#f0f0e8"] }, // barrio residencial
  ];
  {
    const roof = {}, street = {};
    DISTRICTS.forEach((d, i) => {
      roof["d" + i] = { c1: d.roof[0], c2: d.roof[1], c3: d.roof[2] };
      street["d" + i] = { c1: d.street[0], c2: d.street[1] };
    });
    const P = {};
    for (let m = 0; m < 16; m++) P["techo-" + m] = roof;
    for (const k of ["asfalto", "linea", "senda", "flecha", "alcantarilla", "quemado", "holograma"]) P["calle-" + k] = street;
    Retro.assets.palettes.wars = P;
  }
  // mostly plain asphalt, with markings and battle scars here and there
  const STREETS = [...Array(14).fill("asfalto"), "linea", "linea", "senda", "flecha", "alcantarilla", "quemado", "quemado", "holograma"];
  // every ~15 seconds one of the Potente tanks fires a missile at where you
  // stand: the spot is marked on the street and it lands MISSILE_FALL frames
  // later; it only hurts you (it's there to keep you moving)
  const MISSILE_EVERY = 900, MISSILE_FALL = 96, MISSILE_R = T * 0.9;
  const SHOT_OF = { basico: "pulso", rapido: "laser", potente: "torpedo", blindado: "riel" };
  // Hover tanks, drawn pointing up; every kind has its own hull. frame 0/1
  // pulses the thrusters, plates is how many armour plates are left.
  const LOOKS = {
    player: { hull: ["#fff0a0", "#ffd23f", "#b8800c"], dark: "#3a2c10", neon: "#7fe8ff" },
    basico: { hull: ["#c8d2e8", "#8a96b0", "#4a5470"], dark: "#1e2434", neon: "#9ab8ff" },
    rapido: { hull: ["#9af8ec", "#3fd8c8", "#147868"], dark: "#0c2a28", neon: "#7fffe8" },
    potente: { hull: ["#d8b8ff", "#9a6ae0", "#4a2a90"], dark: "#1e1038", neon: "#e07aff" },
    blindado: { hull: ["#ffb0a0", "#d84a4a", "#7a1818"], dark: "#2a0c0c", neon: "#ff6a4a" },
  };
  // the drawn fallback, used only until the illustrations load: tracks, a hull,
  // a turret and the gun, with each tank's own proportions
  const SHAPES = {
    player: { tw: 5.5, hw: 18, tr: 6.5, bw: 2.4, bl: 16 },
    basico: { tw: 5, hw: 16, tr: 6, bw: 2.2, bl: 10 },
    rapido: { tw: 3.5, hw: 12, tr: 4, bw: 1.6, bl: 14 },
    potente: { tw: 6, hw: 20, tr: 8, bw: 4, bl: 15 },
    blindado: { tw: 5.5, hw: 18, tr: 7, bw: 2, bl: 14, twin: true },
  };
  function tankSprite(kind, frame, plates) {
    return g.cached(`tq-${kind}-${frame}-${plates || 0}`, 32, 34, (c) => {
      const L = LOOKS[kind], S = SHAPES[kind], cx = 16, cy = 19;
      // tracks with links that move between frames
      for (const s of [-1, 1]) {
        const x = cx + s * (S.hw / 2 + S.tw / 2 - 1) - S.tw / 2;
        g.rrect(x, cy - 13, S.tw, 26, 2, "#24242a", "rgba(10,10,20,0.8)", 0.8, c);
        c.fillStyle = "#6a6a72";
        for (let y = cy - 12 + (frame ? 1 : 0); y < cy + 12; y += 2) c.fillRect(x + 0.6, y, S.tw - 1.2, 1);
      }
      g.rrect(cx - S.hw / 2, cy - 12, S.hw, 24, 2.5, g.lin(cx - S.hw / 2, 0, cx + S.hw / 2, 0, [L.hull[0], L.hull[1], L.hull[2]], c), "rgba(10,10,20,0.8)", 1, c);
      g.rrect(cx - S.hw / 2 + 1, cy - 10, S.hw - 2, 1.2, 0.5, L.neon, null, 0, c);
      for (const dx of S.twin ? [-2, 2] : [0]) g.rrect(cx + dx - S.bw / 2, cy - S.bl - 1, S.bw, S.bl, 0.8, g.lin(0, 0, 0, 1, ["#e8ecf4", "#6a7080"], c), "rgba(10,10,20,0.8)", 0.6, c);
      g.circle(cx, cy + 1, S.tr, g.lin(cx - S.tr, 0, cx + S.tr, 0, [L.hull[0], L.hull[2]], c), "rgba(10,10,20,0.8)", 1, c);
      g.circle(cx + S.tr * 0.35, cy + 1 + S.tr * 0.3, S.tr * 0.3, L.dark, null, 0, c);
      if (kind === "blindado") for (let i = 0; i < Math.min(plates || 0, 3); i++) {
        const [s, y] = [[-1, -5], [1, -5], [-1, 4]][i];
        g.rrect(cx + s * 11 - 2, cy + y, 4, 7, 1, "#c86a50", "rgba(10,10,20,0.7)", 0.8, c);
      }
    });
  }
  // energy panel: breaks like brick
  // the panel looks more broken the more of its neighbours are gone (1-4)
  function brickCell(damage) {
    const img = art("panel" + (damage || 1), S, S);
    if (img) return img;
    return g.cached("tq-brick", S, S, (c) => {
      g.rrect(0.5, 0.5, S - 1, S - 1, 2, g.lin(0, 0, 0, S, ["#56607c", "#343c52"], c), null, 0, c);
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.fillRect(1.5, 1, S - 3, 1.2);
      c.strokeStyle = "rgba(255,150,70,0.95)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(1, S / 2);
      c.lineTo(S - 1, S / 2);
      c.moveTo(S / 2, 1);
      c.lineTo(S / 2, S / 2);
      c.stroke();
      c.strokeStyle = "rgba(255,170,90,0.35)";
      c.beginPath();
      c.moveTo(2.5, 3);
      c.lineTo(4.5, 3);
      c.lineTo(4.5, 5);
      c.moveTo(9, S - 3);
      c.lineTo(11, S - 3);
      c.stroke();
      g.circle(S - 3, 3, 0.9, "#ffb070", null, 0, c);
    });
  }
  // an armour plate of the core's fort, while the art isn't loaded
  function steelCell() {
    return g.cached("tq-steel", S, S, (c) => {
      g.rrect(0.5, 0.5, S - 1, S - 1, 2, g.lin(0, 0, S, S, ["#e8eef6", "#9aa4b4", "#5a6272"], c), "#3a4250", 1, c);
      for (const [x, y] of [[3, 3], [S - 3, 3], [3, S - 3], [S - 3, S - 3]]) g.circle(x, y, 0.9, "#e8eef6", null, 0, c);
    });
  }
  // holographic camo net
  function treeCell(f) {
    const img = art("holo" + ((f || 0) + 1), S, S);
    if (img) return img;
    return g.cached("tq-tree", S, S, (c) => {
      c.fillStyle = "rgba(40,200,110,0.55)";
      c.fillRect(0, 0, S, S);
      c.strokeStyle = "rgba(160,255,190,0.85)";
      c.lineWidth = 0.9;
      const r = 3.2;
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 3; col++) {
          const x = col * 5.5 + (row % 2) * 2.7, y = row * 4.8 + 1.5;
          c.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          }
          c.closePath();
          c.stroke();
        }
    });
  }
  // floor plate with a faint neon grid (one per tile)
  function floorTile(v) {
    const img = v && art("piso" + v, T, T);
    if (img) return img;
    return g.cached("tq-floor", T, T, (c) => {
      c.fillStyle = g.lin(0, 0, T, T, ["#1c2232", "#161a28"], c);
      c.fillRect(0, 0, T, T);
      c.strokeStyle = "rgba(90,200,255,0.12)";
      c.lineWidth = 1;
      c.strokeRect(0.5, 0.5, T - 1, T - 1);
      c.strokeStyle = "rgba(255,255,255,0.04)";
      c.beginPath();
      c.moveTo(T / 2, 2);
      c.lineTo(T / 2, T - 2);
      c.moveTo(2, T / 2);
      c.lineTo(T - 2, T / 2);
      c.stroke();
      for (const [x, y] of [[2.5, 2.5], [T - 2.5, 2.5], [2.5, T - 2.5], [T - 2.5, T - 2.5]]) g.circle(x, y, 0.8, "rgba(140,220,255,0.35)", null, 0, c);
    });
  }
  function hexPath(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }
  // power-ups: holographic hex capsules
  function powerSprite(kind) {
    const img = art("capsula-" + kind, 28, 28);
    if (img) return img;
    return g.cached("tq-pw-" + kind, 28, 28, (c) => {
      const col = POWERS[kind].color;
      hexPath(c, 14, 14, 13);
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.fill();
      hexPath(c, 14, 13.5, 12);
      c.fillStyle = g.rad(11, 9, 1, 14, ["#ffffff", col, "rgba(20,20,40,0.9)"], c);
      c.fill();
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.4;
      c.stroke();
      c.fillStyle = "#16142a";
      c.strokeStyle = "#16142a";
      c.lineWidth = 2;
      c.lineCap = "round";
      c.lineJoin = "round";
      if (kind === "estrella") {
        // overcharge: chevrons up
        for (const y of [11, 17]) {
          c.beginPath();
          c.moveTo(8.5, y + 2);
          c.lineTo(14, y - 3);
          c.lineTo(19.5, y + 2);
          c.stroke();
        }
      } else if (kind === "casco") {
        hexPath(c, 14, 14, 6.5);
        c.stroke();
        hexPath(c, 14, 14, 3);
        c.fill();
      } else if (kind === "reloj") {
        // EMP: a bolt in a ring
        c.beginPath();
        c.arc(14, 14, 7, 0, Math.PI * 2);
        c.lineWidth = 1.6;
        c.stroke();
        c.beginPath();
        c.moveTo(15.5, 7.5);
        c.lineTo(10.5, 15);
        c.lineTo(14, 15);
        c.lineTo(12.5, 20.5);
        c.lineTo(17.5, 12.5);
        c.lineTo(14, 12.5);
        c.closePath();
        c.fill();
      } else if (kind === "granada") {
        // air strike: a missile
        c.save();
        c.translate(14, 14);
        c.rotate(Math.PI / 4);
        g.rrect(-2.5, -8, 5, 14, 2.5, "#16142a", null, 0, c);
        c.beginPath();
        c.moveTo(-2.5, 3);
        c.lineTo(-5.5, 7);
        c.lineTo(5.5, 7);
        c.lineTo(2.5, 3);
        c.fill();
        c.restore();
      } else if (kind === "pala") {
        // wall: two armour plates
        g.rrect(7, 8, 6.5, 12, 1.5, "#16142a", null, 0, c);
        g.rrect(14.5, 8, 6.5, 12, 1.5, "#16142a", null, 0, c);
      } else {
        c.drawImage(tankSprite("player", 0), 6, 5, 16, 17);
      }
    });
  }

  // ---------------------------------------------------------------- game
  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = {
      score: 0, lives: 3, level: api.level || 1, t: 0, banner: 0, bannerText: "", sub: "",
      clearT: 0, overT: 0, freeze: 0, shovel: 0, shake: 0, grace: 0,
    };
    // hardcore (see the engine): one run, saved at the start of every level
    const HC = api.hardcore(st);
    // how tough the enemies are: the level within its lap of 20 (hardcore
    // starts over at 1 every lap), 8 levels more on every lap after the first
    const tough = () => ((st.level - 1) % 20) + 1 + Math.floor((st.level - 1) / 20) * 8;
    let cells, base, player, enemies, bullets, queue, spawns, spawnT, spawnIdx, power, rings, killed;
    let orig; // the map as it started, to show which buildings got hit
    // the mounds of rubble, by tile: shots left, and a little shake when hit
    let rubble = [], rubbleT = [];
    let flashes = [];
    // looks only: explosions, plates flying off, bolt splashes
    let effects = [];
    // looks only too: the burnt-out wrecks the tanks leave (the others drive
    // over them), and the black smoke rising from them
    let wrecks = [], smoke = [];
    let stars = 0; // player upgrades kept between levels
    // the shield power-up: stays on (between levels too) until a shell
    // breaks it; picking up another one only gives the points
    let armor = false;
    // anti-tank mines: B lays one (as many on the map at once as mine
    // power-ups you've picked up; dying takes one away, and one cannon
    // upgrade too, like in Dark Cave); an enemy tank driving onto one goes up with it
    let minesMax = 0, mines = [];
    let lost = []; // what the last death took, shown when you come back
    let missiles = [], missileT = MISSILE_EVERY;
    // starting on a level you've cleared the one before: the upgrades you had then
    {
      const sv = !HC.on && Retro.upgrades.get("wars", st.level);
      if (sv) ({ stars, armor, minesMax } = sv);
    }

    const FORT = [[5, 11], [6, 11], [7, 11], [5, 12], [7, 12]];

    // the streets and buildings are drawn once into a layer, again only when
    // the map changes (layerV counts the changes)
    let layerV = 0, layer = null, layerKey = "";
    function setTile(tx, ty, v) {
      layerV++;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) cells[ty * 2 + dy][tx * 2 + dx] = v;
    }

    function loadLevel() {
      const def = MAPS[(st.level - 1) % MAPS.length];
      const map = def.map;
      api.reached(st.level);
      cells = [];
      for (let i = 0; i < CN; i++) cells.push(new Uint8Array(CN));
      map.forEach((row, ty) =>
        [...row].forEach((ch, tx) => {
          const v = { B: BRICK, S: RUBBLE, T: TREE }[ch];
          if (v) setTile(tx, ty, v);
        })
      );
      rubble = map.map((row) => [...row].map((ch) => (ch === "S" ? RUBBLE_HP : 0)));
      rubbleT = map.map((row) => [...row].map(() => 0));
      orig = cells.map((r) => r.slice());
      layerV++;
      base = { x: 6 * T, y: 12 * T, alive: true };
      bullets = [];
      enemies = [];
      rings = [];
      wrecks = [];
      smoke = [];
      power = null;
      mines = [];
      missiles = [];
      missileT = MISSILE_EVERY + U.irnd(-120, 120);
      killed = 0;
      st.freeze = 0;
      st.shovel = 0;
      st.grace = 0;
      // enemy line-up
      // gradually tougher line-up: 20 tanks per level
      const lv = tough();
      const nArmor = lv < 3 ? 0 : Math.min(8, Math.floor((lv - 1) / 2));
      const nPower = lv < 2 ? 0 : Math.min(6, Math.floor(lv / 2));
      const nFast = Math.min(6, 2 + Math.floor(lv / 3));
      const mix = { basico: Math.max(0, 20 - nArmor - nPower - nFast), rapido: nFast, potente: nPower, blindado: nArmor };
      queue = [];
      for (const [k, n] of Object.entries(mix)) for (let i = 0; i < n; i++) queue.push(k);
      queue = queue.slice(0, 20).sort(() => Math.random() - 0.5);
      while (queue.length < 20) queue.push("basico");
      spawns = [];
      spawnT = 30;
      spawnIdx = 0;
      spawnPlayer();
      st.banner = 110;
      st.bannerText = HC.tag() + tr("NIVEL {n}", { n: st.level });
      st.sub = def.name;
    }

    // ---- how the enemy tanks find the core: every tile knows how far it is
    // from a spot where a tank can fire at the core (the column above it, the
    // row beside it), going round craters and rubble and through buildings
    // (they shoot them down, which takes a while). Recomputed when the map
    // changes. Each time a tank reaches a tile it takes the way down this
    // map most of the time (more often in later levels) and otherwise wanders.
    let flow = null, flowV = -1;
    const navOdds = () => Math.min(0.85, 0.6 + tough() * 0.0125);
    const tileCost = (tx, ty) => {
      let brick = false;
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const v = cells[ty * 2 + dy][tx * 2 + dx];
          if (v === TREE || v === STEEL) return Infinity;
          if (v === RUBBLE) return 40;
          if (v === BRICK) brick = true;
        }
      return brick ? 6 : 1;
    };
    const isAim = (tx, ty) => (tx === 6 && ty <= 10) || (ty === 12 && tx !== 6 && tx !== 5 && tx !== 7);
    function flowField() {
      if (flow && flowV === layerV) return flow;
      flowV = layerV;
      flow = [];
      for (let i = 0; i < N; i++) flow.push(new Array(N).fill(Infinity));
      // the spots right next to the fort first; the rest of the column above
      // is a spot too, but further (the closer, the surer the shot)
      const open = [];
      const push = (x, y, d) => {
        if (d < flow[y][x]) (flow[y][x] = d), open.push([d, x, y]);
      };
      for (const [x, y] of [[6, 10], [4, 12], [8, 12]]) if (tileCost(x, y) < Infinity) push(x, y, 0);
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
        const [d, x, y] = open.splice(bi, 1)[0];
        if (d > flow[y][x]) continue;
        for (const [dx, dy] of DV) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N || (ny >= 11 && nx >= 5 && nx <= 7)) continue;
          // the cost of leaving a tile to get where it already is
          const c = tileCost(x, y);
          if (c < Infinity && tileCost(nx, ny) < Infinity) push(nx, ny, d + c);
        }
      }
      return flow;
    }
    // the way to go from a tile: a direction, "aim" when it's a firing spot
    function navDir(tx, ty) {
      const f = flowField();
      if (f[ty] && f[ty][tx] === 0 && isAim(tx, ty)) return "aim";
      let best = -1, bd = f[ty] ? f[ty][tx] : Infinity;
      DV.forEach(([dx, dy], d) => {
        const nx = tx + dx, ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) return;
        const v = f[ny][nx] + Math.random() * 0.5;
        if (v < bd) (bd = v), (best = d);
      });
      return best;
    }
    const aimDir = (tx) => (tx === 6 ? 2 : tx < 6 ? 1 : 3);
    // is it facing a building (that it can shoot down)?
    function facesBuilding(e) {
      const [dx, dy] = DV[e.dir];
      const px = dx > 0 ? e.x + TS + 2 : dx < 0 ? e.x - 2 : null, py = dy > 0 ? e.y + TS + 2 : dy < 0 ? e.y - 2 : null;
      const pts = dx ? [[px, e.y + 3], [px, e.y + TS - 3]] : [[e.x + 3, py], [e.x + TS - 3, py]];
      return pts.some(([x, y]) => {
        const v = cellAt(Math.floor(x / S), Math.floor(y / S));
        return v === BRICK || v === RUBBLE;
      });
    }

    function spawnPlayer() {
      player = { x: 4 * T, y: 12 * T, dir: 0, alive: true, shield: 180, frame: 0, moving: false, cool: 0, dead: 0 };
    }

    // --- collision helpers
    const cellAt = (cx, cy) => (cx < 0 || cy < 0 || cx >= CN || cy >= CN ? STEEL : cells[cy][cx]);
    function rectFree(x, y, w, h, self) {
      if (x < 0 || y < 0 || x + w > F || y + h > F) return false;
      const c0 = Math.floor(x / S), c1 = Math.floor((x + w - 0.01) / S);
      const r0 = Math.floor(y / S), r1 = Math.floor((y + h - 0.01) / S);
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const v = cells[r][c];
          if (v !== EMPTY) return false;
        }
      if (x < base.x + T && x + w > base.x && y < base.y + T && y + h > base.y) return false;
      const all = player.alive ? enemies.concat([player]) : enemies;
      for (const o of all) {
        if (o === self) continue;
        const nowOver = x < o.x + TS && x + w > o.x && y < o.y + TS && y + h > o.y;
        const wasOver = self && self.x < o.x + TS && self.x + TS > o.x && self.y < o.y + TS && self.y + TS > o.y;
        if (nowOver && !wasOver) return false;
      }
      return true;
    }

    // turning snaps the tank to the half-tile grid across its new way; an
    // enemy that turned without it ran a fraction of a pixel off the grid,
    // never "reached" a tile again and lost its way to the core, going back
    // and forth on the same spot (mostly the Potente, at 0.9 a frame)
    function turnTank(tk, dir) {
      if (dir === tk.dir) return;
      if (dir % 2 === 0) tk.x = Math.round(tk.x / S) * S;
      else tk.y = Math.round(tk.y / S) * S;
      tk.dir = dir;
    }
    function moveTank(tk, dir, sp) {
      turnTank(tk, dir);
      const [dx, dy] = DV[dir];
      const nx = tk.x + dx * sp, ny = tk.y + dy * sp;
      if (rectFree(nx, ny, TS, TS, tk)) {
        tk.x = nx;
        tk.y = ny;
        tk.frame += sp;
        return true;
      }
      return false;
    }

    function fire(tk, speed, owner) {
      const [dx, dy] = DV[tk.dir];
      // the armored tank, and you with the cannon at its best, break rubble twice as fast
      const heavy = owner === "p" ? stars >= 2 : tk.type === "blindado";
      bullets.push({ x: tk.x + TS / 2 + dx * 14, y: tk.y + TS / 2 + dy * 14, dir: tk.dir, speed, owner, from: tk, heavy });
      tk.shot = 6;
      // an enemy's shot sounds softer the farther it is from you; no more
      // than two at once
      if (owner === "e") {
        if (shotSfx.t !== st.t) shotSfx = { t: st.t, n: 0 };
        if (shotSfx.n++ < 2) {
          const d = Math.hypot(tk.x - player.x, tk.y - player.y);
          api.sfx("tiro-" + SHOT_OF[tk.type], U.clamp(1 - d / 500, 0.6, 1));
        }
      }
    }
    let shotSfx = { t: -1, n: 0 };

    // big: a ball of fire with a hot flash, burning debris and soot, a
    // shock wave; small: neon sparks where a shot hits
    function explodeAt(x, y, big) {
      if (big) {
        parts.burst(x, y, 22, ["#fff6c0", "#ffd23f", "#ff8a2a", "#e0401a"], { speed: 3.6, life: 34 });
        parts.burst(x, y, 10, ["#3a3434", "#24201e", "#5a524c"], { speed: 2.2, up: 1, gravity: 0.12, life: 44 });
        rings.push({ x, y, t: 20, max: 20, r: 32, col: "#ffc890" });
        flashes.push({ x, y, t: 8 });
        effects.push({ kind: "explosion", x, y, t: 0, life: 40 });
        return;
      }
      parts.burst(x, y, 8, ["#ffffff", "#7fe8ff", "#ff5ad8", "#ffd23f"], { speed: 2, life: 20 });
      rings.push({ x, y, t: 12, max: 12, r: 12 });
      effects.push({ kind: "impacto", x, y, t: 0, life: 8 });
    }
    function leaveWreck(tk, kind) {
      wrecks.push({ kind, x: tk.x + TS / 2, y: tk.y + TS / 2, dir: tk.dir, t: 0, seed: wrecks.length * 7 });
    }

    function hitBrick(b, cx, cy) {
      layerV++;
      // destroy a 2-cell wide strip across the bullet's path
      if (b.dir % 2 === 0) {
        const c0 = Math.floor((b.x - S) / S);
        for (let c = c0; c <= c0 + 2; c++) {
          if (c < 0 || c >= CN) continue;
          const left = c * S, right = left + S;
          if (right > b.x - S && left < b.x + S && cells[cy][c] === BRICK) cells[cy][c] = EMPTY;
        }
      } else {
        const r0 = Math.floor((b.y - S) / S);
        for (let r = r0; r <= r0 + 2; r++) {
          if (r < 0 || r >= CN) continue;
          const top = r * S, bot = top + S;
          if (bot > b.y - S && top < b.y + S && cells[r][cx] === BRICK) cells[r][cx] = EMPTY;
        }
      }
    }

    // a shot into a mound of rubble knocks a bit off; the last one brings it down
    function hitRubble(tx, ty, mine, dmg = 1) {
      const cx = tx * T + T / 2, cy = ty * T + T / 2;
      rubbleT[ty][tx] = 8;
      parts.burst(cx, cy, 6, ["#c8c0b0", "#8a8478", "#a8503a", "#5a544c"], { speed: 1.8, life: 22 });
      if ((rubble[ty][tx] -= dmg) > 0) {
        if (mine) api.sfx("escombro");
        return;
      }
      setTile(tx, ty, EMPTY);
      parts.burst(cx, cy, 26, ["#d8d0c0", "#a8a294", "#8a8478", "#a8503a"], { speed: 2.6, life: 40 });
      rings.push({ x: cx, y: cy, t: 18, max: 18, r: 22 });
      st.shake = Math.max(st.shake, 4);
      api.sfx("derrumbe");
    }

    function killEnemy(e) {
      e.hp--;
      if (e.bonus) {
        e.bonus = false;
        spawnPower();
      }
      if (e.hp > 0) {
        // an armour plate flies off in a shower of sparks
        const s = e.hp % 2 ? 1 : -1;
        effects.push({ kind: "placa", x: e.x + TS / 2 + s * 10, y: e.y + TS / 2, vx: s * 2.4, vy: -2.5, rot: e.dir * (Math.PI / 2), vr: s * 0.25, t: 0, life: 36 });
        parts.burst(e.x + TS / 2, e.y + TS / 2, 14, ["#ffffff", "#ffd23f", "#ff8a3d", "#c8cede"], { speed: 3.2, life: 26 });
        api.sfx("steel");
        return;
      }
      enemies.splice(enemies.indexOf(e), 1);
      killed++;
      const pts = TYPES[e.type].pts;
      st.score += pts;
      floats.add(e.x + TS / 2, e.y, String(pts), "#fff");
      explodeAt(e.x + TS / 2, e.y + TS / 2, true);
      leaveWreck(e, e.type);
      st.shake = 6;
      api.sfx("boom");
    }

    function spawnPower() {
      const kinds = Object.keys(POWERS);
      for (let tries = 0; tries < 40; tries++) {
        const tx = U.irnd(0, N - 1), ty = U.irnd(1, N - 2);
        if (cells[ty * 2][tx * 2] === EMPTY) {
          power = { kind: U.pick(kinds), x: tx * T + T / 2, y: ty * T + T / 2, t: 900 };
          api.sfx("coin");
          return;
        }
      }
    }

    function setFort(v) {
      for (const [tx, ty] of FORT) setTile(tx, ty, v);
    }

    function updateMissiles() {
      if (!st.freeze && --missileT <= 0) {
        const shooters = enemies.filter((e) => e.type === "potente");
        // not while you're coming back (the shield after respawning)
        if (shooters.length && player.alive && !(player.shield > 0)) {
          const e = U.pick(shooters);
          missiles.push({ x: player.x + TS / 2, y: player.y + TS / 2, sx: e.x + TS / 2, sy: e.y + TS / 2, t: 0 });
          e.shot = 12;
          parts.burst(e.x + TS / 2, e.y + TS / 2, 10, ["#e07aff", "#ffb04a", "#8a8a96"], { speed: 1.6, up: 1, life: 26 });
          api.sfx("misil-sale");
          st.missiles = (st.missiles || 0) + 1;
          missileT = MISSILE_EVERY + U.irnd(-120, 120);
        } else missileT = 60;
      }
      for (const m of missiles) {
        m.t++;
        const left = MISSILE_FALL - m.t;
        // beeps over the mark, faster as it gets close; the whistle at the end
        if (left > 30 && left % (left > 50 ? 16 : 8) === 0) api.sfx("misil-aviso");
        if (left === 30) api.sfx("misil-cae");
        if (left > 0) continue;
        m.done = true;
        explodeAt(m.x, m.y, true);
        rings.push({ x: m.x, y: m.y, t: 22, max: 22, r: MISSILE_R + 10, col: "#e07aff" });
        st.shake = Math.max(st.shake || 0, 6);
        api.sfx("mina-explota");
        if (player.alive && Math.hypot(player.x + TS / 2 - m.x, player.y + TS / 2 - m.y) < MISSILE_R) playerHit();
      }
      missiles = missiles.filter((m) => !m.done);
    }

    function playerHit() {
      if (player.shield > 0) return;
      if (armor) {
        armor = false;
        player.shield = 30; // a moment to get away from the shell after it
        const cx = player.x + TS / 2, cy = player.y + TS / 2;
        rings.push({ x: cx, y: cy, t: 18, max: 18, r: 26, col: "#7fe0ff" });
        parts.burst(cx, cy, 14, ["#7fe0ff", "#c8f4ff", "#3aa0d0"], { speed: 2.4, life: 26 });
        floats.add(cx, player.y - 6, "ESCUDO ROTO", "#7fe0ff");
        st.shake = 4;
        api.sfx("steel");
        return;
      }
      player.alive = false;
      player.dead = 90;
      explodeAt(player.x + TS / 2, player.y + TS / 2, true);
      leaveWreck(player, "jugador");
      st.shake = 10;
      // dying costs one step of each upgrade, not all of them (as in Dark
      // Cave): one cannon level and one mine; if more mines are laid than
      // you can carry now, the last ones laid fizzle out
      lost = [];
      if (stars > 0) (stars--, lost.push("−1 CAÑÓN"));
      if (minesMax > 0) (minesMax--, lost.push("−1 MINA"));
      for (const m of mines.splice(minesMax)) parts.burst(m.x, m.y, 6, ["#8a8a96", "#5a6a3a", "#c8c0b0"], { speed: 1.2, life: 24 });
      api.sfx("die");
    }

    function baseHit() {
      if (!base.alive) return;
      base.alive = false;
      explodeAt(base.x + T / 2, base.y + T / 2, true);
      st.shake = 16;
      api.sfx("crash");
      st.overT = 100;
      st.banner = 100;
      st.bannerText = "¡BASE DESTRUIDA!";
      st.sub = "";
      api.stopMusic();
    }

    loadLevel();

    // how to play, before the first level
    st.intro = st.level === 1 && !HC.on;

    // hardcore left mid-level: the city as it was (the buildings shot down,
    // the tanks destroyed and still to come) and what you had, or had lost
    api.persist({
      save: () => ({ st, cells, base, player, enemies, bullets, queue, spawns, spawnT, spawnIdx, power, rings, killed, orig, rubble, rubbleT, wrecks, stars, armor, minesMax, mines, lost, missiles, missileT }),
      load: (s) => {
        Object.assign(st, s.st);
        ({ cells, base, player, enemies, bullets, queue, spawns, spawnT, spawnIdx, power, rings, killed, orig, rubble, rubbleT, wrecks, stars, armor, minesMax, mines, lost, missiles, missileT } = s);
        flashes = [];
        effects = [];
        smoke = [];
        layerV++;
        flow = null;
        flowV = -1;
      },
    });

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
      if (st.shake > 0) st.shake--;
      if (st.overT > 0) {
        if (--st.overT === 0) api.gameOver(st.score);
        parts.update();
        rings = rings.filter((r) => --r.t > 0);
        return;
      }
      if (st.clearT > 0) {
        if (--st.clearT === 0) {
          if (!HC.on) Retro.upgrades.set("wars", st.level + 1, { stars, armor, minesMax });
          if (HC.cleared(st.level)) return;
          st.level++;
          loadLevel();
        }
        parts.update();
        floats.update();
        return;
      }
      if (st.freeze > 0) st.freeze--;
      if (st.shovel > 0 && --st.shovel === 0) setFort(BRICK);

      // player
      const p = player;
      if (p.alive) {
        if (p.shield > 0) p.shield--;
        if (p.cool > 0) p.cool--;
        const d = inp.held.up ? 0 : inp.held.right ? 1 : inp.held.down ? 2 : inp.held.left ? 3 : -1;
        p.moving = d >= 0;
        if (d >= 0) moveTank(p, d, 1.3);
        // the engine, like Battle City's: a quick two-note buzz while you
        // drive, a slow low hum while you stand still
        if (d >= 0 && st.t % 4 === 0) api.sfx((st.t >> 2) % 2 ? "motor2" : "motor1");
        else if (d < 0 && st.t % 10 === 0) api.sfx("ralenti");
        const maxB = stars >= 2 ? 2 : 1;
        // B lays a mine where you are, if you have one to lay (otherwise it
        // fires, like A)
        const layMine = inp.pressed.b && minesMax > 0;
        if (layMine) {
          if (mines.length < minesMax) {
            mines.push({ x: p.x + TS / 2, y: p.y + TS / 2, arm: 50, t: 0 });
            api.sfx("mina-pone");
          } else {
            floats.add(p.x + TS / 2, p.y - 6, "HASTA QUE EXPLOTE", "#ff9a3a");
            api.sfx("steel");
          }
        }
        if ((inp.pressed.a || (inp.pressed.b && !layMine)) && p.cool === 0 && bullets.filter((b) => b.owner === "p").length < maxB) {
          fire(p, stars >= 1 ? 7 : 5, "p");
          p.cool = 8;
          api.sfx("shoot");
        }
        if (power && Math.abs(power.x - (p.x + TS / 2)) < 20 && Math.abs(power.y - (p.y + TS / 2)) < 20) {
          const k = power.kind;
          power = null;
          st.score += 500;
          floats.add(p.x + TS / 2, p.y - 6, POWERS[k].label, POWERS[k].color);
          if (k === "estrella") stars = Math.min(stars + 1, 2);
          if (k === "casco") armor = true;
          if (k === "reloj") st.freeze = 480;
          if (k === "pala") (setFort(STEEL), (st.shovel = 900));
          if (k === "tanque") (st.lives++, api.sfx("life"));
          if (k === "mina") minesMax++;
          if (k === "granada") for (const e of enemies.slice()) ((e.hp = 1), killEnemy(e));
          if (k !== "tanque") api.sfx("power");
        }
      } else if (--p.dead <= 0) {
        st.lives--;
        if (st.lives <= 0) {
          st.overT = 60;
          api.stopMusic();
        } else {
          spawnPlayer();
          if (lost.length) floats.add(player.x + TS / 2, player.y - 6, lost.map((t) => tr(t)).join(" · "), "#ff6a7a");
          lost = [];
        }
      }

      // spawning
      if (queue.length && enemies.length + spawns.length < 4 && --spawnT <= 0) {
        const pts = [[0, 0], [6 * T, 0], [12 * T, 0]];
        const [sx, sy] = pts[spawnIdx++ % 3];
        if (rectFree(sx, sy, TS, TS, null)) {
          const idx = 20 - queue.length;
          spawns.push({ x: sx, y: sy, t: 50, type: queue.shift(), bonus: idx === 3 || idx === 10 || idx === 17 });
          spawnT = Math.max(50, 150 - tough() * 10);
        } else spawnT = 20;
      }
      for (let i = spawns.length - 1; i >= 0; i--) {
        const s = spawns[i];
        if (--s.t <= 0) {
          spawns.splice(i, 1);
          const Ty = TYPES[s.type];
          enemies.push({ x: s.x, y: s.y, dir: 2, type: s.type, hp: Ty.hp, bonus: s.bonus, frame: 0, turnT: 0, fireT: U.irnd(30, 90) });
        }
      }

      // enemies
      if (!st.freeze) {
        const nav = navOdds();
        for (const e of enemies) {
          const Ty = TYPES[e.type];
          const aligned = Math.abs(e.x / S - Math.round(e.x / S)) < 0.05 && Math.abs(e.y / S - Math.round(e.y / S)) < 0.05;
          // on a new tile, most of the time it takes the street towards the core
          const onTile = Math.abs(e.x / T - Math.round(e.x / T)) < 0.03 && Math.abs(e.y / T - Math.round(e.y / T)) < 0.03;
          const tx = Math.round(e.x / T), ty = Math.round(e.y / T);
          if (onTile && (e.tx !== tx || e.ty !== ty)) {
            // back on the tile it came from, again and again (the way is
            // blocked): for two seconds it forgets the way and roams
            const back = e.px === tx && e.py === ty;
            e.bounce = back ? (e.bounce || 0) + 1 : 0;
            if (e.bounce >= 3) (e.roam = 120), (e.bounce = 0);
            e.px = e.tx;
            e.py = e.ty;
            e.tx = tx;
            e.ty = ty;
            if (!(e.roam > 0) && Math.random() < nav && rectFree(tx * T, ty * T, TS, TS, e)) {
              e.x = tx * T;
              e.y = ty * T;
              const d = navDir(tx, ty);
              if (d === "aim") turnTank(e, aimDir(tx)), (e.hold = U.irnd(60, 150));
              else if (d >= 0) turnTank(e, d);
            }
          }
          // in position: it stands facing the core and fires
          if (e.hold > 0) {
            e.hold--;
            if (e.fireT > 20) e.fireT = 20;
          }
          if (e.roam > 0) e.roam--;
          const moved = e.hold > 0 || moveTank(e, e.dir, Ty.speed);
          if (!moved || (aligned && U.chance(1 / 90))) {
            const k = e.roam > 0 ? 0.4 + Math.random() * 0.6 : Math.random();
            let nd;
            const nb = onTile ? navDir(tx, ty) : -1, best = typeof nb === "number" ? nb : -1;
            if (k < nav && best >= 0 && (moved || best !== e.dir || facesBuilding(e))) nd = best;
            else if (k < 0.4) nd = 2;
            else if (k < 0.6) nd = e.x + TS / 2 < base.x + T / 2 ? 1 : 3;
            else if (k < 0.75 && player.alive) nd = Math.abs(player.x - e.x) > Math.abs(player.y - e.y) ? (player.x > e.x ? 1 : 3) : player.y > e.y ? 2 : 0;
            else nd = U.irnd(0, 3);
            if (!moved && nd === e.dir && !facesBuilding(e)) nd = U.irnd(0, 3);
            turnTank(e, nd);
          }
          // a building in the way: it opens fire on it sooner
          if (!moved && facesBuilding(e) && e.fireT > 25) e.fireT = 25;
          if (--e.fireT <= 0 && !bullets.some((b) => b.from === e)) {
            fire(e, Ty.bullet, "e");
            e.fireT = U.irnd(40, 110) - Math.min(tough() * 4, 30);
          }
        }
      }

      updateMissiles();

      // bullets
      for (const b of bullets) {
        const [dx, dy] = DV[b.dir];
        const steps = Math.ceil(b.speed / 2);
        for (let s = 0; s < steps && !b.dead; s++) {
          b.x += (dx * b.speed) / steps;
          b.y += (dy * b.speed) / steps;
          if (b.x < 0 || b.y < 0 || b.x >= F || b.y >= F) {
            b.dead = true;
            explodeAt(U.clamp(b.x, 0, F), U.clamp(b.y, 0, F), false);
            if (b.owner === "p") api.sfx("steel");
            break;
          }
          // terrain: check the two points across the bullet tip
          const pts = b.dir % 2 === 0 ? [[b.x - 2, b.y], [b.x + 2, b.y]] : [[b.x, b.y - 2], [b.x, b.y + 2]];
          let hitBrk = false, hitRub = false;
          const mounds = new Set();
          for (const [px, py] of pts) {
            const cx = Math.floor(px / S), cy = Math.floor(py / S);
            const v = cellAt(cx, cy);
            if (v === BRICK) {
              hitBrick(b, cx, cy);
              b.dead = hitBrk = true;
            } else if (v === RUBBLE) {
              // both points may be on the same mound: one shot is one shot
              mounds.add((cy >> 1) * N + (cx >> 1));
              b.dead = hitRub = true;
            } else if (v === STEEL) b.dead = true;
          }
          for (const k of mounds) hitRubble(k % N, Math.floor(k / N), b.owner === "p", b.heavy ? 2 : 1);
          if (b.dead) {
            explodeAt(b.x, b.y, false);
            if (b.owner === "p" && !hitRub) api.sfx(hitBrk ? "brick" : "steel");
            break;
          }
          if (base.alive && b.x > base.x && b.x < base.x + T && b.y > base.y && b.y < base.y + T) {
            b.dead = true;
            baseHit();
            break;
          }
          if (b.owner === "p") {
            for (const e of enemies) {
              if (b.x > e.x && b.x < e.x + TS && b.y > e.y && b.y < e.y + TS) {
                killEnemy(e);
                b.dead = true;
                break;
              }
            }
          } else if (player.alive && b.x > player.x && b.x < player.x + TS && b.y > player.y && b.y < player.y + TS) {
            b.dead = true;
            if (player.shield > 0 || armor) explodeAt(b.x, b.y, false);
            playerHit();
          }
        }
      }
      // player and enemy bullets cancel each other
      for (const b of bullets) {
        if (b.dead || b.owner !== "p") continue;
        for (const o of bullets) {
          if (!o.dead && o.owner !== "p" && Math.abs(o.x - b.x) < 7 && Math.abs(o.y - b.y) < 7) {
            b.dead = o.dead = true;
            explodeAt(b.x, b.y, false);
            break;
          }
        }
      }
      bullets = bullets.filter((b) => !b.dead);
      for (const row of rubbleT) for (let i = 0; i < row.length; i++) if (row[i] > 0) row[i]--;

      if (power && --power.t <= 0) power = null;
      // the mines: armed after a moment; a tank on one blows up with it
      for (const m of mines) {
        m.t++;
        if (m.arm > 0) {
          m.arm--;
          continue;
        }
        const e = enemies.find((e) => Math.abs(e.x + TS / 2 - m.x) < 11 && Math.abs(e.y + TS / 2 - m.y) < 11);
        if (e) {
          m.gone = true;
          e.hp = 1;
          killEnemy(e);
          explodeAt(m.x, m.y, true);
          rings.push({ x: m.x, y: m.y, t: 22, max: 22, r: 30 });
          st.shake = Math.max(st.shake, 12);
          api.sfx("mina-explota");
          floats.add(m.x, m.y - 14, "¡MINA!", "#ff9a3a");
        }
      }
      mines = mines.filter((m) => !m.gone);
      rings = rings.filter((r) => --r.t > 0);
      flashes = flashes.filter((f) => --f.t > 0);
      // the wrecks smoke thick and black at first, then in thin wisps
      for (const w of wrecks) {
        w.t++;
        if ((w.t + w.seed) % (w.t < 360 ? 7 : 14) === 0 && smoke.length < 140) {
          const thick = w.t < 360;
          smoke.push({ x: w.x + U.rnd(-5, 5), y: w.y + U.rnd(-5, 3), vx: U.rnd(0.05, 0.3), vy: -U.rnd(0.35, 0.6), t: 0, life: thick ? 80 : 60, s: thick ? U.rnd(9, 13) : U.rnd(7, 10), a: thick ? 0.75 : 0.55, n: U.irnd(1, 3), rot: U.rnd(0, 6.3) });
        }
        if (w.t < 240 && w.t % 9 === 0) parts.burst(w.x + U.rnd(-6, 6), w.y + U.rnd(-6, 6), 1, ["#ffd23f", "#ff8a2a"], { speed: 0.6, up: 1, life: 26 });
      }
      for (const p of smoke) (p.t++, (p.x += p.vx), (p.y += p.vy), (p.vy *= 0.99));
      smoke = smoke.filter((p) => p.t < p.life);
      for (const f of effects) (f.t++, f.vx !== undefined && ((f.x += f.vx), (f.y += f.vy), (f.vy += 0.2), (f.rot += f.vr)));
      effects = effects.filter((f) => f.t < f.life);
      for (const tk of [player, ...enemies]) if (tk.shot > 0) tk.shot--;

      // like Battle City: the last tank down, you still get 3 seconds to
      // drive around and pick up the bonus it may have left
      if (!queue.length && !enemies.length && !spawns.length && player.alive && ++st.grace >= 180) {
        st.clearT = 150;
        st.banner = 140;
        st.bannerText = "¡NIVEL SUPERADO!";
        st.sub = tr("{n} tanques destruidos", { n: killed });
        st.score += 1000;
        api.sfx("clear");
      }
      parts.update();
      floats.update();
    }

    function drawTank(tk, kind, plates, glow) {
      const moving = tk === player ? tk.moving : !st.freeze;
      // (yours looks more and more serious with every cannon upgrade)
      const name = kind === "player" ? "jugador" + (stars ? stars + 1 : "") : kind;
      const pose = tk.shot > 0 ? "disparo" : kind === "blindado" && plates === 0 ? "danado" : moving ? String(((st.t >> 2) % 2) + 1) : "1";
      const ill = art(`tanque-${name}-${pose}`, 32, 34), plate = art("placa", 4, 7);
      if (ill) {
        const cx = tk.x + TS / 2, cy = tk.y + TS / 2;
        // a tank sits on the street: a crisp shadow right under it
        g.rrect(cx - 11, cy - 11, 24, 26, 10, "rgba(0,0,0,0.34)");
        if (glow) {
          const bonus = art("brillo-bonus", 40, 40);
          if (bonus && kind !== "player") g.sprite(bonus, cx, cy);
          else g.circle(cx, cy, 19, glow);
        }
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((tk.dir * Math.PI) / 2);
        ctx.drawImage(ill, -16, -17, 32, 34);
        // the armour plates still bolted on
        if (plate) [[-1, -3], [1, -3], [-1, 5]].slice(0, Math.min(3, plates || 0)).forEach(([sx, y]) => ctx.drawImage(plate, sx * 11 - 2, y - 3.5, 4, 7));
        ctx.restore();
        return;
      }
      const img = tankSprite(kind, moving ? (st.t >> 2) % 2 : 0, plates);
      const cx = tk.x + TS / 2, cy = tk.y + TS / 2;
      g.rrect(cx - 11, cy - 11, 24, 26, 10, "rgba(0,0,0,0.34)");
      if (glow) g.circle(cx, cy, 19, glow);
      g.sprite(img, cx, cy, { rot: (tk.dir * Math.PI) / 2 });
    }

    // the static layer: the streets, the buildings, the core's armour, craters
    // and the dust under the rubble
    function drawLayer(lc) {
      const dist = "d" + (Math.floor(((st.level - 1) % 20) / 5) % 4);
      // metal floor: mostly plain plates, some bolted, marked or grated
      if (art("calle-asfalto", T, T, dist)) {
        // the city's streets, and a paved square round the core
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const square = Math.abs(x - 6) <= 1 && y >= 11;
            const k = STREETS[((x * 7 + y * 13 + st.level * 5) >>> 0) % STREETS.length];
            lc.drawImage(square ? art("calle-baldosa", T, T) : art("calle-" + k, T, T, dist), x * T, y * T, T, T);
          }
      } else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) lc.drawImage(floorTile([2, 2, 2, 2, 2, 2, 3, 3, 4, 1][(x * 7 + y * 5 + st.level) % 10]), x * T, y * T, T, T);
      // terrain (except the camo net)
      const brick = brickCell(), steel = steelCell();
      const city = !!art("techo-0", S, S, dist);
      // the mask of the sides joined to the same kind (1 up, 2 right, 4 down, 8 left)
      const mask = (c, r, v) => (cellAt(c, r - 1) === v ? 1 : 0) | (cellAt(c + 1, r) === v ? 2 : 0) | (cellAt(c, r + 1) === v ? 4 : 0) | (cellAt(c - 1, r) === v ? 8 : 0);
      for (let r = 0; r < CN; r++)
        for (let c = 0; c < CN; c++) {
          const v = cells[r][c];
          if (city && v !== EMPTY) {
            const m = mask(c, r, v);
            if (v === BRICK) {
              lc.drawImage(art("techo-" + m, S, S, dist), c * S, r * S, S, S);
              // hit buildings show cracks: the more of the block is gone, the worse
              let gone = 0;
              for (const [dc, dr] of DV) {
                const rr = r + dr, cc = c + dc;
                if (rr >= 0 && rr < CN && cc >= 0 && cc < CN && orig[rr][cc] === BRICK && cells[rr][cc] !== BRICK) gone++;
              }
              if (gone) lc.drawImage(art("techo-dano" + Math.min(4, gone + 1), S, S), c * S, r * S, S, S);
            } else if (v === STEEL) lc.drawImage(art("blindaje-" + m, S, S), c * S, r * S, S, S);
            else if (v === TREE) {
              lc.drawImage(art("crater-" + m, S, S), c * S, r * S, S + 0.3, S + 0.3);
            }
            continue;
          }
          if (v === BRICK) {
            // the more neighbours are gone, the more broken it looks
            let gone = 0;
            for (const [dc, dr] of DV) {
              const rr = r + dr, cc = c + dc;
              if (rr >= 0 && rr < CN && cc >= 0 && cc < CN && cells[rr][cc] !== BRICK) gone++;
            }
            lc.drawImage(brickCell(Math.min(4, gone + 1)) || brick, c * S, r * S, S, S);
          }
          else if (v === STEEL) lc.drawImage(steel, c * S, r * S, S, S);
        }
      // the dust and gravel where every mound of rubble stands (or stood):
      // the mounds themselves are drawn each frame, they shrink as they're hit
      const dust = art("escombros-restos", T, T);
      if (dust) for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) if (orig[ty * 2][tx * 2] === RUBBLE) lc.drawImage(dust, tx * T, ty * T, T, T);

    }

    function draw() {
      const W = Retro.W;
      const fx = (W - F) / 2;
      // the sides: the town at war round the district (painted, tools/art/wars.js),
      // ash drifting over it
      const district = Math.floor(((st.level - 1) % 20) / 5) % 4;
      if (!g.backdrop("wars/costado-" + district, st.t, { w: 640, h: 360, dim: 0.22 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#0e1224", "#1c1434"]));
      g.motes(st.t, 20, ["#c8c0b0", "#ff9a4a"], { vy: -0.2, r: 1.1, alpha: 0.4 });
      // the field shrinks to fit between the on-screen controls
      const k = g.fieldK(F + 20);
      ctx.save();
      g.zoom(k);
      // bevelled frame with status lights
      const frame = art("marco", F + 14, F + 14);
      g.rrect(fx - 10, FY - 8, F + 20, F + 18, 18, "rgba(0,0,0,0.45)");
      if (frame) {
        g.rrect(fx - 4, FY - 4, F + 8, F + 8, 12, "#141826");
        ctx.drawImage(frame, fx - 7, FY - 7, F + 14, F + 14);
      } else {
        g.rrect(fx - 8, FY - 8, F + 16, F + 16, 16, g.lin(0, FY - 8, 0, FY + F + 8, ["#4a5470", "#262c40"]));
        g.rrect(fx - 6, FY - 6, F + 12, F + 12, 14, "#141826");
      }
      for (let i = 0; i < 6; i++) {
        const on = (st.t >> 4) % 6 === i;
        g.circle(fx - 4 + (i + 0.5) * ((F + 8) / 6), FY - 7, 1.6, on ? "#7fe8ff" : "rgba(127,232,255,0.25)");
        g.circle(fx - 4 + (i + 0.5) * ((F + 8) / 6), FY + F + 7, 1.6, on ? "#ff7aa8" : "rgba(255,122,168,0.25)");
      }

      ctx.save();
      if (st.shake) ctx.translate((Math.random() - 0.5) * st.shake * 0.7, (Math.random() - 0.5) * st.shake * 0.7);
      ctx.translate(fx, FY);
      ctx.save();
      g.rrPath(ctx, 0, 0, F, F, 10);
      ctx.clip();
      const dist = "d" + (Math.floor(((st.level - 1) % 20) / 5) % 4);
      const city = !!art("techo-0", S, S, dist);
      const key = [layerV, dist, city, !!art("calle-asfalto", T, T, dist), Retro.scale].join();
      if (key !== layerKey) {
        layerKey = key;
        // a fresh canvas: g.cached would keep every old one
        layer = document.createElement("canvas");
        layer.width = Math.ceil(F * Retro.scale);
        layer.height = layer.width;
        const lc = layer.getContext("2d");
        lc.scale(Retro.scale, Retro.scale);
        drawLayer(lc);
      }
      ctx.drawImage(layer, 0, 0, F, F);
      // a few floor lights blinking
      for (let i = 0; i < 6; i++) {
        const x = ((i * 5 + 2) % N) * T, y = ((i * 7 + 3) % N) * T;
        // in the street only: the layer already covers them with buildings
        const c = x / S, r = y / S;
        if (cellAt(c, r) || cellAt(c - 1, r) || cellAt(c, r - 1) || cellAt(c - 1, r - 1)) continue;
        g.circle(x, y, 1.6, `rgba(127,232,255,${0.2 + 0.5 * Math.max(0, Math.sin(st.t * 0.05 + i * 1.7))})`);
      }

      // smoke over the craters
      if (city)
        for (let r = 0; r < CN; r++)
          for (let c = 0; c < CN; c++) if (cells[r][c] === TREE && (c * 5 + r * 3) % 7 === 0) ctx.drawImage(art("humo" + ((((st.t >> 4) + c) % 3) + 1), S, S), c * S, r * S - 4, S, S);
      // the mounds of rubble: six stages, and a little smaller with every
      // shot (never under 70%: it still blocks its whole tile); a hit shakes it
      for (let ty = 0; ty < N; ty++)
        for (let tx = 0; tx < N; tx++) {
          const hp = rubble[ty] && rubble[ty][tx];
          if (!hp) continue;
          const k = 0.7 + 0.3 * (hp / RUBBLE_HP), size = (T + 6) * k;
          const jig = rubbleT[ty][tx] ? (rubbleT[ty][tx] % 2 ? 0.8 : -0.8) : 0;
          const x = tx * T + T / 2 + jig, y = ty * T + T / 2;
          const img = art(`escombros${Math.ceil((hp / RUBBLE_HP) * 6)}-${((tx * 7 + ty * 3) % 2) + 1}`, T + 6, T + 6);
          if (img) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
          else g.circle(x, y, size * 0.42, "#8a8478", "#4a443e", 1);
        }

      // the energy core you defend
      {
        const x = base.x + T / 2, y = base.y + T / 2;
        const core = art(base.alive ? "nucleo" + (((st.t >> 2) % 4) + 1) : "nucleo-roto" + (((st.t >> 3) % 2) + 1), T, T);
        if (core) {
          if (base.alive) g.circle(x, y, 15, `rgba(127,232,255,${0.08 + 0.08 * Math.sin(st.t * 0.12)})`);
          ctx.drawImage(core, base.x, base.y, T, T);
        } else g.rrect(base.x + 1, base.y + 1, T - 2, T - 2, 6, "#20263a");
        if (core) {
          // drawn
        } else if (base.alive) {
          const pulse = 0.5 + 0.5 * Math.sin(st.t * 0.12);
          g.circle(x, y, 13, `rgba(127,232,255,${0.15 + 0.15 * pulse})`);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(st.t * 0.05);
          ctx.strokeStyle = "#7fe8ff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.rotate(Math.PI / 2);
          ctx.strokeStyle = "#ffd23f";
          ctx.beginPath();
          ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          g.circle(x, y, 5.5, g.rad(x - 1.5, y - 1.5, 0.5, 6, ["#ffffff", "#7fe8ff", "#2a7aff"]));
        } else {
          g.circle(x, y, 7, "#2a2e3a");
          ctx.strokeStyle = "#5a6070";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 5, y - 3);
          ctx.lineTo(x, y);
          ctx.lineTo(x + 4, y - 5);
          ctx.moveTo(x, y);
          ctx.lineTo(x + 1, y + 6);
          ctx.stroke();
          if (st.t % 20 < 3) g.circle(x + U.rnd(-6, 6), y + U.rnd(-6, 6), 1.5, "#ffd23f");
        }
      }

      // enemies beaming in
      for (const s of spawns) {
        const k = 1 - s.t / 50;
        const cx = s.x + TS / 2, cy = s.y + TS / 2;
        const beam = art("teleport" + Math.min(6, 1 + Math.floor(k * 6)), 32, 48);
        if (beam) {
          ctx.drawImage(beam, cx - 16, cy + 6 - 40, 32, 48);
          continue;
        }
        g.rect(cx - 6 * k, cy - 40, 12 * k, 40 + TS / 2, `rgba(127,232,255,${0.35 * (1 - Math.abs(k - 0.5))})`);
        ctx.strokeStyle = `rgba(127,232,255,${0.9 - k * 0.6})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 6, 14 * (0.4 + k * 0.6), 5 * (0.4 + k * 0.6), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy + 6, 14 * ((k * 2) % 1), 5 * ((k * 2) % 1), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // the wrecks, under the tanks (they drive over them), still burning for a while
      for (const w of wrecks) {
        const img = art(`restos-${w.kind}${((w.t + w.seed) >> 3) % 2 ? 2 : 1}`, 48, 48);
        if (img) g.sprite(img, w.x, w.y, { rot: (w.dir * Math.PI) / 2 });
        else g.circle(w.x, w.y, 13, "#16120f");
        if (w.t < 300) {
          const fl = art("llama" + ((((w.t + w.seed) >> 2) % 3) + 1), 16, 20);
          ctx.globalAlpha = Math.min(1, (300 - w.t) / 60);
          if (fl) for (const [dx, dy, k] of [[-3, 2, 1], [5, -3, 0.7]]) ctx.drawImage(fl, w.x + dx - 8 * k, w.y + dy - 18 * k, 16 * k, 20 * k);
          ctx.globalAlpha = 1;
        }
      }

      // your mines, under the tanks: the light blinks once armed
      for (const m of mines) {
        const img = art("mina" + (m.arm > 0 || (m.t >> 4) % 2 ? 2 : 1), 16, 16);
        if (img) ctx.drawImage(img, m.x - 8, m.y - 8, 16, 16);
        else g.circle(m.x, m.y, 7, "#5a6a3a");
      }
      // tanks
      for (const e of enemies) {
        const glow = e.bonus && (st.t >> 3) % 2 ? "rgba(255,90,170,0.45)" : null;
        drawTank(e, e.type, e.type === "blindado" ? e.hp - 1 : 0, glow);
      }
      if (player.alive) {
        drawTank(player, "player", 0, null);
        // the shield power-up shows steady; the short one after respawning blinks out
        const shield = art("escudo" + (((st.t >> 3) % 2) + 1), 42, 42);
        const on = armor || (player.shield > 0 && !(player.shield < 90 && (st.t >> 2) % 2));
        if (on && shield) {
          g.sprite(shield, player.x + TS / 2, player.y + TS / 2, { rot: st.t * 0.03 });
        } else if (on) {
          // hexagonal energy bubble
          ctx.save();
          ctx.translate(player.x + TS / 2, player.y + TS / 2);
          ctx.rotate(st.t * 0.03);
          hexPath(ctx, 0, 0, 19);
          ctx.fillStyle = `rgba(127,224,255,${0.1 + 0.05 * Math.sin(st.t * 0.2)})`;
          ctx.fill();
          ctx.strokeStyle = "rgba(160,235,255,0.9)";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }

      // tank shells with tracers, stretched along their path
      for (const b of bullets) {
        const [dx, dy] = DV[b.dir];
        const mine = b.owner === "p";
        const kind = mine ? "plasma" : SHOT_OF[b.from && b.from.type] || "pulso";
        const bolt = art(`disparo-${kind}${((st.t >> 2) % 2) + 1}`, kind === "laser" ? 9 : 12, kind === "laser" ? 28 : 20);
        if (bolt) {
          g.sprite(bolt, b.x - dx * 3, b.y - dy * 3, { rot: (b.dir * Math.PI) / 2 });
          continue;
        }
        const col = mine ? "255,210,80" : "255,80,190";
        for (let i = 3; i >= 1; i--) g.circle(b.x - dx * i * 3, b.y - dy * i * 3, 3.5 - i * 0.7, `rgba(${col},${0.5 - i * 0.12})`);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate((b.dir * Math.PI) / 2);
        g.ellipse(0, 0, 5, 8, `rgba(${col},0.35)`);
        g.ellipse(0, 0, 2.4, 5, mine ? "#fff6c8" : "#ffd0f0");
        ctx.restore();
      }

      // the smoke of the wrecks, drifting over everything
      for (const p of smoke) {
        const img = art("humo-negro" + p.n, 24, 24);
        if (!img) break;
        const k = p.t / p.life, size = p.s * (1 + k * 1.6);
        g.sprite(img, p.x, p.y, { rot: p.rot + k, sx: size / 24, sy: size / 24, alpha: p.a * Math.min(1, p.t / 8) * (1 - k) });
      }

      // camo net on top, flickering a little
      // craters without the art: dark pits under the tanks would need the
      // code drawing, so they're shown here, on top, as before
      if (!city) {
        const tree = treeCell((st.t >> 4) % 2);
        ctx.globalAlpha = 0.82 + 0.1 * Math.sin(st.t * 0.3);
        for (let r = 0; r < CN; r++) for (let c = 0; c < CN; c++) if (cells[r][c] === TREE) ctx.drawImage(tree, c * S, r * S, S, S);
      }
      ctx.globalAlpha = 1;

      // power-up capsule, spinning
      if (power && (power.t > 180 || (st.t >> 3) % 2)) {
        g.circle(power.x, power.y, 16, `rgba(255,255,255,${0.1 + 0.06 * Math.sin(st.t * 0.2)})`);
        g.sprite(powerSprite(power.kind), power.x, power.y + Math.sin(st.t * 0.12) * 2, { sx: Math.max(0.2, Math.abs(Math.cos(st.t * 0.05))) });
      }

      for (const f of flashes) g.circle(f.x, f.y, 28 * (f.t / 8), `rgba(255,236,190,${f.t / 10})`);
      for (const f of effects) {
        const img = f.kind === "explosion" ? art("explosion" + Math.min(8, 1 + Math.floor((f.t / f.life) * 8)), 56, 56) : f.kind === "placa" ? art("placa", 4, 7) : art("impacto", 16, 16);
        if (img) g.sprite(img, f.x, f.y, { rot: f.rot || 0, alpha: f.kind === "placa" ? Math.min(1, (f.life - f.t) / 12) : undefined });
      }
      // where the missiles will land: a target over the spot (over the
      // tanks too: it's where you are), closing in as the missile comes
      for (const m of missiles) {
        const k = m.t / MISSILE_FALL;
        const img = art("mira" + (((st.t >> 3) % 3) + 1), 40, 40);
        const s = (1.55 - 0.45 * k) * (1 + 0.06 * Math.sin(st.t * 0.5));
        ctx.globalAlpha = Math.min(0.9, m.t / 8);
        if (img) ctx.drawImage(img, m.x - 20 * s, m.y - 20 * s, 40 * s, 40 * s);
        else g.circle(m.x, m.y, 18 * s, null, "#e07aff", 2);
        ctx.globalAlpha = 1;
      }
      // the missiles: up out of the Potente's turret, then down on the mark
      // with their shadow closing in under them
      for (const m of missiles) {
        const img = art("misil" + (((st.t >> 2) % 3) + 1), 16, 40);
        if (m.t < 24) {
          const q = m.t / 24;
          ctx.globalAlpha = 1 - q;
          if (img) g.sprite(img, m.sx, m.sy - q * 90, { rot: Math.PI, sx: 0.7 + q * 0.5, sy: 0.7 + q * 0.5 });
          ctx.globalAlpha = 1;
        }
        const q = (m.t - (MISSILE_FALL - 36)) / 36;
        if (q > 0) {
          g.ellipse(m.x, m.y, 4 + q * 9, 2 + q * 4, `rgba(10,6,20,${0.15 + q * 0.35})`);
          if (img) g.sprite(img, m.x, m.y - 20 - (1 - q) * 150, { sx: 1.25 - q * 0.25, sy: 1.25 - q * 0.25 });
        }
      }
      for (const r of rings) {
        const k = 1 - r.t / r.max;
        ctx.globalAlpha = 1 - k;
        g.circle(r.x, r.y, r.r * k, null, r.col || "#9af0ff", 2.5);
      }
      ctx.globalAlpha = 1;
      parts.draw();
      floats.draw();
      if (st.freeze > 0) {
        // EMP: blue static with interference lines
        g.rect(0, 0, F, F, "rgba(90,140,255,0.08)");
        for (let i = 0; i < 4; i++) g.rect(0, (st.t * 3 + i * 97) % F, F, 2, "rgba(170,210,255,0.12)");
      }
      ctx.restore();
      ctx.restore();
      ctx.restore();

      g.sideHud(fx, F,
        [["PUNTOS", String(st.score)], HC.hud(api.hiscore), ["VIDAS", String(Math.max(0, st.lives)), "#ff7a90"]],
        [["NIVEL", String(st.level), "#b06cff"], ["ENEMIGOS", String(queue.length + enemies.length + spawns.length), "#ff9a8a"], ["CAÑÓN", stars ? "▲".repeat(stars) : "-", "#ffd23f"], ["MINAS", minesMax ? `${minesMax - mines.length}/${minesMax}` : "-", "#ff9a3a"]],
        k
      );
      if (st.banner > 0 && !st.intro) g.banner(st.bannerText, st.sub, 110 - st.banner);
      if (st.intro) drawIntro();
    }

    // How to play: driving, the core, the enemy tanks, the power-ups and
    // what the city is made of
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 366;
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(4,6,16,0.66)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(14,18,36,0.95)" });
      g.text("WARS", DW / 2, 32, { size: 34, align: "center", color: g.lin(0, 14, 0, 50, ["#fff6c0", "#ffd23f", "#c87a10"]), stroke: "#1a1206", strokeWidth: 8 });
      const label = (s, x, y, o) => g.text(s, x, y, Object.assign({ size: 12, color: "#7fe8ff", shadow: false }, o));
      const note = (s, x, y, o) => g.text(s, x, y, Object.assign({ max: 80, size: 9.5, weight: 600, align: "center", color: "#d0d8ec", shadow: false }, o));
      const tank = (kind, x, y, s) => {
        const img = art(`tanque-${kind === "player" ? "jugador" : kind}-${((st.t >> 3) % 2) + 1}`, 32, 34);
        if (img) ctx.drawImage(img, x - 16 * s, y - 17 * s, 32 * s, 34 * s);
        else g.sprite(tankSprite(kind, (st.t >> 3) % 2), x, y);
      };
      // you and the core
      tank("player", 44, 80, 1.15);
      label("TU TANQUE", 76, 66);
      g.text("◀ ▲ ▶ ▼ mover  ·  A disparar  ·  B mina", 76, 84, { size: 13, weight: 600, color: "#f0f4ff", shadow: false });
      const core = art("nucleo" + (((st.t >> 2) % 4) + 1), T, T);
      if (core) ctx.drawImage(core, 376, 56, 30, 30);
      label("EL NÚCLEO", 414, 66, { color: "#ffd23f" });
      g.text("si le pegan, perdés", 414, 84, { size: 11, weight: 600, color: "#f0f4ff", shadow: false });
      g.text("Destruí los 20 tanques de cada nivel. Los que titilan dejan un poder.", DW / 2, 108, { size: 10.5, weight: 600, align: "center", color: "#ffe680", shadow: false });
      // the enemy tanks
      label("ENEMIGOS", 24, 130);
      const foes = [["basico", "Básico", "lento"], ["rapido", "Rápido", "muy veloz"], ["potente", "Potente", "tira misiles"], ["blindado", "Blindado", "aguanta 4 tiros"]];
      foes.forEach(([kind, name, desc], i) => {
        const x = 90 + i * 133;
        tank(kind, x, 156, 1.3);
        g.text(name, x, 186, { size: 12, align: "center", color: "#ffffff", shadow: false });
        note(tr(desc) + " · " + TYPES[kind].pts, x, 200);
      });
      // the power-ups
      label("PODERES", 24, 222);
      const pows = [["estrella", "cañón mejor"], ["casco", "aguanta un tiro"], ["reloj", "los congela"], ["granada", "los destruye"], ["pala", "núcleo de metal"], ["tanque", "una vida más"], ["mina", "B deja una"]];
      pows.forEach(([kind, desc], i) => {
        const x = 46 + i * 81;
        g.sprite(powerSprite(kind), x, 246);
        g.text(POWERS[kind].label, x, 272, { max: 76, size: 10, align: "center", color: POWERS[kind].color, shadow: false });
        note(desc, x, 285);
      });
      // what the city is made of: whole 2x2 blocks, like on the map
      label("TERRENO", 24, 306);
      const block = (x, y, name) => {
        [[6, 0, 0], [12, 1, 0], [3, 0, 1], [9, 1, 1]].forEach(([m, dx, dy]) => {
          const img = art(name + "-" + m, S, S, name === "techo" ? "d0" : undefined);
          if (img) ctx.drawImage(img, x + dx * S, y + dy * S, S, S);
        });
      };
      [["techo", "Edificios", "se rompen"], ["escombros", "Escombros", "30 tiros"], ["crater", "Cráteres", "frenan tanques"], ["blindaje", "Metal", "solo ¡MURALLA!"]].forEach(([name, title, desc], i) => {
        const x = 100 + i * 120;
        if (name === "escombros") {
          const img = art("escombros6-1", T + 6, T + 6);
          if (img) ctx.drawImage(img, x - 3, 297, T + 6, T + 6);
        } else block(x, 300, name);
        g.text(title, x + 32, 309, { size: 11, color: "#ffffff", shadow: false });
        g.text(desc, x + 32, 323, { size: 9.5, weight: 600, color: "#d0d8ec", shadow: false });
      });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 348, { size: 16, align: "center", color: "#ffd23f" });
      ctx.restore();
    }

    // The heavy tank of the losing ending, as a function of the time (no
    // state of its own): it comes in from the right, stops in the right
    // column, turns its turret on the wreck of yours and fires, waits, turns
    // it back and drives off to the left, past the wreck; then another one.
    // x: where it is (null while none is on screen), aim: where the turret
    // points (radians, 0 = right), recoil, flash, the shell's x, boom: the
    // frame of the explosion on the wreck (-1: none), the track marks.
    const RUN = { inn: 100, turn: 30, fire: 140, back: 200, out: 230, gone: 470 };
    // its size: the 64-unit drawing at 66 px (times s)
    const TK = 66 / 64;
    function enemyRun(t, lay, s) {
      const u = t % (RUN.gone + 50), W = lay.W, gy = lay.ground;
      const y = gy - 40 * s, stop = lay.rx + 2 * s, from = W + 70 * s, wy = gy - 52 * s;
      const ease = (k) => 1 - Math.pow(1 - U.clamp(k, 0, 1), 3);
      let x = null, speed = 0;
      if (u < RUN.inn) {
        const k = u / RUN.inn;
        x = from + (stop - from) * ease(k);
        speed = 3 * (1 - k) * (1 - k);
      } else if (u < RUN.out) x = stop;
      else if (u < RUN.gone) {
        const d = u - RUN.out;
        x = stop - (d < 40 ? 0.04 * d * d : 64 + (d - 40) * 3.2);
        speed = Math.min(3.2, d * 0.08);
        if (x < -90 * s) x = null;
      }
      // the turret: turned aside while it comes in, on the wreck from
      // RUN.inn to RUN.back, then straight ahead as it drives off
      const piv = x === null ? 0 : x + 10 * TK * s;
      const onWreck = Math.atan2(wy - y, lay.lx - piv);
      const aside = Math.PI + 0.55;
      let aim = aside;
      if (u >= RUN.inn && u < RUN.back) aim = aside + (onWreck - aside) * ease((u - RUN.inn) / RUN.turn);
      else if (u >= RUN.back) aim = onWreck + (Math.PI - onWreck) * ease((u - RUN.back) / 25);
      const fd = u - RUN.fire;
      const recoil = fd >= 0 && fd < 16 ? Math.sin((fd / 16) * Math.PI) * (fd < 4 ? 1 : 1 - (fd - 4) / 12) : 0;
      // the shell flies to the wreck in 10 frames, the explosion lasts 24
      const muzzle = { x: piv + Math.cos(aim) * 40 * TK * s, y: y + Math.sin(aim) * 40 * TK * s };
      const shell = fd >= 1 && fd < 11 ? fd / 10 : -1;
      const boom = fd >= 11 && fd < 35 ? fd - 11 : -1;
      // the marks behind it: every 30 px from its back to where it came from,
      // older (farther) ones fainter, all fading once it's gone
      const marks = [];
      if (x !== null || u < RUN.gone + 50) {
        const tail = x === null ? -90 * s : x + 26 * s, fade = x === null ? Math.max(0, 1 - (u - RUN.gone) / 50) : 1;
        const far = u < RUN.out ? from : stop + 220 * s;
        for (let mx = tail; mx < Math.min(W + 20, far); mx += 30 * s) {
          const a = 0.75 * fade * (1 - (mx - tail) / (260 * s));
          if (a > 0.03) marks.push({ x: mx, a });
        }
      }
      return {
        x, y, s, speed, aim, piv, recoil, muzzle, fd, boom,
        shellAt: shell >= 0 ? { x: muzzle.x + (lay.lx - muzzle.x) * shell, y: muzzle.y + (wy - muzzle.y) * shell } : null,
        shake: boom >= 0 && boom < 12 ? (12 - boom) * 0.25 : 0,
        glow: boom >= 0 ? 0.35 * (1 - boom / 24) : 0,
        marks,
        dist: x === null ? 0 : x,
      };
    }
    // the heavy tank itself: dust behind it while it moves, the hull rocking
    // back when it fires, the turret on its pivot, the flash, the shell and
    // the smoke out of the muzzle
    function drawEnemy(r, s, A, f) {
      const x = r.x + r.recoil * 4 * s, y = r.y + (r.speed > 0.2 ? Math.sin(r.dist * 0.5) * 0.7 : 0);
      // dust kicked up by the tracks
      if (r.speed > 0.2)
        for (let k = 0; k < 4; k++) {
          const a = ((r.dist * -0.04 + k / 4) % 1 + 1) % 1;
          const d = A("humo" + ((k % 3) + 1), 34, 34);
          if (d) g.sprite(d, x + 30 * s + a * 30 * s, y + 16 * s - a * 14 * s, { alpha: 0.32 * (1 - a) * Math.min(1, r.speed), sx: 0.5 + a, sy: 0.5 + a });
        }
      g.shadow(x, y + 26 * s, 38 * s, 8 * s, 0.4);
      // the tracks turn as fast as it moves (still when it's stopped)
      const hull = A("tanque-potente-casco" + ((Math.floor(r.dist / (5 * s)) & 1) + 1), 66, 70);
      if (hull) g.sprite(hull, x, y, { rot: -Math.PI / 2 });
      const fire = r.fd >= 0 && r.fd < 5;
      const tur = A(fire ? "tanque-potente-torreta-disparo" : "tanque-potente-torreta", 66, 91);
      const px = r.piv + r.recoil * 4 * s;
      if (tur) g.sprite(tur, px, y, { rot: r.aim + Math.PI / 2 });
      if (fire) g.circle(r.muzzle.x, r.muzzle.y, 26 * s, g.rad(r.muzzle.x, r.muzzle.y, 2, 26 * s, ["rgba(255,250,210,0.9)", "rgba(255,170,60,0.4)", "rgba(255,120,40,0)"]));
      if (r.shellAt) {
        const sh = A("disparo-torpedo" + (f + 1), 16, 26);
        if (sh) g.sprite(sh, r.shellAt.x, r.shellAt.y, { rot: r.aim + Math.PI / 2 });
      }
      // smoke out of the muzzle after the shot, drifting up
      if (r.fd >= 2 && r.fd < 70) {
        for (let k = 0; k < 3; k++) {
          const a = U.clamp((r.fd - 2 - k * 6) / 60, 0, 1);
          if (a <= 0 || a >= 1) continue;
          const sm = A("humo" + (k + 1), 40, 40);
          if (sm) g.sprite(sm, r.muzzle.x + Math.cos(r.aim) * 10 * s * a + k * 4 * s, r.muzzle.y - a * 40 * s, { alpha: 0.6 * (1 - a), sx: 0.5 + a * 1.2, sy: 0.5 + a * 1.2 });
        }
      }
    }

    // ---------------------------------------------------------- the victory
    // The game won, full screen (phase 1 of the engine's victory): the town
    // at dawn with the smoke clearing, the last enemy tank blown up in front
    // of the base by a shell from off screen, the others driving off under
    // white flags; your tank, fully upgraded, comes in and climbs a mound of
    // rubble, raises its guns and fires salvos that burst in the sky, the
    // flag goes up the tallest tower and a star of honour comes down onto
    // it. Everything is a function of t (frames).
    const WIN = { shot: 12, boom: 24, foes: 34, tankIn: 40, tankAt: 130, aim: 140, salvo: 172, every: 56, flag: [110, 220], medal: [240, 300] };
    const smooth = (k) => (k = U.clamp(k, 0, 1), k * k * (3 - 2 * k));
    // the dawn sky (cached per width) and the sun coming up behind the town
    function dawnSky(t, W, H, hz) {
      const sky = g.cached(`wars-alba-${Math.round(W)}`, W, H, (c) => {
        c.fillStyle = g.lin(0, 0, 0, hz, ["#1e2a62", "#5a4a92", "#c87a9a", "#ffb48a", "#ffd8a0"], c);
        c.fillRect(0, 0, W, H);
        c.fillStyle = g.lin(0, hz, 0, H, ["#6a5260", "#3e3040", "#221a26"], c);
        c.fillRect(0, hz, W, H - hz);
      });
      ctx.drawImage(sky, 0, 0, W, H);
      const up = smooth(t / 260), sx = W * 0.6, sy = hz - 20 - up * 40;
      g.circle(sx, sy, W * 0.55, g.rad(sx, sy, 10, W * 0.55, [`rgba(255,220,160,${0.35 + 0.25 * up})`, "rgba(255,160,130,0.12)", "rgba(255,140,120,0)"]));
      g.circle(sx, sy, 24, g.rad(sx - 6, sy - 6, 2, 24, ["#ffffff", "#fff0c0", "#ffc070"]));
    }
    // the two layers of the town (the near one on the right, so the tower
    // with the mast stays clear of the title); returns the top of the mast
    // and its foot
    function town(W, hz, k, smoke) {
      const far = art("ciudad-lejos", Math.round(640 * k), Math.round(170 * k));
      if (far) for (let x = -10; x < W; x += far.lw - 1) ctx.drawImage(far, x, hz + 4 - far.lh, far.lw, far.lh);
      if (smoke) smoke();
      const near = art("ciudad-cerca", Math.round(640 * k), Math.round(260 * k));
      const x0 = W + 6 - 640 * k, y0 = hz + 8 - 260 * k;
      if (near) {
        ctx.drawImage(near, x0, y0, near.lw, near.lh);
        if (x0 > 0) ctx.drawImage(near, x0 - near.lw + 1, y0, near.lw, near.lh);
      }
      return { x: x0 + 560 * k, top: y0 + 6 * k, foot: y0 + 32 * k };
    }
    // the black smoke over the town, thinning out as the morning comes
    function townSmoke(t, W, hz, clear) {
      for (let i = 0; i < 5; i++) {
        const x = W * (0.1 + i * 0.21);
        for (let j = 0; j < 3; j++) {
          const u = ((t * 0.004 + j / 3 + i * 0.13) % 1);
          const sm = art("humo-negro" + ((i + j) % 3 + 1), 90, 90);
          if (sm) g.sprite(sm, x + u * 50, hz - 70 - u * 150, { alpha: (0.08 + 0.42 * (1 - clear)) * Math.sin(u * Math.PI), sx: 0.8 + u * 1.8, sy: 0.8 + u * 1.8 });
        }
      }
    }
    // the flag going up the mast (e 0..1) and waving
    function raiseFlag(t, m, k, e) {
      const f = art("bandera" + (((t >> 3) % 3) + 1), Math.round(50 * k * 0.62), Math.round(32 * k * 0.62));
      if (!f) return;
      // it comes up out of the tower's crown: hidden below the mast's foot
      if (e <= 0) return;
      const y = m.foot + (m.top - m.foot) * smooth(e);
      ctx.save();
      ctx.beginPath();
      ctx.rect(m.x - 4, m.top - 20, f.lw + 10, m.foot - m.top + 20);
      ctx.clip();
      ctx.drawImage(f, m.x + 1, y, f.lw, f.lh);
      ctx.restore();
    }
    // the street in front of the town, from the horizon down
    function street(W, hz, H) {
      const st = art("calle-lado", 640, 50);
      if (st) for (let x = 0; x < W; x += 639) ctx.drawImage(st, x, hz - 2, 640, H - hz + 2);
    }
    // the doves crossing the sky
    function doves(t, W, n, a) {
      for (let i = 0; i < n; i++) {
        const x = ((t * (0.9 + i * 0.2) + i * 230) % (W + 160)) - 80;
        const y = 34 + i * 24 + Math.sin(t * 0.05 + i * 2) * 8;
        const d = art("paloma" + [1, 2, 3, 2][((t >> 2) + i) % 4], 32, 22);
        if (d) g.sprite(d, x, y, { alpha: a, sx: 0.8 + (i % 2) * 0.25, sy: 0.8 + (i % 2) * 0.25 });
      }
    }
    // the mound's top (as drawn in tools/art/wars.js) at screen x: the mound
    // is 280 wide, its left edge at ml and its foot on gy
    function moundY(x, ml, gy, k) {
      const u = U.clamp((x - ml) / (280 * k), 0, 1) * 560;
      const f = u < 150 ? smooth(u / 150) : u > 410 ? smooth((560 - u) / 150) : 1;
      return gy + 4 * k - 75 * k + ((148 - 116 * f) / 2) * k;
    }
    // your tank on the side: hull tilted with the ground under its tracks,
    // the turret on its trunnions raised by elev, firing (recoil 0..1)
    function sideTank(t, x, ml, gy, k, elev, fire, moving) {
      const rear = moundY(x - 50 * k, ml, gy, k), front = moundY(x + 50 * k, ml, gy, k);
      const tilt = Math.atan2(front - rear, 100 * k) + fire * 0.04;
      const cx = x + Math.sin(tilt) * 25 * k - fire * 4 * k, cy = (rear + front) / 2 - Math.cos(tilt) * 25 * k + (moving ? Math.sin(t * 0.9) * 0.6 : 0);
      g.shadow(x, (rear + front) / 2, 70 * k, 7 * k, 0.4);
      const hull = art("lado-jugador-casco" + (moving ? ((t >> 2) % 2) + 1 : 1), Math.round(132 * k), Math.round(54 * k));
      const piv = { x: cx + (16 * Math.cos(tilt) + 22 * Math.sin(tilt)) * k, y: cy + (16 * Math.sin(tilt) - 22 * Math.cos(tilt)) * k };
      const rot = tilt + elev;
      const tur = art(fire > 0.6 ? "lado-jugador-torreta-disparo" : "lado-jugador-torreta" + (((t >> 4) % 2) ? "2" : ""), Math.round(120 * k), Math.round(40 * k));
      if (tur) g.sprite(tur, piv.x, piv.y, { rot });
      if (hull) g.sprite(hull, cx, cy, { rot: tilt });
      // the guns' muzzles: 52 px ahead of the trunnions, along the barrels
      return { piv, rot, muzzle: { x: piv.x + Math.cos(rot) * 54 * k, y: piv.y + Math.sin(rot) * 54 * k }, top: cy - 30 * k, cx, cy, tilt };
    }
    // a shell fired into the sky: a tracer climbing, then a burst of gold
    // and cyan sparks (u: frames since the shot)
    function salvoShell(m, ang, u, i) {
      const fly = 34;
      if (u < fly) {
        const d = 8 + u * 8, x = m.x + Math.cos(ang) * d, y = m.y + Math.sin(ang) * d;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = g.lin(x - Math.cos(ang) * 40, y - Math.sin(ang) * 40, x, y, ["rgba(255,200,90,0)", "rgba(255,240,200,0.9)"]);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(ang) * 40, y - Math.sin(ang) * 40);
        ctx.lineTo(x, y);
        ctx.stroke();
        g.circle(x, y, 6, g.rad(x, y, 0, 6, ["rgba(255,250,220,1)", "rgba(255,190,80,0)"]));
        ctx.restore();
        return;
      }
      const b = u - fly;
      if (b > 60) return;
      const d = 8 + fly * 8, bx = m.x + Math.cos(ang) * d, by = m.y + Math.sin(ang) * d;
      const e = 1 - Math.pow(1 - b / 60, 3), a = 1 - b / 60;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (b < 8) g.circle(bx, by, 40, g.rad(bx, by, 0, 40, [`rgba(255,250,220,${0.8 * (1 - b / 8)})`, "rgba(255,200,120,0)"]));
      // two shells of sparks, gold and cyan, each spark a short streak
      // falling a little as it fades
      ctx.lineCap = "round";
      for (let j = 0; j < 30; j++) {
        const outer = j % 2, an = (j / 30) * Math.PI * 2 + i * 0.7, r = (outer ? 62 : 38) * e * (0.85 + ((j * 7) % 5) * 0.05);
        const px = bx + Math.cos(an) * r, py = by + Math.sin(an) * r + b * b * 0.008;
        const tl = 9 * (1 - e) + 3;
        ctx.strokeStyle = outer ? `rgba(255,214,90,${a})` : `rgba(127,232,255,${a})`;
        ctx.lineWidth = 2.2 * a + 0.6;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(an) * tl, py - Math.sin(an) * tl);
        ctx.lineTo(px, py);
        ctx.stroke();
        if ((j + b) % 7 === 0) g.circle(px, py, 3 * a + 1, `rgba(255,255,240,${a})`);
      }
      ctx.restore();
    }
    // the last enemy tank: rolling at the base, hit, blown up, the turret,
    // a wheel and plates flying off, and the burning wreck left behind
    function lastFoe(t, x, gy, k) {
      const by = gy - 30 * k;
      const b = t - WIN.boom;
      const roll = b < 0 ? (WIN.boom - t) * 0.5 * k : 0;
      if (b < 0) {
        const tk = art("lado-potente" + (((t >> 2) % 2) + 1), Math.round(110 * k), Math.round(60 * k));
        g.shadow(x + roll, gy - 2, 50 * k, 6 * k, 0.4);
        if (tk) g.sprite(tk, x + roll, by, { flip: true });
        // the shell coming in from the left
        if (t >= WIN.shot) {
          const sx = U.lerp(-20, x + roll - 30 * k, (t - WIN.shot) / (WIN.boom - WIN.shot));
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = g.lin(sx - 90, 0, sx, 0, ["rgba(127,232,255,0)", "rgba(220,250,255,0.95)"]);
          ctx.fillRect(sx - 90, by - 8 * k, 90, 3);
          g.circle(sx, by - 6.5 * k, 7, g.rad(sx, by - 6.5 * k, 0, 7, ["rgba(255,255,255,1)", "rgba(127,232,255,0)"]));
          ctx.restore();
        }
        return;
      }
      // the wreck, flames licking out of it, black smoke going up
      const wr = art("lado-potente-roto" + (((t >> 3) % 2) + 1), Math.round(110 * k), Math.round(60 * k));
      g.shadow(x, gy - 2, 54 * k, 7 * k, 0.5);
      if (wr) g.sprite(wr, x, by, { flip: true });
      for (const [dx, dy, sz, ph] of [[-30, -10, 1.1, 0], [8, -16, 1.5, 1], [34, -4, 0.8, 2]]) {
        const fl = art("llama" + ((((t >> 2) + ph) % 3) + 1), Math.round(16 * k * sz), Math.round(20 * k * sz));
        if (fl) g.sprite(fl, x + dx * k, by + dy * k - fl.lh * 0.3, { alpha: Math.min(1, b / 10), sx: ph === 1 ? -1 : 1 });
      }
      for (let i = 0; i < 4; i++) {
        const u = ((t * 0.006 + i / 4) % 1);
        const sm = art("humo-negro" + ((i % 3) + 1), Math.round(60 * k), Math.round(60 * k));
        if (sm) g.sprite(sm, x - 6 * k + u * 30 * k, by - 24 * k - u * 150 * k, { alpha: 0.75 * (1 - u) * Math.min(1, b / 20), sx: 0.6 + u * 1.4, sy: 0.6 + u * 1.4 });
      }
      // the scrap: turret, wheel and two plates on arcs, landing and staying
      for (const [n, w, h, vx, vy, spin, land] of [["chatarra-torreta", 85, 30, -1.3, -7.5, -0.07, 18], ["chatarra-rueda", 16, 16, 2.4, -6, 0.3, 4], ["chatarra-placa", 22, 13, -2.6, -5, -0.2, 2], ["chatarra-placa", 22, 13, 1.6, -8, 0.25, 3]]) {
        const img = art(n, Math.round(w * k), Math.round(h * k));
        if (!img) continue;
        // the flight under gravity until it lands on the ground
        const G = 0.22, T = (-vy + Math.sqrt(vy * vy + 2 * G * (gy - land * k - (by - 14 * k)))) / G;
        const u = Math.min(b, T);
        const px = x + vx * u * k, py = by - 14 * k + (vy * u + 0.5 * G * u * u);
        const rest = b >= T;
        g.sprite(img, px, py, { rot: rest ? spin * T * 0.3 % 0.4 : spin * u });
        if (!rest && n === "chatarra-torreta") {
          const sm = art("humo1", 30, 30);
          if (sm) g.sprite(sm, px - vx * 3, py + 8, { alpha: 0.5 });
        }
      }
      // the blast itself: a big fireball, the flash
      for (const [dx, dy, sz, d0] of [[0, -16, 200, 0], [-34, -4, 120, 5], [30, -30, 110, 9]]) {
        const u = b - d0;
        if (u < 0 || u >= 32) continue;
        const ex = art("explosion" + (Math.min(7, Math.floor(u / 4)) + 1), Math.round(sz * k), Math.round(sz * k));
        if (ex) g.sprite(ex, x + dx * k, by + dy * k);
      }
    }
    // the tanks giving up: three of them, white flags up, driving off to the
    // right along the street behind the base, smaller in the distance
    function retreat(t, W, gy) {
      for (const [n, x0, y, kk, delay] of [["rapido", 0.34, gy - 34, 0.5, 0], ["blindado", 0.5, gy - 30, 0.56, 14], ["potente", 0.7, gy - 26, 0.62, 28]]) {
        const u = Math.max(0, t - WIN.foes - delay);
        const x = W * x0 + 0.012 * u * u * (u < 60 ? 1 : 0) + (u >= 60 ? 43.2 + (u - 60) * 1.44 : 0);
        if (x > W + 80) continue;
        const img = art(`lado-${n}-bandera${((t >> 3) % 3) + 1}`, Math.round(110 * kk), Math.round(60 * kk));
        g.shadow(x, y + 26 * kk, 44 * kk, 5 * kk, 0.35);
        if (img) g.sprite(img, x, y, { rot: u > 0 ? Math.sin(t * 0.7 + x0 * 9) * 0.006 : 0 });
        // dust off the tracks once they move
        if (u > 0) for (let j = 0; j < 3; j++) {
          const a = ((t * 0.05 + j / 3) % 1);
          const d = art("humo" + (j + 1), 30, 30);
          if (d) g.sprite(d, x - 50 * kk - a * 30 * kk, y + 22 * kk - a * 18 * kk, { alpha: 0.35 * (1 - a), sx: 0.5 + a, sy: 0.5 + a });
        }
      }
    }
    // the core's bunker, the core spinning in its dome and glowing safe
    function safeCore(t, x, gy, k) {
      const img = art("base-nucleo", Math.round(110 * k), Math.round(85 * k));
      if (!img) return;
      const y = gy - img.lh / 2 + 2;
      g.shadow(x, gy, 56 * k, 7 * k, 0.4);
      const p = 0.5 + 0.5 * Math.sin(t * 0.08);
      g.circle(x, y - 6 * k, 70 * k, g.rad(x, y - 6 * k, 4, 70 * k, [`rgba(127,232,255,${0.25 + 0.2 * p})`, "rgba(127,232,255,0)"]));
      g.sprite(img, x, y);
      const core = art("nucleo-orbe" + (((t >> 3) % 4) + 1), Math.round(36 * k), Math.round(36 * k));
      if (core) g.sprite(core, x, y - 6 * k + Math.sin(t * 0.05) * 1.5, { sx: 0.95 + 0.05 * p, sy: 0.95 + 0.05 * p });
    }
    function victory(t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, hz = gy - 46;
      const k = Math.max(1, (W + 20) / 640), tk = U.clamp(W / 640, 0.82, 1.15);
      const b = t - WIN.boom;
      ctx.save();
      if (b >= 0 && b < 22) ctx.translate(Math.sin(t * 2.7) * (22 - b) * 0.35, Math.cos(t * 2.1) * (22 - b) * 0.25);
      const clear = smooth((t - 40) / 220);
      dawnSky(t, W, H, hz);
      const m = town(W, hz, k, () => townSmoke(t, W, hz, clear));
      street(W, hz, H);
      raiseFlag(t, m, k, (t - WIN.flag[0]) / (WIN.flag[1] - WIN.flag[0]));
      doves(Math.max(0, t - 150), W, 3, U.clamp((t - 150) / 30, 0, 1));
      // a second mound far on the right, behind the base
      const far = art("loma", Math.round(170 * tk), Math.round(46 * tk));
      if (far) ctx.drawImage(far, W - far.lw * 0.8, hz + 18 - far.lh * 0.6, far.lw, far.lh);
      retreat(t, W, hz + 34);
      safeCore(t, W - 62 * tk, gy, tk);
      lastFoe(t, W * 0.6, gy, tk);
      // the mound and your tank: it rolls in, climbs, levels off on top
      const mw = 280 * tk, ml = Math.max(-30, W * 0.22 - mw / 2) , xTop = ml + mw / 2;
      const mound = art("loma", Math.round(mw), Math.round(75 * tk));
      const drive = smooth((t - WIN.tankIn) / (WIN.tankAt - WIN.tankIn));
      const x = U.lerp(-90 * tk, xTop, drive);
      const elev = -0.72 * smooth((t - WIN.aim) / 26);
      const sv = t - WIN.salvo, n = sv >= 0 ? Math.floor(sv / WIN.every) : -1, fd = sv >= 0 ? sv % WIN.every : 99;
      const fire = fd < 12 ? (fd < 3 ? 1 : 1 - (fd - 3) / 9) : 0;
      const moving = drive > 0 && drive < 1;
      if (t >= WIN.tankIn) {
        // dust behind the tracks while it climbs
        if (moving) for (let j = 0; j < 4; j++) {
          const a = ((t * 0.06 + j / 4) % 1);
          const d = art("humo" + ((j % 3) + 1), 34, 34);
          if (d) g.sprite(d, x - 70 * tk - a * 30, moundY(x - 60 * tk, ml, gy, tk) - a * 20, { alpha: 0.45 * (1 - a), sx: 0.6 + a, sy: 0.6 + a });
        }
      }
      if (mound) ctx.drawImage(mound, ml, gy + 4 * tk - mound.lh, mound.lw, mound.lh);
      if (t >= WIN.tankIn) {
        const T = sideTank(t, x, ml, gy, tk, elev, fire, moving);
        // the salvos: the flash at the muzzles, the smoke, the shells
        for (let i = Math.max(0, n - 1); i <= n; i++) salvoShell(T.muzzle, T.rot, sv - i * WIN.every, i);
        if (fd < 5) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          g.circle(T.muzzle.x, T.muzzle.y, 34 * tk, g.rad(T.muzzle.x, T.muzzle.y, 2, 34 * tk, ["rgba(255,250,210,0.95)", "rgba(255,170,60,0.45)", "rgba(255,120,40,0)"]));
          ctx.restore();
        }
        if (n >= 0) for (let j = 0; j < 3; j++) {
          const a = U.clamp((fd - 2 - j * 5) / 50, 0, 1);
          if (a <= 0 || a >= 1) continue;
          const sm = art("humo" + (j + 1), 40, 40);
          if (sm) g.sprite(sm, T.muzzle.x + Math.cos(T.rot) * 14 * a + j * 5, T.muzzle.y - a * 34, { alpha: 0.6 * (1 - a), sx: 0.6 + a * 1.3, sy: 0.6 + a * 1.3 });
        }
        // the star of honour: down from the sky, spinning, onto the tank
        const me = (t - WIN.medal[0]) / (WIN.medal[1] - WIN.medal[0]);
        if (me > 0) {
          const md = art("medalla", Math.round(28 * tk), Math.round(43 * tk));
          const rx = T.cx - 34 * tk, ry = T.top - 22 * tk;
          const y = me < 1 ? U.lerp(-40, ry, 1 - Math.pow(1 - me, 2)) : ry + Math.sin(t * 0.06) * 2;
          const spin = me < 1 ? Math.cos(t * 0.25) : 1;
          g.circle(rx, y + 8 * tk, 34 * tk, g.rad(rx, y + 8 * tk, 2, 34 * tk, [`rgba(255,230,120,${0.35 + 0.15 * Math.sin(t * 0.1)})`, "rgba(255,200,60,0)"]));
          if (md) g.sprite(md, rx, y, { sx: Math.abs(spin) < 0.08 ? 0.08 : spin });
        }
      }
      // the flash of the blast over everything
      if (b >= 0 && b < 14) g.rect(-20, -20, W + 40, H + 40, `rgba(255,236,200,${0.55 * (1 - b / 14)})`);
      ctx.restore();
    }
    // the small scene of phase 2 (ending("win")): the same morning, your tank
    // on the mound with its guns up and the star over it, the core safe on
    // the other side, the flag waving on the tower
    function winSide(t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, hz = gy - 46, k = Math.max(1, (W + 20) / 640);
      dawnSky(t + 400, W, H, hz);
      const m = town(W, hz, k, () => townSmoke(t + 400, W, hz, 1));
      street(W, hz, H);
      raiseFlag(t, m, k, 1);
      doves(t, W, 2, 1);
      const s = U.clamp(lay.side / 150, 0.5, 1);
      const mw = 280 * s, ml = lay.lx - mw / 2;
      const mound = art("loma", Math.round(mw), Math.round(75 * s));
      if (mound) ctx.drawImage(mound, ml, gy + 4 * s - mound.lh, mound.lw, mound.lh);
      const fd = t % 150, fire = fd < 12 ? (fd < 3 ? 1 : 1 - (fd - 3) / 9) : 0;
      const T = sideTank(t, lay.lx, ml, gy, s, -0.72, fire, false);
      salvoShell(T.muzzle, T.rot, fd, Math.floor(t / 150));
      const md = art("medalla", Math.round(28 * s), Math.round(43 * s));
      if (md) g.sprite(md, T.cx - 34 * s, T.top - 22 * s + Math.sin(t * 0.06) * 2);
      safeCore(t, lay.rx, gy, U.clamp(lay.side / 120, 0.6, 1.1));
    }

    // test hook: lets automated tests set up situations
    // The end of the run (the engine's ending screen): the burning town, the
    // player's tank on the left and, on the right, who held the ground
    function ending(kind, t, lay) {
      const W = lay.W, H = lay.H, gy = lay.ground, f = (t >> 4) % 2;
      const district = Math.floor(((st.level - 1) % 20) / 5) % 4;
      // won: the morning of the victory scene, the same tank and the same core
      if (kind === "win") return winSide(t, lay);
      if (!g.backdrop("wars/costado-" + district, t, { w: 640, h: 360, dim: kind === "sad" ? 0.4 : 0.2 })) g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#0e1224", "#1c1434"]));
      const s = U.clamp(lay.side / 110, 0.6, 1.5);
      const A = (n, w, h) => art(n, Math.round(w * s), Math.round(h * s));
      const y = gy - 52 * s;
      if (kind === "sad") {
        // the wreck of the tank, smoking black; a heavy enemy tank rolls in,
        // stops, turns its turret on it and shells it, then drives on past it
        const run = enemyRun(t, lay, s);
        ctx.save();
        if (run.shake) ctx.translate(Math.sin(t * 2.3) * run.shake, Math.cos(t * 1.9) * run.shake * 0.6);
        // the tracks it leaves in the dirt, fading behind it
        for (const m of run.marks) {
          const hu = A("huella-oruga", 32, 79);
          if (hu) g.sprite(hu, m.x, run.y, { alpha: m.a });
        }
        g.shadow(lay.lx, gy - 8 * s, 46 * s, 10 * s, 0.4);
        g.circle(lay.lx, y, 70 * s, g.rad(lay.lx, y, 4, 70 * s, [`rgba(255,120,40,${0.4 + 0.1 * Math.sin(t * 0.3) + run.glow})`, "rgba(255,80,20,0)"]));
        const wreck = A("restos-jugador" + (f + 1), 110, 110);
        if (wreck) g.sprite(wreck, lay.lx, y);
        for (let i = 0; i < 3; i++) {
          const u = ((t * 0.006 + i / 3) % 1);
          const sm = A("humo-negro" + (i + 1), 60, 60);
          if (sm) g.sprite(sm, lay.lx - 10 * s + u * 24 * s, y - 30 * s - u * 110 * s, { alpha: 0.8 * (1 - u), sx: 0.6 + u, sy: 0.6 + u });
        }
        // the shell hitting it
        if (run.boom >= 0) {
          const ex = A("explosion" + (Math.min(7, Math.floor(run.boom / 3)) + 1), 100, 100);
          if (ex) g.sprite(ex, lay.lx + 6 * s, y - 6 * s);
        }
        if (run.x !== null) drawEnemy(run, s, A, f);
        ctx.restore();
      } else {
        // the tank, facing the base it saved
        // a record: the tank fully upgraded, its tracks running (the two
        // frames of the treads, quickly), facing three enemy tanks it took
        // out, burnt-out wrecks still trailing smoke
        g.shadow(lay.lx, gy - 8 * s, 40 * s, 9 * s, 0.4);
        const tk = A("tanque-jugador3-" + (((t >> 2) % 2) + 1), 84, 90);
        if (tk) g.sprite(tk, lay.lx, y + Math.sin(t * 0.1) * 2, { rot: Math.PI / 2 });
        for (const [n, dx, dy, rot, sm] of [["basico", -26, 0, 0.5, 0], ["rapido", 30, -40, -0.9, 1], ["blindado", -14, -96, 2.2, 2]]) {
          const wr = A(`restos-${n}${f + 1}`, 74, 74);
          if (wr) g.sprite(wr, lay.rx + dx * s, y + dy * s, { rot });
          const u = ((t * 0.006 + sm / 3) % 1);
          const smk = A("humo-negro" + (sm + 1), 44, 44);
          if (smk) g.sprite(smk, lay.rx + dx * s + u * 14 * s, y + dy * s - 10 * s - u * 60 * s, { alpha: 0.6 * (1 - u), sx: 0.6 + u, sy: 0.6 + u });
        }
      }
    }

    return { update, draw, ending, victory, intro: () => !!st.intro, _peek: () => ({ st, player, enemies, spawnPower, base, get queue() { return queue; }, rubble: () => rubble, cells: () => cells, hitRubble, setFort: () => setFort(STEEL), get power() { return power; }, set power(v) { power = v; }, mines: () => mines, get minesMax() { return minesMax; }, get stars() { return stars; }, set stars(v) { stars = v; }, get armor() { return armor; }, set armor(v) { armor = v; }, playerHit, killEnemy, fire, explodeAt, get bullets() { return bullets; }, get wrecks() { return wrecks; }, get missiles() { return missiles; }, set missileT(v) { missileT = v; } }) };
  }

  Retro.register({
    id: "wars",
    art: "wars",
    title: "WARS",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#ffe08a", sad: ["TU TANQUE CAYÓ", "El enemigo tomó la ciudad"], record: ["¡HÉROE DE GUERRA!", "Caíste en combate, pero con honores de récord"], win: "Defendiste toda la ciudad: victoria total" },
    hardcore: Retro.hardcoreDef("wars"),
    // the power-ups add up from level to level: the level picker can start it all over
    resettable: true,
    desc: "Defendé la base a cañonazos",
    color: "#ffd23f",
    // the loading screen: your tank, side on, rolling along the bar (its
    // hull and turret as in the endings, smaller)
    runner(x, y, t) {
      const k = 0.6;
      const hull = g.asset("carga/wars-lado-jugador-casco" + (((t >> 2) % 2) + 1), Math.round(132 * k), Math.round(54 * k));
      const tur = g.asset("carga/wars-lado-jugador-torreta", Math.round(120 * k), Math.round(40 * k));
      if (!hull || !tur) return false;
      const cx = x - 12, cy = y - 25 * k + Math.sin(t * 0.9) * 0.4;
      g.shadow(cx, y, 34, 3, 0.4);
      g.sprite(tur, cx + 16 * k, cy - 22 * k);
      g.sprite(hull, cx, cy);
    },
    music,
    levels: MAPS.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js),
    // the code-drawn one below while it isn't loaded
    iconArt: "wars-icono",
    icon(c, w, h) {
      const ill = g.asset("wars-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        c.drawImage(ill, (w - 160 * k) / 2, (h - 64 * k) / 2, 160 * k, 64 * k);
        return;
      }
      c.fillStyle = g.lin(0, 0, 0, h, ["#1c2232", "#10141f"], c);
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(90,200,255,0.18)";
      c.lineWidth = 1;
      for (let x = 0; x < w; x += T) (c.beginPath(), c.moveTo(x + 0.5, 0), c.lineTo(x + 0.5, h), c.stroke());
      for (let y = 0; y < h; y += T) (c.beginPath(), c.moveTo(0, y + 0.5), c.lineTo(w, y + 0.5), c.stroke());
      for (let x = 0; x < w; x += S) {
        c.drawImage(brickCell(1), x, h * 0.45, S, S);
        if (x % (S * 4) === 0) c.drawImage(steelCell(), x, h * 0.45 + S, S, S);
      }
      for (let x = 0; x < S * 4; x += S) c.drawImage(treeCell(), w - S * 4 + x, 6, S, S);
      const d = (img, x, y, rot, k) => {
        c.save();
        c.translate(x, y);
        c.rotate(rot);
        c.drawImage(img, (-img.lw * k) / 2, (-img.lh * k) / 2, img.lw * k, img.lh * k);
        c.restore();
      };
      d(art("tanque-jugador-2", 32, 34) || tankSprite("player", 1), w * 0.3, h * 0.8, 0, 1.3);
      d(art("tanque-potente-2", 32, 34) || tankSprite("potente", 1), w * 0.68, h * 0.24, Math.PI, 1.3);
      g.ellipse(w * 0.3, h * 0.58, 2.4, 5, "#fff6c8", c);
      g.ellipse(w * 0.3, h * 0.58, 5, 8, "rgba(255,210,80,0.35)", c);
    },
  });
})();
