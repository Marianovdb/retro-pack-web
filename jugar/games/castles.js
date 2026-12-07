// CASTLES — a castle under siege: a wooden shield bats a cannonball
// against walls of stone. Timed smashes, powder kegs and ice, and
// from level 11 on the wall creeps down towards you.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;
  const FW = 420, FH = 348, FY = 6;
  const WALL = 10;
  const BW = 30, BH = 15, BX0 = 15, BY0 = 46;
  const PADDLE_Y = FH - 28;
  const BARRIER_Y = PADDLE_Y + 17;
  const DANGER = PADDLE_Y - 40; // the creeping wall costs a life past this line
  const FLOOR_Y = PADDLE_Y + 24; // the glass floor the knight stands on
  // losing a life: the glass cracks, shatters, the knight falls, it mends
  const CRACK = 22, MEND = 100, DYING = 124;
  const SWING = 10; // frames a smash stays armed after pressing A
  const RECHARGE = 180; // frames (3 s) after arming one before A can arm another
  const R = 5.5; // cannonball radius
  const MAX_CAPS = 1; // power-ups falling at once, at most
  const SHIELD_HP = 5; // archers' arrows that break the shield
  const BURN = 180; // frames an iron-strapped block burns after a smash before it breaks
  const AIM = 45; // frames the archer takes aiming before letting go

  // "Final Stage Rush" (0:12.5 to 2:53): a recorded track, looped by the engine
  const music = { file: "music/castles.mp3" };

  // light, dark, points: what castles are built of
  const COLORS = {
    r: ["#d8745e", "#8a3424", 90], // red brick
    o: ["#e88a5a", "#9a4022", 80], // terracotta roof tiles
    y: ["#efdcaa", "#ae8c58", 70], // sandstone
    g: ["#b4b8b0", "#5e6660", 60], // mossy stone
    c: ["#f2ead8", "#a89c84", 50], // limestone
    b: ["#6a80b0", "#2a3658", 40], // slate roof
    p: ["#b088f0", "#4a1a8a", 100], // amethyst
    s: ["#a8703e", "#5a3418", 50], x: ["#fff3b0", "#c89410", 0], // planks with iron straps, gold
    T: ["#ffd23f", "#d8302a", 120], I: ["#e8fbff", "#7fd0ff", 60],
  };

  const LEVELS = Retro.LEVELS.castles;

  const POWER = {
    E: { col: "#4c7dff", name: "ESCUDO GRANDE", short: "Grande" },
    M: { col: "#b06cff", name: "TRES BALAS", short: "Tres balas" },
    F: { col: "#ff6a2a", name: "BALA DE FUEGO", short: "Fuego" },
    G: { col: "#e0a040", name: "CAÑÓN", short: "Cañón" },
    L: { col: "#a8743a", name: "BALLESTA", short: "Ballesta" },
    B: { col: "#22a855", name: "EMPALIZADA", short: "Empalizada" },
    V: { col: "#ff5aa8", name: "+1 VIDA", short: "+1 vida" },
  };

  // ---------------------------------------------------------------- sprites
  // The illustrations (web/assets/castles, tools/art/castles.js); every
  // sprite falls back to the code-drawn one below while they aren't loaded.
  const art = (name, w, h, pal) => g.asset("castles/" + name, w, h, pal);
  {
    // rubble in the colours of each material
    const rubble = {};
    for (const k of "roygcbpsx") rubble[k] = { c1: COLORS[k][0], c2: COLORS[k][1] };
    rubble.T = { c1: "#c8843e", c2: "#6a3a14" };
    rubble.I = { c1: "#e8fbff", c2: "#7fd0ff" };
    Retro.assets.palettes.castles = { escombro1: rubble, escombro2: rubble, escombro3: rubble };
  }
  // a block's illustration: damage 1 sound, 2 cracked, 3 about to break
  function brickArt(ch, dmg) {
    if (ch === "T") return art("barril" + (((Retro.frame >> 3) % 2) + 1), BW, 18);
    if (ch === "I") return art("hielo", BW, BH);
    return art(`bloque-${ch}${dmg}`, BW, BH);
  }
  // stone blocks tinted by colour; iron-strapped stone (s) and gold (x);
  // a powder keg (T) and a block of ice (I)
  function brickSprite(ch, dmg) {
    return g.cached(`lad-b-${ch}-${dmg}`, BW, BH, (c) => {
      c.lineCap = "round";
      c.lineJoin = "round";
      const line = (col, w, pts) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      g.rrect(0.5, 1.5, BW - 1, BH - 1.5, 3, "rgba(0,0,0,0.35)", null, 0, c);
      if (ch === "T") {
        // a keg on its side: staves, iron hoops and a red band with a skull
        g.rrect(1, 1, BW - 2, BH - 3, 6, g.lin(0, 1, 0, BH - 2, ["#e0a464", "#8a4a1e"], c), null, 0, c);
        for (const y of [4.5, 8.5]) line("rgba(60,25,5,0.35)", 0.8, [[3, y], [BW - 3, y]]);
        for (const x of [5, BW - 5]) g.rrect(x - 1.3, 1, 2.6, BH - 3, 1, "#6a6e7a", null, 0, c);
        g.rrect(BW / 2 - 6, 1, 12, BH - 3, 1, "#d8302a", null, 0, c);
        g.circle(BW / 2, 5.8, 3, "#fff6e8", null, 0, c);
        g.rrect(BW / 2 - 1.8, 7.2, 3.6, 2.6, 0.6, "#fff6e8", null, 0, c);
        g.circle(BW / 2 - 1.2, 5.8, 0.9, "#2a0a08", null, 0, c);
        g.circle(BW / 2 + 1.2, 5.8, 0.9, "#2a0a08", null, 0, c);
        return;
      }
      if (ch === "I") {
        g.rrect(1, 1, BW - 2, BH - 3, 3, g.lin(0, 1, 0, BH - 2, ["rgba(240,252,255,0.95)", "rgba(110,200,255,0.85)"], c), "rgba(255,255,255,0.8)", 1, c);
        c.fillStyle = "rgba(255,255,255,0.55)";
        for (const x of [5, 11]) {
          c.beginPath();
          c.moveTo(x, BH - 3);
          c.lineTo(x + 4, 1.5);
          c.lineTo(x + 6.5, 1.5);
          c.lineTo(x + 2.5, BH - 3);
          c.closePath();
          c.fill();
        }
        line("rgba(60,140,210,0.5)", 0.8, [[BW - 9, 2], [BW - 12, 6], [BW - 8, 9], [BW - 10, BH - 3]]);
        return;
      }
      const [hi, lo] = COLORS[ch];
      g.rrect(1, 1, BW - 2, BH - 3, 3, g.lin(0, 1, 0, BH - 2, [hi, lo], c), null, 0, c);
      // chiselled stone: a lit top edge, a shaded bottom and a few pits
      g.rrect(3, 2, BW - 6, 2, 1, "rgba(255,255,255,0.4)", null, 0, c);
      g.rrect(2, BH - 4.5, BW - 4, 1.4, 0.7, "rgba(0,0,0,0.18)", null, 0, c);
      for (const [x, y, r] of [[7, 8, 0.9], [19, 6.5, 0.7], [24, 9.5, 1]]) g.circle(x, y, r, "rgba(0,0,0,0.16)", null, 0, c);
      if (ch === "r") {
        // mortar between small bricks
        line("rgba(240,215,190,0.5)", 0.8, [[2, 6.5], [BW - 2, 6.5]]);
        for (const [x, y0, y1] of [[10, 1.5, 6.5], [21, 1.5, 6.5], [5, 6.5, BH - 2.5], [15.5, 6.5, BH - 2.5], [26, 6.5, BH - 2.5]]) line("rgba(240,215,190,0.5)", 0.8, [[x, y0], [x, y1]]);
      } else if (ch === "o" || ch === "b") {
        // overlapping rows of roof tiles
        c.strokeStyle = ch === "o" ? "rgba(90,30,10,0.45)" : "rgba(20,24,44,0.5)";
        c.lineWidth = 0.9;
        for (const [y, off] of [[6, 0], [11, 3.5]]) {
          c.beginPath();
          for (let x = 2 + off; x < BW - 3; x += 7) {
            c.moveTo(x, y - 3);
            c.quadraticCurveTo(x + 3.5, y + 1, x + 7, y - 3);
          }
          c.stroke();
        }
      } else if (ch === "g") {
        // moss creeping over the top
        for (const [x, r] of [[5, 2.2], [9, 1.6], [20, 2], [24, 1.4]]) g.circle(x, 2.5, r, "rgba(90,140,60,0.75)", null, 0, c);
      }
      if (ch === "s" || ch === "x") {
        // iron straps with rivets
        for (const x of [7, BW - 7]) {
          g.rrect(x - 1.8, 1, 3.6, BH - 3, 0.8, ch === "x" ? "#7a5a10" : "#4a4656", null, 0, c);
          for (const y of [4, BH - 5.5]) g.circle(x, y, 0.9, ch === "x" ? "#fff3b0" : "#e8e4f0", null, 0, c);
        }
      }
      if (dmg) line("rgba(40,40,60,0.6)", 1.2, [[11, 2], [14, 6], [12, 8], [17, 12]]);
    });
  }

  // the power-up icons, drawn in white on a round token
  function powerIcon(c, kind, x, y) {
    c.beginPath();
    if (kind === "E") {
      g.rrPath(c, x - 7.5, y - 0.5, 15, 4.5, 2);
      c.fill();
      c.beginPath();
      c.moveTo(x - 7.5, y - 4);
      c.lineTo(x + 7.5, y - 4);
      c.moveTo(x - 5, y - 6.5);
      c.lineTo(x - 7.5, y - 4);
      c.lineTo(x - 5, y - 1.5);
      c.moveTo(x + 5, y - 6.5);
      c.lineTo(x + 7.5, y - 4);
      c.lineTo(x + 5, y - 1.5);
      c.stroke();
    } else if (kind === "M") {
      for (const [dx, dy] of [[-4.5, 2.5], [4.5, 2.5], [0, -4]]) {
        c.moveTo(x + dx + 2.8, y + dy);
        c.arc(x + dx, y + dy, 2.8, 0, Math.PI * 2);
      }
      c.fill();
    } else if (kind === "F") {
      c.moveTo(x, y - 8);
      c.bezierCurveTo(x + 7, y - 2, x + 6, y + 6, x, y + 6.5);
      c.bezierCurveTo(x - 6, y + 6, x - 6.5, y - 1, x - 2, y - 3.5);
      c.bezierCurveTo(x - 1.5, y - 1, x + 1, y - 2.5, x, y - 8);
      c.fill();
    } else if (kind === "G") {
      // a cannon aiming up
      c.moveTo(x - 4, y + 5);
      c.lineTo(x + 5, y - 5);
      c.stroke();
      c.beginPath();
      c.arc(x - 3, y + 5, 3, 0, Math.PI * 2);
      c.fill();
    } else if (kind === "L") {
      c.arc(x, y + 3, 7, Math.PI * 1.15, Math.PI * 1.85);
      c.moveTo(x - 5.7, y - 1);
      c.lineTo(x + 5.7, y - 1);
      c.moveTo(x, y + 7);
      c.lineTo(x, y - 6);
      c.stroke();
      c.beginPath();
      c.moveTo(x, y - 8.5);
      c.lineTo(x - 2.8, y - 4.5);
      c.lineTo(x + 2.8, y - 4.5);
      c.closePath();
      c.fill();
    } else if (kind === "B") {
      for (let i = 0; i < 4; i++) {
        const sx = x - 7 + i * 4;
        c.moveTo(sx, y + 6);
        c.lineTo(sx, y - 3);
        c.lineTo(sx + 1.5, y - 6);
        c.lineTo(sx + 3, y - 3);
        c.lineTo(sx + 3, y + 6);
        c.closePath();
      }
      c.fill();
    } else {
      c.moveTo(x, y + 6);
      c.bezierCurveTo(x - 9, y, x - 5, y - 8, x, y - 3.5);
      c.bezierCurveTo(x + 5, y - 8, x + 9, y, x, y + 6);
      c.fill();
    }
  }
  function tokenSprite(kind) {
    const img = art("mejora-" + kind, 26, 26);
    if (img) return img;
    return g.cached("lad-tok-" + kind, 26, 26, (c) => {
      const P = POWER[kind];
      g.circle(13, 14.5, 11, "rgba(0,0,0,0.35)", null, 0, c);
      g.circle(13, 13, 11, g.rad(9, 8, 1, 14, ["#ffffff", P.col, P.col], c), "#ffffff", 1.6, c);
      c.lineCap = "round";
      c.lineJoin = "round";
      c.lineWidth = 2.2;
      c.fillStyle = c.strokeStyle = "rgba(40,10,20,0.35)";
      powerIcon(c, kind, 13.6, 13.8);
      c.fillStyle = c.strokeStyle = "#ffffff";
      powerIcon(c, kind, 13, 13);
    });
  }

  // the courtyard: dark stone walls and a frame of grey blocks
  function fieldSprite() {
    const wall = art("muro", 10, 32);
    return g.cached("lad-field" + (wall ? "-art" : ""), FW, FH + 20, (c) => {
      g.rrect(0, 0, FW, FH + 20, 18, g.lin(0, 0, 0, FH + 20, ["#2a2238", "#1c1828", "#141020"], c), null, 0, c);
      c.save();
      g.rrPath(c, 0, 0, FW, FH + 20, 18);
      c.clip();
      c.strokeStyle = "rgba(255,255,255,0.045)";
      c.lineWidth = 1;
      c.beginPath();
      for (let r = 0, y = WALL; y < FH + 20; r++, y += 22) {
        c.moveTo(0, y);
        c.lineTo(FW, y);
        for (let x = (r % 2) * 22; x < FW; x += 44) {
          c.moveTo(x, y);
          c.lineTo(x, y + 22);
        }
      }
      c.stroke();
      const stone = (x, y, w, h) => {
        g.rrect(x, y, w, h, 2, g.lin(0, y, 0, y + h, ["#8a8098", "#4e4660"], c), null, 0, c);
        g.rrect(x + 1, y + 1, w - 2, 1.5, 0.75, "rgba(255,255,255,0.22)", null, 0, c);
      };
      if (wall)
        for (let y = -8; y < FH + 20; y += 32) {
          c.drawImage(wall, 0, y, WALL, 32);
          c.drawImage(wall, FW - WALL, y + 16, WALL, 32);
        }
      else
        for (let y = -8; y < FH + 20; y += 16) {
          stone(0, y, WALL, 15);
          stone(FW - WALL, y + 8, WALL, 15);
        }
      for (let x = -6; x < FW; x += 28) stone(x, 0, 27, WALL);
      c.restore();
    });
  }

  // the wooden shield: planks, iron caps (crossbows with the ballesta) and
  // a coat of arms
  // the illustrated shield in three slices, with its mounts; false without the art
  function drawPaddleArt(c, cx, y, w, o) {
    const L = art("escudo-izq", 12, 12), M = art("escudo-medio", 20, 12), Rr = art("escudo-der", 12, 12), E = art("escudo-emblema", 12, 12);
    if (!L || !M || !Rr || !E) return false;
    const x = cx - w / 2;
    c.drawImage(M, x + 10, y, w - 20, 12);
    c.drawImage(L, x, y, 12, 12);
    c.drawImage(Rr, x + w - 12, y, 12, 12);
    c.drawImage(E, cx - 6, y, 12, 12);
    if (o.bow) for (const ex of [x + 5, x + w - 5]) c.drawImage(art("ballesta", 12, 10), ex - 6, y - 8, 12, 10);
    if (o.cannon) c.drawImage(art(o.cannon, 16, 24), cx - 8, y - 15, 16, 24);
    return true;
  }
  function drawPaddle(c, cx, y, w, o) {
    if (drawPaddleArt(c, cx, y, w, o)) return;
    const x = cx - w / 2;
    g.rrect(x, y, w, 12, 4, g.lin(0, y, 0, y + 12, ["#e8a868", "#a8682e", "#6a3e18"], c), null, 0, c);
    c.strokeStyle = "rgba(60,25,5,0.4)";
    c.lineWidth = 1;
    c.beginPath();
    for (let px = x + 13; px < x + w - 10; px += 10) {
      if (Math.abs(px - cx) < 7) continue;
      c.moveTo(px, y + 2);
      c.lineTo(px, y + 10);
    }
    c.stroke();
    for (const ex of [x, x + w - 10]) {
      g.rrect(ex, y, 10, 12, 3, g.lin(0, y, 0, y + 12, ["#e0e4f0", "#6a6e7a"], c), null, 0, c);
      g.circle(ex + 5, y + 3.5, 1, "#3a3e48", null, 0, c);
      g.circle(ex + 5, y + 8.5, 1, "#3a3e48", null, 0, c);
      if (o.bow) {
        c.strokeStyle = "#6a3e18";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(ex + 5, y + 4, 7, Math.PI * 1.2, Math.PI * 1.8);
        c.stroke();
        c.strokeStyle = "#f0e8d8";
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(ex + 5 - 5.7, y - 0.1);
        c.lineTo(ex + 5 + 5.7, y - 0.1);
        c.stroke();
        g.rect(ex + 4.3, y - 6, 1.4, 6, "#c89058");
      }
    }
    // the coat of arms
    c.beginPath();
    c.moveTo(cx - 5, y + 1.5);
    c.lineTo(cx + 5, y + 1.5);
    c.lineTo(cx + 5, y + 6);
    c.quadraticCurveTo(cx + 5, y + 10, cx, y + 11.5);
    c.quadraticCurveTo(cx - 5, y + 10, cx - 5, y + 6);
    c.closePath();
    c.fillStyle = "#d8302a";
    c.fill();
    c.strokeStyle = "#ffd23f";
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = "#ffd23f";
    c.fillRect(cx - 0.8, y + 3, 1.6, 6.5);
    c.fillRect(cx - 3, y + 5, 6, 1.6);
  }

  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = { score: 0, lives: 3, level: (api.level || 1) - 1, t: 0, banner: 0, bannerText: "", clearT: 0, loop: 0, shake: 0, fire: 0, barrier: false };
    // hardcore (see the engine): one run, saved at the start of every level
    // (st.level counts from 0 here)
    const HC = api.hardcore(st, [], { first: 0 });
    st.intro = st.level === 0 && !HC.on;
    let bricks, balls, caps, arrows, shots, booms, rings;
    // looks only: effects (rubble, dust, flashes) and how the characters feel
    // (each mood lasts until the frame it holds)
    let effects = [];
    const mood = { push: 0, cheer: 0, hurt: 0, shout: 0, flee: 0, angry: 0 };
    const effect = (name, x, y, o) => effects.push(Object.assign({ name, x, y, vx: 0, vy: 0, rot: 0, vr: 0, g: 0, born: st.t, life: 30 }, o));
    const paddle = { x: FW / 2, w: 64, vx: 0, wide: 0, bow: 0, cannon: 0, fired: 0, cool: 0, swing: 0, recharge: 0, flash: 0, hits: 0, stuck: [] };
    // a new shield: no arrows in it
    const mend = () => ((paddle.hits = 0), (paddle.stuck = []));
    // how long the archer waits between arrows (shorter in later castles)
    const shotEvery = () => Math.max(150, 270 - (st.level % LEVELS.length) * 5 - st.loop * 30);

    function baseSpeed() {
      return Math.min(4.2 + (st.level % LEVELS.length) * 0.08 + st.loop * 0.6, 6.4);
    }
    // how often the wall creeps down a row (levels 11 to 20, and every later
    // lap); the last castle, the biggest, gives you more time
    const creepEvery = () => Math.max(600, 1200 - st.loop * 150) * (st.level % LEVELS.length === LEVELS.length - 1 ? 1.5 : 1);
    // gold only breaks to a smashed arrow or ball coming back in flames, so it doesn't
    // count to clear a level (breaking it just opens the way)
    const solid = (b) => b.ch !== "x";

    function newBall() {
      balls = [{ x: paddle.x, y: PADDLE_Y - 7, vx: 0, vy: 0, sp: baseSpeed(), stuck: true, off: 0, stuckT: 0, trail: [], pierce: 0, ice: 0 }];
    }

    function loadLevel() {
      const def = LEVELS[st.level % LEVELS.length];
      st.loop = Math.floor(st.level / LEVELS.length);
      st.name = def.name;
      api.reached(st.level + 1);
      bricks = [];
      // hardcore: the first lap is the normal game; from the second one the
      // castle starts 2 rows closer to your shield, one more every lap, never
      // closer than 2 rows above the danger line
      const room = Math.floor((DANGER - 2 * BH - (BY0 + def.map.length * BH)) / BH);
      const y0 = BY0 + (st.loop ? Math.max(0, Math.min(1 + st.loop, room)) : 0) * BH;
      def.map.forEach((row, r) =>
        [...row].forEach((ch, c) => {
          if (ch === ".") return;
          const hits = ch === "s" ? 2 + st.loop : ch === "x" ? Infinity : 1;
          bricks.push({ ch, x: BX0 + c * BW, y: y0 + r * BH, hits, max: hits, hitT: 0 });
        })
      );
      caps = [];
      arrows = [];
      shots = [];
      booms = [];
      rings = [];
      effects = [];
      mend();
      st.shotT = shotEvery() + 60;
      paddle.wide = paddle.bow = paddle.cannon = paddle.fired = paddle.swing = paddle.recharge = 0;
      st.fire = 0;
      st.dying = null;
      st.startBricks = bricks.filter(solid).length;
      st.creep = st.level % LEVELS.length >= 10 || st.loop > 0;
      st.creepT = creepEvery();
      st.down = 0;
      st.shift = 0;
      newBall();
      st.banner = 100;
      st.bannerText = HC.tag() + tr("NIVEL {n}", { n: st.level + 1 });
    }
    loadLevel();
    // hardcore left mid-level: the castle, the balls and the shield as they were
    api.persist({
      save: () => ({ st, paddle, bricks, balls, caps, arrows, shots, booms, rings }),
      load: (s) => {
        Object.assign(st, s.st);
        Object.assign(paddle, s.paddle);
        ({ bricks, balls, caps, arrows, shots, booms, rings } = s);
        effects = [];
      },
    });

    // returns true when the brick breaks; ball is the one that hit it (if
    // any), melt = a fireball, which breaks iron in one go, arrow = a smashed
    // arrow (or ball) in flames, the only thing that breaks gold
    function hitBrick(b, ball, melt, arrow) {
      b.hitT = 8;
      if (!solid(b) && !arrow) {
        api.sfx("steel");
        return false;
      }
      b.hits = melt ? 0 : b.hits - 1;
      if (b.hits > 0) {
        // a smashed ball sets the wooden planks alight: it breaks in 3 s
        if (ball && ball.pierce > 0 && b.ch === "s" && !b.burn) {
          b.burn = BURN;
          floats.add(b.x + BW / 2, b.y - 4, "¡EN LLAMAS!", "#ff9a3a");
          parts.burst(b.x + BW / 2, b.y + BH / 2, 10, ["#fff6b0", "#ffc83a", "#ff5a1a"], { speed: 2.2, life: 24, up: 1 });
          api.sfx("crash");
          return false;
        }
        api.sfx("steel");
        return false;
      }
      // power-ups only fall from the blocks someone is standing on
      const carried = !!onTop().find((o) => o.b === b);
      bricks.splice(bricks.indexOf(b), 1);
      st.score += b.ch === "s" ? 50 * (st.loop + 1) : b.ch === "x" ? 200 : COLORS[b.ch][2];
      const cx = b.x + BW / 2, cy = b.y + BH / 2;
      if (carried) dropCap(cx, cy);
      if (b.ch === "T") {
        booms.push({ x: cx, y: cy, t: 7 });
        api.sfx("tick");
        return true;
      }
      api.sfx("brick");
      // rubble flies; the defenders shout and the royals get angry
      for (let k = 0; k < 3; k++) effect("escombro" + (k + 1), cx + U.rnd(-8, 8), cy, { pal: b.ch, vx: U.rnd(-1.6, 1.6), vy: U.rnd(-2.5, -0.5), g: 0.15, vr: U.rnd(-0.2, 0.2), life: 40 });
      mood.shout = st.t + 50;
      mood.angry = st.t + 90;
      parts.burst(cx, cy, 10, [COLORS[b.ch][0], COLORS[b.ch][1], "#fff"], { speed: 2.6, life: 30, gravity: 0.08 });
      parts.burst(cx, cy, 3, ["rgba(150,140,160,0.45)"], { speed: 0.8, life: 30, r: 5, rmin: 3, gravity: -0.02 });
      if (b.ch === "x") {
        floats.add(cx, cy, "¡ORO!", "#ffe27a");
        parts.burst(cx, cy, 14, ["#fff8c8", "#ffd84a", "#c89410"], { speed: 3, life: 34, gravity: 0.06 });
        st.shake = Math.max(st.shake, 4);
      }
      if (b.ch === "I" && ball) {
        ball.ice = 300;
        floats.add(cx, cy, "¡HIELO!", "#bff0ff");
      }
      return true;
    }
    function dropCap(x, y) {
      if (caps.length >= MAX_CAPS) return;
      const kinds = ["E", "M", "F", "G", "L", "B", "E", "M"];
      if (U.chance(0.25)) kinds.push("V");
      caps.push({ x, y, kind: U.pick(kinds) });
    }

    // who stands on the castle: the king or queen on the highest block, and
    // up to four archers and soldiers on every third block open to the sky
    // (worked out again only when a block breaks or a level starts)
    let topsOf = null, topsN = -1, topsMemo = [];
    function onTop() {
      if (topsOf === bricks && topsN === bricks.length) return topsMemo;
      topsOf = bricks;
      topsN = bricks.length;
      return (topsMemo = findTops());
    }
    function findTops() {
      const tops = [];
      for (const b of bricks) {
        if (bricks.some((o) => o !== b && o.x === b.x && o.y < b.y)) continue;
        tops.push(b);
      }
      // nobody stands on gold: it almost never breaks, so their power-up
      // would never fall
      const free = tops.filter((b) => b.ch !== "x");
      const spots = free.length ? free : tops;
      if (!spots.length) return [];
      spots.sort((a, b) => a.y - b.y || a.x - b.x);
      // up to four more besides the royal, spread out when there's room
      const step = Math.max(1, Math.min(3, Math.floor((spots.length - 1) / 4)));
      return [{ b: spots[0], royal: true }].concat(spots.slice(1).filter((_, i) => i % step === 0).slice(0, 4).map((b, i) => ({ b, archer: i % 2 === 0 })));
    }

    // the one archer who shoots at the knight: the first one on the castle
    const shooter = () => onTop().find((o) => o.archer);

    // Moves the ball one small step along one axis; bounces on bricks/walls.
    // A smashed ball or a fireball goes through what it breaks.
    function stepAxis(ball, axis, d) {
      if (axis === "x") ball.x += d;
      else ball.y += d;
      for (let i = bricks.length - 1; i >= 0; i--) {
        const b = bricks[i];
        if (!(ball.x + R > b.x && ball.x - R < b.x + BW && ball.y + R > b.y && ball.y - R < b.y + BH)) continue;
        // the smashed ball in flames breaks gold too, like a smashed arrow
        const gold = b.ch === "x" && ball.pierce > 0;
        const pierce = (ball.pierce > 0 || st.fire > 0) && (b.ch !== "x" || gold);
        const broke = gold ? hitBrick(b, ball, true, true) : hitBrick(b, ball, st.fire > 0);
        ball.sp = Math.min(ball.sp + 0.02, 7.6);
        if (pierce && broke) {
          if (!st.fire || gold) ball.pierce--;
          continue;
        }
        if (axis === "x") {
          ball.x -= d;
          ball.vx = -ball.vx;
        } else {
          ball.y -= d;
          ball.vy = -ball.vy;
        }
        return;
      }
      if (ball.x < WALL + R) (ball.x = WALL + R, (ball.vx = Math.abs(ball.vx)), api.sfx("wall"));
      if (ball.x > FW - WALL - R) (ball.x = FW - WALL - R, (ball.vx = -Math.abs(ball.vx)), api.sfx("wall"));
      if (ball.y < WALL + R) (ball.y = WALL + R, (ball.vy = Math.abs(ball.vy)), api.sfx("wall"));
    }

    function launch(ball, rel) {
      const a = U.clamp(rel, -1, 1) * (Math.PI / 3);
      ball.vx = Math.sin(a) * ball.sp;
      ball.vy = -Math.cos(a) * ball.sp;
    }

    function startDying(x) {
      st.dying = { t: 0, x: U.clamp(x, WALL + 30, FW - WALL - 30), from: paddle.x };
      // the smash glow doesn't count down while dying: put it out now
      paddle.swing = paddle.flash = paddle.recharge = 0;
      balls = [];
      caps = [];
      arrows = [];
      shots = [];
      api.sfx("bump");
    }
    function loseLife() {
      st.lives--;
      mood.hurt = st.t + 70;
      api.sfx("die");
      if (st.lives <= 0) {
        api.gameOver(st.score);
        balls = [];
        st.clearT = 0;
        return false;
      }
      paddle.wide = paddle.bow = paddle.cannon = paddle.fired = 0;
      st.fire = 0;
      mend();
      st.shotT = shotEvery();
      newBall();
      return true;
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
      if (st.shake > 0) st.shake--;
      rings = rings.filter((r) => ++r.t < 18);
      if (st.clearT > 0) {
        if (--st.clearT === 0) {
          if (HC.cleared(st.level + 1)) return;
          st.level++;
          loadLevel();
        }
        parts.update();
        floats.update();
        return;
      }
      if (st.dying) {
        const d = st.dying;
        if (++d.t === CRACK) {
          // the glass shatters and the knight falls into the void
          api.sfx("crash");
          st.shake = 10;
          for (let k = 0; k < 14; k++) effect("cristal-pedazo" + ((k % 3) + 1), U.rnd(WALL + 10, FW - WALL - 10), FLOOR_Y + U.rnd(2, 14), { vx: U.rnd(-1.5, 1.5) + (k % 2 ? 1 : -1) * 0.5, vy: U.rnd(-2.5, 0.5), g: 0.25, vr: U.rnd(-0.3, 0.3), life: 70 });
        }
        if (d.t >= DYING) {
          st.dying = null;
          paddle.x = FW / 2;
          paddle.vx = 0;
          if (!loseLife()) return;
        }
        parts.update();
        floats.update();
        return;
      }
      const anyStuck = balls.some((b) => b.stuck);

      // paddle
      const target = (inp.held.left ? -1 : 0) + (inp.held.right ? 1 : 0);
      paddle.vx = target ? U.clamp(paddle.vx + target * 0.9, -7.5, 7.5) : paddle.vx * 0.6;
      const goalW = paddle.wide > 0 ? 100 : 64;
      paddle.w += (goalW - paddle.w) * 0.2;
      paddle.x = U.clamp(paddle.x + paddle.vx, WALL + paddle.w / 2, FW - WALL - paddle.w / 2);
      for (const k of ["wide", "bow", "cannon", "fired", "cool", "swing", "flash"]) if (paddle[k] > 0) paddle[k]--;
      // the smash is ready again: a flicker of sparks along the shield
      if (paddle.recharge > 0 && --paddle.recharge === 0) parts.burst(paddle.x, PADDLE_Y - 2, 6, ["#fff2b0", "#ffb03a"], { speed: 1.2, life: 14, gravity: -0.04 });
      if (st.fire > 0) st.fire--;
      const press = inp.pressed.a || inp.pressed.b;
      // A arms a smash for the next few frames (unless it's launching the
      // ball), then it takes 3 seconds to recharge, so it can't be spammed
      if (press && !anyStuck) {
        if (paddle.recharge === 0) {
          // the shield catches fire: a puff of sparks
          parts.burst(paddle.x, PADDLE_Y - 6, 8, ["#fff2b0", "#ffb03a", "#ff5a1a"], { speed: 1.8, life: 18, gravity: -0.05 });
          paddle.swing = SWING;
          paddle.recharge = RECHARGE;
        } else if (!paddle.bow) {
          // still recharging: only a wisp of smoke
          parts.burst(paddle.x, PADDLE_Y - 6, 3, ["rgba(150,140,160,0.5)"], { speed: 0.5, life: 20, r: 2.5, rmin: 1.5, gravity: -0.03 });
        }
      }

      // crossbow bolts
      if (paddle.bow > 0 && press && !anyStuck && paddle.cool === 0) {
        arrows.push({ x: paddle.x - paddle.w / 2 + 5, y: PADDLE_Y - 8 }, { x: paddle.x + paddle.w / 2 - 5, y: PADDLE_Y - 8 });
        paddle.cool = 12;
        api.sfx("shoot");
      }
      for (let i = arrows.length - 1; i >= 0; i--) {
        const l = arrows[i];
        l.y -= 7;
        let hit = l.y < WALL;
        for (let j = bricks.length - 1; j >= 0 && !hit; j--) {
          const b = bricks[j];
          if (l.x > b.x && l.x < b.x + BW && l.y - 10 < b.y + BH && l.y > b.y - 8) {
            hitBrick(b, null, false);
            hit = true;
          }
        }
        if (hit) arrows.splice(i, 1);
      }

      // the archer: aims for a moment, then shoots where the knight is now
      // (only while the ball is in play)
      const sh = shooter();
      if (sh && !anyStuck && --st.shotT <= 0) {
        st.shotT = shotEvery();
        const x = sh.b.x + BW / 2, y = sh.b.y + 2;
        const tx = paddle.x + U.rnd(-6, 6), ty = PADDLE_Y - 6;
        const sp = Math.min(3.2 + st.loop * 0.4 + (st.level % LEVELS.length) * 0.03, 4.6);
        const d = Math.hypot(tx - x, ty - y) || 1;
        shots.push({ x, y, vx: ((tx - x) / d) * sp, vy: ((ty - y) / d) * sp });
        api.sfx("shoot", 0.6);
      }
      // the arrows: a smash sends them back up in flames (they break the
      // first block they hit, gold too), otherwise they stick in the shield; the
      // fifth breaks it and the knight falls
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        if (s.back) {
          s.x += s.vx;
          s.y += s.vy;
          if (st.t % 2) parts.burst(s.x, s.y + 8, 1, ["#ffd23f", "#ff8a3d"], { speed: 0.5, life: 14, gravity: 0.02 });
          const b = bricks.find((b) => s.x > b.x && s.x < b.x + BW && s.y > b.y && s.y < b.y + BH);
          if (b || s.y < WALL || s.x < WALL || s.x > FW - WALL) {
            shots.splice(i, 1);
            if (b) hitBrick(b, null, true, true);
            parts.burst(s.x, s.y, 12, ["#fff2b0", "#ffb03a", "#ff5a1a"], { speed: 2.4, life: 22, gravity: 0.05 });
          }
          continue;
        }
        s.x += s.vx;
        s.y += s.vy;
        const top = PADDLE_Y - 6 - (paddle.swing > 0 ? 3 : 0);
        if (s.y >= top && s.y - s.vy < top + 6 && Math.abs(s.x - paddle.x) < paddle.w / 2 + 2) {
          if (paddle.swing > 0 || paddle.flash > 0) {
            // straight back up, a little to where the shield was moving
            s.back = true;
            s.vx = U.clamp(-s.vx * 0.5 + paddle.vx * 0.3, -2.5, 2.5);
            s.vy = -7;
            st.score += 50;
            floats.add(s.x, PADDLE_Y - 24, "¡DEVUELTA!", "#ffb03a");
            api.sfx("stomp");
            parts.burst(s.x, top, 12, ["#fff2b0", "#ffb03a", "#ff5a1a"], { speed: 2.4, life: 22, up: 1.2, gravity: -0.03 });
            parts.burst(s.x, top - 4, 4, ["rgba(60,50,50,0.5)"], { speed: 0.6, life: 36, r: 4, rmin: 2, gravity: -0.03 });
            continue;
          }
          shots.splice(i, 1);
          paddle.hits++;
          paddle.stuck.push({ k: U.clamp((s.x - paddle.x) / (paddle.w / 2), -0.85, 0.85), rot: Math.atan2(s.vy, s.vx) - Math.PI / 2 });
          mood.hurt = st.t + 30;
          st.shake = 3;
          api.sfx("hit");
          parts.burst(s.x, top + 2, 7, ["#e8a868", "#a8682e", "#6a3e18"], { speed: 1.8, life: 20, up: 1, gravity: 0.12 });
          if (paddle.hits >= SHIELD_HP) {
            // the shield bursts into splinters and the knight is left with nothing
            api.sfx("crash");
            st.shake = 8;
            for (let k = 0; k < 10; k++) effect("escudo-astilla" + ((k % 3) + 1), paddle.x + U.rnd(-paddle.w / 2, paddle.w / 2), top + 6, { vx: U.rnd(-2, 2), vy: U.rnd(-3.5, -1), g: 0.18, vr: U.rnd(-0.3, 0.3), life: 50 });
            st.banner = 100;
            st.bannerText = "¡TE ROMPIERON EL ESCUDO!";
            startDying(paddle.x);
            st.dying.bare = true;
            return;
          }
          floats.add(s.x, PADDLE_Y - 24, tr("ESCUDO {n}/{m}", { n: SHIELD_HP - paddle.hits, m: SHIELD_HP }), "#ff9a7a");
        } else if (s.y > FLOOR_Y + 2) {
          // missed: it breaks on the glass
          shots.splice(i, 1);
          api.sfx("steel", 0.5);
          parts.burst(s.x, FLOOR_Y, 6, ["#e8f8ff", "#c89058"], { speed: 1.6, up: 1.2, life: 16 });
        }
      }

      // balls
      let shot = false; // the cannon fires one ball per press
      for (let i = balls.length - 1; i >= 0; i--) {
        const ball = balls[i];
        if (ball.stuck && ball.gun) {
          // inside the cannon: it always comes out straight up
          ball.x = paddle.x;
          ball.y = PADDLE_Y - 14;
          ball.stuckT++;
          ball.trail = [];
          if (((press || inp.pressed.up) && !shot) || ball.stuckT > 240) {
            shot = true;
            ball.stuck = ball.gun = false;
            ball.y = PADDLE_Y - 22;
            ball.vx = 0;
            ball.vy = -ball.sp;
            paddle.fired = 10;
            st.shake = Math.max(st.shake, 2);
            api.sfx("boom", 0.7);
            parts.burst(paddle.x, PADDLE_Y - 20, 10, ["#fff6c0", "#ffd23f", "#ff8a3d"], { speed: 2.2, life: 16, up: 1.5 });
            parts.burst(paddle.x, PADDLE_Y - 18, 5, ["rgba(200,195,210,0.6)"], { speed: 0.8, life: 34, r: 4, rmin: 2, gravity: -0.04 });
          }
          continue;
        }
        if (ball.stuck) {
          ball.x = paddle.x + ball.off;
          ball.y = PADDLE_Y - 7;
          ball.stuckT++;
          if (ball.trail.length) ball.trail.shift(); // the smoke behind it fades out
          if (press || inp.pressed.up || ball.stuckT > 240) {
            ball.stuck = false;
            launch(ball, ball.off / (paddle.w / 2) + U.rnd(-0.15, 0.15));
            api.sfx("paddle");
          }
          continue;
        }
        ball.trail.push([ball.x, ball.y]);
        if (ball.trail.length > 8) ball.trail.shift();
        if (ball.ice > 0) ball.ice--;
        // normalise velocity to the current speed (ice slows it down)
        const sp = ball.sp * (ball.ice > 0 ? 0.65 : 1);
        const v = Math.hypot(ball.vx, ball.vy) || 1;
        ball.vx = (ball.vx / v) * sp;
        ball.vy = (ball.vy / v) * sp;
        // avoid near-horizontal loops
        if (Math.abs(ball.vy) < sp * 0.25) {
          ball.vy = Math.sign(ball.vy || 1) * sp * 0.25;
          ball.vx = Math.sign(ball.vx) * Math.sqrt(sp * sp - ball.vy * ball.vy);
        }
        const n = Math.ceil(sp / 2.5);
        for (let s = 0; s < n; s++) {
          stepAxis(ball, "x", ball.vx / n);
          stepAxis(ball, "y", ball.vy / n);
        }
        // the shield: the cannon swallows the ball, or it bounces (smashed if A was just pressed)
        if (ball.vy > 0 && ball.y + R >= PADDLE_Y - 6 && ball.y < PADDLE_Y + 4 && Math.abs(ball.x - paddle.x) < paddle.w / 2 + 5) {
          ball.y = PADDLE_Y - 11.5;
          ball.pierce = 0;
          if (paddle.cannon > 0) {
            ball.stuck = ball.gun = true;
            ball.stuckT = 0;
            ball.off = 0;
            ball.trail = [];
            api.sfx("place");
            parts.burst(paddle.x, PADDLE_Y - 16, 5, ["rgba(200,195,210,0.5)"], { speed: 0.6, life: 20, r: 3, rmin: 1.5, gravity: -0.03 });
            continue;
          }
          launch(ball, (ball.x - paddle.x) / (paddle.w / 2) + paddle.vx * 0.02);
          mood.push = st.t + 14;
          if (paddle.swing > 0) {
            ball.pierce = 3;
            paddle.swing = 0;
            paddle.flash = 14;
            st.shake = 3;
            floats.add(ball.x, PADDLE_Y - 24, "¡REMATE!", "#ffb21f");
            api.sfx("stomp");
            parts.burst(ball.x, PADDLE_Y - 8, 12, ["#fff6c0", "#ffd23f", "#ff8a3d"], { speed: 3, life: 22, up: 1 });
          } else {
            api.sfx("paddle");
            parts.burst(ball.x, PADDLE_Y - 6, 5, ["#ffffff", "#e8a868"], { speed: 1.5, life: 16 });
          }
        }
        // the palisade saves one ball
        if (st.barrier && ball.vy > 0 && ball.y + R > BARRIER_Y) {
          ball.y = BARRIER_Y - R;
          ball.vy = -Math.abs(ball.vy);
          st.barrier = false;
          api.sfx("crash");
          parts.burst(ball.x, BARRIER_Y, 14, ["#c89058", "#8a5a2a", "#e8c088"], { speed: 3, life: 30, gravity: 0.15, up: 1.5 });
        }
        if (ball.y + R >= FLOOR_Y) {
          balls.splice(i, 1);
          // the last ball breaks the glass; an extra one just bounces off it in sparks
          if (!balls.length) startDying(ball.x);
          else parts.burst(ball.x, FLOOR_Y, 8, ["#e8f8ff", "#9ad8ff"], { speed: 2, up: 1.5, life: 18 });
        }
      }
      if (st.dying) return;

      // powder kegs go off a moment after they're hit, and set off their neighbours
      for (let i = booms.length - 1; i >= 0; i--) {
        const bm = booms[i];
        if (--bm.t > 0) continue;
        booms.splice(i, 1);
        api.sfx("boom");
        st.shake = 8;
        rings.push({ x: bm.x, y: bm.y, t: 0 });
        effect("explosion", bm.x, bm.y, { life: 30 });
        mood.flee = st.t + 120;
        parts.burst(bm.x, bm.y, 24, ["#fff6c0", "#ffd23f", "#ff8a3d", "#e8402a"], { speed: 4.5, life: 34, gravity: 0.05 });
        parts.burst(bm.x, bm.y, 8, ["rgba(90,80,90,0.5)"], { speed: 1.2, life: 50, r: 8, rmin: 4, gravity: -0.02 });
        for (const b of bricks.filter((b) => Math.abs(b.x + BW / 2 - bm.x) <= BW * 2.2 && Math.abs(b.y + BH / 2 - bm.y) <= BH * 1.2)) hitBrick(b, null, false);
      }

      // the creeping wall: a row down every so often, and a life lost if it
      // reaches the shield (then it's pushed back up)
      if (st.creep && !anyStuck && --st.creepT <= 0) {
        st.creepT = creepEvery();
        st.shift += BH;
        st.down++;
        st.shake = 4;
        api.sfx("bump");
        for (const b of bricks) if (U.chance(0.3)) effect("polvo", b.x + BW / 2, b.y + BH + 6, { vy: -0.2, life: 30 });
      }
      if (st.shift > 0) {
        const d = Math.min(1, st.shift);
        st.shift -= d;
        for (const b of bricks) b.y += d;
        for (const bm of booms) bm.y += d;
        if (st.shift <= 0 && bricks.some((b) => b.y + BH > DANGER)) {
          const back = Math.min(st.down, 4);
          st.down -= back;
          for (const b of bricks) b.y -= back * BH;
          st.banner = 100;
          st.bannerText = "¡LA MURALLA TE ALCANZÓ!";
          startDying(paddle.x);
          return;
        }
      }

      // power-ups
      for (let i = caps.length - 1; i >= 0; i--) {
        const cp = caps[i];
        cp.y += 1.7;
        if (cp.y > PADDLE_Y - 12 && cp.y < PADDLE_Y + 8 && Math.abs(cp.x - paddle.x) < paddle.w / 2 + 12) {
          caps.splice(i, 1);
          floats.add(cp.x, PADDLE_Y - 20, POWER[cp.kind].name, POWER[cp.kind].col);
          st.score += 100;
          api.sfx(cp.kind === "V" ? "life" : "power");
          if (cp.kind === "E") paddle.wide = 900;
          if (cp.kind === "L") paddle.bow = 700;
          if (cp.kind === "G") paddle.cannon = 700;
          if (cp.kind === "F") st.fire = 480;
          if (cp.kind === "B") st.barrier = true;
          if (cp.kind === "V") st.lives++;
          if (cp.kind === "M") {
            const extra = [];
            for (const b of balls) {
              if (b.stuck) continue;
              const a = Math.atan2(b.vx, -b.vy);
              for (const da of [-0.45, 0.45]) extra.push({ ...b, trail: [], vx: Math.sin(a + da) * b.sp, vy: -Math.abs(Math.cos(a + da) * b.sp) });
            }
            balls.push(...extra.slice(0, 8));
          }
        } else if (cp.y > FH + 10) caps.splice(i, 1);
      }

      for (const b of bricks) if (b.hitT > 0) b.hitT--;
      // burning blocks: embers fly off, and when the fire is done the block falls apart
      let burnt = null;
      for (const b of bricks) {
        if (!b.burn) continue;
        b.burn--;
        if (st.t % 9 === 0) parts.burst(b.x + 4 + Math.random() * (BW - 8), b.y + 2, 1, ["#ffc83a", "#ff7a1a"], { speed: 0.6, life: 26, gravity: -0.04 });
        if (b.burn <= 0) (burnt = burnt || []).push(b);
      }
      if (burnt) for (const b of burnt) if (bricks.includes(b)) hitBrick(b, null, true);
      if (!bricks.some(solid)) {
        st.clearT = 140;
        st.banner = 130;
        st.bannerText = "¡NIVEL SUPERADO!";
        mood.cheer = st.t + 140;
        st.score += 1000;
        api.sfx("clear");
        arrows = [];
        shots = [];
        caps = [];
        booms = [];
      }
      parts.update();
      floats.update();
    }

    // ---------------------------------------------------------------- drawing
    // the siege camp painted behind the castle, a moon and its towers far away
    function drawSky(W) {
      // one landscape per castle (every 4 levels), sliding a little with the shield
      const n = (Math.floor((st.level % LEVELS.length) / 4) % 5) + 1;
      const pic = Retro.assets.get(`castles/paisaje${n}`);
      if (pic) {
        // the 16:9 painting covering the screen, cut a little more at the top
        // than at the bottom so the camp and the moat stay in view
        const sky = g.cached(`svg:castles/cielo${n}-${Math.round(W)}`, W + 24, H, (c, w) => {
          const k = Math.max(w / 640, H / 360);
          c.drawImage(pic, (w - 640 * k) / 2, (H - 360 * k) * 0.6, 640 * k, 360 * k);
        });
        ctx.drawImage(sky, -12 - (paddle.x - FW / 2) * 0.05, 0, W + 24, H);
        return;
      }
      g.rect(0, 0, W, H, g.lin(0, 0, 0, H, ["#0a0c2a", "#1a1440", "#2c1a3c"]));
      for (let i = 0; i < 46; i++) {
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(st.t * 0.03 + i * 1.7);
        g.circle((i * 137.5) % W, (i * 71.3) % 230, i % 3 ? 0.8 : 1.3, "#ffffff");
      }
      ctx.globalAlpha = 1;
      const mx = W * 0.1, my = 52;
      g.circle(mx, my, 40, g.rad(mx, my, 10, 40, ["rgba(255,240,200,0.25)", "rgba(255,240,200,0)"]));
      g.circle(mx, my, 17, "#fff4d0");
      g.circle(mx - 5, my - 3, 3.5, "rgba(200,180,140,0.35)");
      g.circle(mx + 5, my + 5, 2.5, "rgba(200,180,140,0.35)");
      ctx.fillStyle = "#120c26";
      for (let x = -20, i = 0; x < W + 40; x += 74, i++) {
        const th = 120 + ((i * 37) % 50);
        ctx.fillRect(x, H - 70, 74, 70);
        for (let m = 0; m < 74; m += 10) ctx.fillRect(x + m, H - 76, 6, 6);
        ctx.fillRect(x + 20, H - th, 30, th);
        for (let m = 0; m < 30; m += 8) ctx.fillRect(x + 18 + m, H - th - 7, 5, 7);
      }
      for (let x = -20, i = 0; x < W + 40; x += 74, i++) {
        const th = 120 + ((i * 37) % 50);
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(st.t * 0.05 + i * 3);
        g.rrect(x + 32, H - th + 18, 6, 9, 3, "#ffcf6a");
        ctx.globalAlpha = 1;
      }
    }

    function drawTorch(x, y) {
      const f = Math.sin(st.t * 0.4 + x) * 0.5 + Math.sin(st.t * 0.23 + y) * 0.5;
      const holder = art("antorcha", 8, 12), flame = art("llama" + (((st.t >> 3) + (x > 100 ? 1 : 0)) % 3 + 1), 8, 12);
      if (holder && flame) {
        g.circle(x, y - 6, 30, g.rad(x, y - 6, 2, 30, ["rgba(255,170,70,0.22)", "rgba(255,120,40,0)"]));
        ctx.drawImage(holder, x - 4, y - 5, 8, 12);
        ctx.drawImage(flame, x - 4, y - 16, 8, 12);
        return;
      }
      g.circle(x, y - 6, 30, g.rad(x, y - 6, 2, 30, ["rgba(255,170,70,0.22)", "rgba(255,120,40,0)"]));
      g.rect(x - 1.5, y - 2, 3, 9, "#3a3040");
      g.rrect(x - 3.5, y - 4, 7, 3, 1, "#5a4a5a");
      g.ellipse(x, y - 9 - f, 3.6, 6 + f, "#ff7a2a");
      g.ellipse(x, y - 8 - f * 0.5, 2.2, 4 + f * 0.5, "#ffd23f");
    }

    // the defenders on top of the highest blocks, the king or queen on the highest of all
    function drawDefenders() {
      const people = onTop();
      if (!people.length || !art("arquero-asoma1", 16, 21)) return;
      const ball = balls.find((b) => !b.stuck) || balls[0];
      // pupils that follow the ball
      const look = (ex, ey) => {
        if (!ball) return;
        const a = Math.atan2(ball.y - ey, ball.x - ex);
        g.circle(ex + Math.cos(a) * 0.65, ey + Math.sin(a) * 0.65, 0.7, "#1a1420");
      };
      const royal = people[0].b;
      // the archer who shoots, bow drawn down at the knight while aiming
      const sh = people.find((o) => o.archer);
      const aiming = sh && !balls.some((b) => b.stuck) && !st.dying && !st.clearT && st.shotT <= AIM;
      people.slice(1).forEach(({ b, archer }, i) => {
        // the same size as the knight: 16x21
        const x = b.x + BW / 2 - 8, y = b.y - 19;
        const near = ball && Math.abs(ball.x - (x + 8)) < 24 && Math.abs(ball.y - (y + 10)) < 26;
        const blink = (st.t + i * 53) % 190 < 7;
        let pose;
        if (aiming && b === sh.b) pose = "tira";
        else if (st.t < mood.flee) pose = "huye";
        else if (st.t < mood.shout) pose = "grita";
        else if (near) pose = "agacha";
        else if (archer && ball && ball.vy < 0 && Math.abs(ball.x - x) < 90) pose = "apunta";
        else if (!archer && (st.t + i * 97) % 300 < 20) pose = "golpea";
        else pose = blink ? "parpadea" : "asoma" + (((st.t >> 5) + i) % 2 + 1);
        const img = art((archer ? "arquero-" : "soldado-") + pose, 16, 21);
        // scared stiff: a tremble on their own block, they never slide off it
        const run = pose === "huye" ? Math.sin((st.t + i * 7) * 1.3) * 1.2 : 0;
        if (!img) return;
        ctx.drawImage(img, x + run, y, 16, 21);
        const lift = pose === "asoma1" ? 0.8 : pose === "golpea" ? 0.4 : 0;
        if (pose.startsWith("asoma") || pose === "apunta" || pose === "golpea") for (const ex of [6.4, 9.6]) look(x + run + ex, y + 8.8 + lift);
        if (pose === "tira") {
          // eyes on the knight, and a glint on the arrowhead just before it flies
          for (const ex of [6.4, 9.6]) {
            const a = Math.atan2(PADDLE_Y - (y + 8.8), paddle.x - (x + ex));
            g.circle(x + ex + Math.cos(a) * 0.65, y + 9.2 + Math.sin(a) * 0.65, 0.7, "#1a1420");
          }
          if (st.shotT < 12) g.circle(x + 8, y + 20.5, 3, g.rad(x + 8, y + 20.5, 0, 3, ["rgba(255,255,255,0.9)", "rgba(255,255,255,0)"]));
        }
      });
      const who = st.level % 2 ? "reina" : "rey";
      const solidLeft = bricks.filter(solid).length;
      const mood2 = st.t < mood.angry ? "enojado" : solidLeft <= Math.max(4, st.startBricks * 0.15) ? "asustado" : st.clearT > 0 || st.t < mood.cheer || st.t % 600 < 60 ? "saluda" : st.t % 170 < 7 ? "parpadea" : "tranquilo";
      const img = art(`${who}-${mood2}`, 22, 28);
      if (!img) return;
      const rx = royal.x + BW / 2 - 11, ry = royal.y - 27;
      ctx.drawImage(img, rx, ry, 22, 28);
      if (mood2 !== "parpadea") for (const ex of [9.4, 12.6]) look(rx + ex, ry + 10.2);
    }
    // the glass floor: whole, cracking where the ball hit, gone, then mending
    function drawGlass() {
      const tile = art("cristal", 30, 24);
      const d = st.dying;
      if (d && d.t >= CRACK && d.t < MEND) return;
      ctx.save();
      if (d && d.t >= MEND) ctx.globalAlpha = (d.t - MEND) / (DYING - MEND);
      if (tile) for (let x = WALL; x < FW - WALL; x += 30) ctx.drawImage(tile, x, FLOOR_Y, Math.min(30, FW - WALL - x), 24);
      else g.rect(WALL, FLOOR_Y, FW - 2 * WALL, 24, "rgba(150,210,250,0.35)");
      if (d && d.t < CRACK) {
        const crack = art("cristal-grieta" + (d.t < CRACK / 2 ? 1 : 2), 60, 24);
        if (crack) ctx.drawImage(crack, d.x - 30, FLOOR_Y, 60, 24);
      }
      ctx.restore();
    }
    function knightPose() {
      if (st.t < mood.hurt) return "golpeado";
      if (Math.abs(paddle.vx) > 0.6) return "camina" + (((st.t >> 3) % 4) + 1);
      if (st.clearT > 0 || st.t < mood.cheer) return "festeja";
      if (st.t < mood.push) return "empuja";
      if (st.creep && st.creepT < 240) return "cansado";
      return "quieto";
    }

    // the cannon on the shield: firing, loaded or empty (blinking as it runs
    // out), still there while it holds a ball
    function cannonArt() {
      if (paddle.fired > 0) return paddle.fired > 5 ? "canon-dispara1" : "canon-dispara2";
      if (balls.some((b) => b.gun)) return "canon-cargado";
      if (paddle.cannon <= 0 || (paddle.cannon < 120 && (st.t >> 3) % 2)) return null;
      return "canon";
    }
    // while the smash recharges, an ember line fills along the shield's bottom edge
    function drawRecharge(y) {
      if (paddle.recharge <= 0) return;
      const w = paddle.w - 16, x = paddle.x - w / 2, k = 1 - paddle.recharge / RECHARGE;
      g.rrect(x, y + 12.4, w, 2, 1, "rgba(20,12,10,0.65)");
      g.rrect(x, y + 12.4, Math.max(2, w * k), 2, 1, g.lin(x, 0, x + w, 0, ["#ff5a1a", "#ffb03a", "#fff2b0"]));
    }
    // the shield with the arrows it took: splits in the wood, the shafts sticking out
    function drawShield(y) {
      drawPaddle(ctx, paddle.x, y, paddle.w, { bow: paddle.bow > 0, cannon: cannonArt() });
      if (!paddle.hits) return drawRecharge(y);
      drawRecharge(y);
      const cr = art("escudo-grieta" + Math.min(4, paddle.hits), 64, 12);
      if (cr) ctx.drawImage(cr, paddle.x - paddle.w / 2, y, paddle.w, 12);
      const img = art("flecha-clavada", 8, 12);
      if (!img) return;
      for (const a of paddle.stuck) {
        ctx.save();
        ctx.translate(paddle.x + a.k * (paddle.w / 2 - 6), y + 4);
        ctx.rotate(a.rot);
        ctx.drawImage(img, -4, -10, 8, 12);
        ctx.restore();
      }
    }

    function draw() {
      const W = Retro.W;
      const fx = (W - FW) / 2;
      drawSky(W);
      // the field shrinks to fit between the on-screen controls
      const k = g.fieldK(FW + 12);
      ctx.save();
      g.zoom(k);

      ctx.save();
      const sh = st.shake > 0 ? (Math.random() - 0.5) * st.shake : 0;
      ctx.translate(fx + sh, FY + sh * 0.5);
      ctx.drawImage(fieldSprite(), 0, 0, FW, FH + 20);
      const flag = art("bandera" + (((st.t >> 3) % 4) + 1), 16, 20);
      if (flag) {
        ctx.drawImage(flag, 2, -16, 16, 20);
        ctx.save();
        ctx.translate(FW - 2, -16);
        ctx.scale(-1, 1);
        ctx.drawImage(flag, 0, 0, 16, 20);
        ctx.restore();
      }
      for (const y of [120, 250]) {
        drawTorch(WALL + 4, y);
        drawTorch(FW - WALL - 4, y);
      }
      // the creeping wall: a warning line, and the top wall glows before it moves
      if (st.creep) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "rgba(255,90,110,0.3)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(WALL, DANGER);
        ctx.lineTo(FW - WALL, DANGER);
        ctx.stroke();
        ctx.setLineDash([]);
        if (st.creepT < 120 && (st.t >> 3) % 2) g.rect(WALL, 0, FW - 2 * WALL, WALL, "rgba(255,60,80,0.45)");
      }

      // bricks
      for (const b of bricks) {
        // damage: iron by the hits it took; any block shows a crack while it shakes
        const dmg = b.ch === "s" ? (b.hits >= b.max ? 1 : b.hits > 1 ? 2 : 3) : b.hitT > 0 ? 2 : 1;
        const ill = brickArt(b.ch, dmg);
        const img = ill || brickSprite(b.ch, b.ch === "s" && b.hits < b.max ? 1 : 0);
        if (ill && b.ch === "T") {
          ctx.drawImage(ill, b.x, b.y - 3, BW, 18);
          continue;
        }
        if (b.hitT > 0) g.sprite(img, b.x + BW / 2, b.y + BH / 2, { sx: 1 + b.hitT * 0.015, sy: 1 + b.hitT * 0.03 });
        else ctx.drawImage(img, b.x, b.y, BW, BH);
        if (ill) {
          // castle shapes: battlements where nothing stands above, windows inside walls
          const above = bricks.some((o) => o.x === b.x && o.y === b.y - BH);
          const below = bricks.some((o) => o.x === b.x && o.y === b.y + BH);
          const solidMat = "rycpgs".includes(b.ch);
          if (solidMat && !above && below) ctx.drawImage(art("almena", BW, BH), b.x, b.y, BW, BH);
          else if (solidMat && above && below && ((b.x / BW + b.y / BH) | 0) % 5 === 0) ctx.drawImage(art("ventana", BW, BH), b.x, b.y, BW, BH);
        }
        if (b.burn) {
          // charring as it burns, the fire on top
          const q = 1 - b.burn / BURN, ch = art("bloque-quemado", BW, BH), fl = art("bloque-llamas" + (((st.t >> 2) + b.x) % 4 + 1), BW, BW);
          if (ch) {
            ctx.globalAlpha = 0.35 + 0.65 * q;
            ctx.drawImage(ch, b.x, b.y, BW, BH);
            ctx.globalAlpha = 1;
          } else g.rect(b.x, b.y, BW, BH, `rgba(255,90,20,${0.2 + 0.3 * q})`);
          if (fl) ctx.drawImage(fl, b.x, b.y + BH - BW, BW, BW);
        }
        if (b.ch === "x") {
          const shn = ((st.t * 2 + b.x) % 240) - 40;
          if (shn > 0 && shn < BW) g.rect(b.x + shn, b.y + 2, 3, BH - 5, "rgba(255,255,255,0.6)");
        }
        if (b.ch === "T" && !ill) {
          // a lit fuse
          ctx.strokeStyle = "#2a1a10";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(b.x + BW / 2 + 3, b.y + 1.5);
          ctx.quadraticCurveTo(b.x + BW / 2 + 4, b.y - 2, b.x + BW / 2 + 7, b.y - 2.5);
          ctx.stroke();
          g.circle(b.x + BW / 2 + 7, b.y - 2.5, 1.2 + Math.random() * 1.2, (st.t >> 2) % 2 ? "#ffd23f" : "#ff8a3d");
        }
      }
      // kegs about to blow, and the blast rings
      for (const bm of booms) g.circle(bm.x, bm.y, 4 + (7 - bm.t) * 2.5, "rgba(255,210,90,0.7)");
      for (const r of art("explosion1", 48, 48) ? [] : rings) {
        const k = r.t / 18;
        g.circle(r.x, r.y, BW * 0.6 + k * BW * 2.4, g.rad(r.x, r.y, 1, BW * 0.6 + k * BW * 2.4, [`rgba(255,240,180,${0.6 * (1 - k)})`, `rgba(255,120,40,${0.4 * (1 - k)})`, "rgba(255,80,20,0)"]));
      }

      drawDefenders();
      effects = effects.filter((e) => st.t - e.born < e.life);
      for (const e of effects) {
        const t = st.t - e.born, k = t / e.life;
        const name = e.name === "explosion" ? "explosion" + Math.min(6, 1 + Math.floor(k * 6)) : e.name;
        const size = { explosion: 56, polvo: 24 }[e.name] || (e.name.startsWith("cristal") || e.name.startsWith("escudo") ? 12 : 8);
        const img = art(name, size, e.name === "polvo" ? 14 : size, e.pal);
        if (!img) continue;
        ctx.globalAlpha = e.name === "explosion" ? 1 : Math.max(0, 1 - k);
        g.sprite(img, e.x + e.vx * t, e.y + e.vy * t + 0.5 * e.g * t * t, { rot: e.vr * t });
        ctx.globalAlpha = 1;
      }

      // power-ups
      for (const cp of caps) {
        g.circle(cp.x, cp.y, 16, g.rad(cp.x, cp.y, 2, 16, [POWER[cp.kind].col + "66", POWER[cp.kind].col + "00"]));
        g.sprite(tokenSprite(cp.kind), cp.x, cp.y, { rot: Math.sin(st.t * 0.1 + cp.x) * 0.25 });
      }

      // crossbow bolts
      for (const l of arrows) {
        g.rect(l.x - 0.8, l.y - 6, 1.6, 13, "#c89058");
        ctx.fillStyle = "#d8dce8";
        ctx.beginPath();
        ctx.moveTo(l.x, l.y - 11);
        ctx.lineTo(l.x - 2.6, l.y - 5);
        ctx.lineTo(l.x + 2.6, l.y - 5);
        ctx.closePath();
        ctx.fill();
        g.rect(l.x - 2.4, l.y + 4, 1.6, 4, "#ffffff");
        g.rect(l.x + 0.8, l.y + 4, 1.6, 4, "#ffffff");
      }

      // the archer's arrows, and the ones sent back up in flames
      for (const s of shots) {
        const burnt = s.back ? art("flecha-ardiendo" + (((st.t >> 2) % 2) + 1), 14, 28) : null;
        const img = burnt || art("flecha", 7, 21);
        ctx.save();
        ctx.translate(s.x, s.y);
        if (s.back) {
          // head first, the flames trailing behind it
          g.circle(0, 8, 12, g.rad(0, 8, 1, 12, ["rgba(255,200,80,0.55)", "rgba(255,80,20,0)"]));
          ctx.rotate(Math.atan2(s.vy, s.vx) - Math.PI / 2);
          if (img) ctx.drawImage(img, -7, -27.3, 14, 28);
        } else {
          ctx.rotate(Math.atan2(s.vy, s.vx) - Math.PI / 2);
          if (img) ctx.drawImage(img, -3.5, -21, 7, 21);
          else g.rect(-0.8, -16, 1.6, 16, "#c89058");
        }
        ctx.restore();
      }

      // the palisade
      const stakes = st.barrier && art("estacas", 20, 8);
      if (stakes) for (let x = WALL; x < FW - WALL; x += 20) ctx.drawImage(stakes, x, BARRIER_Y - 2, Math.min(20, FW - WALL - x), 8);
      else if (st.barrier) {
        ctx.fillStyle = "#b07a3e";
        ctx.beginPath();
        for (let x = WALL + 2; x < FW - WALL - 6; x += 9) {
          ctx.moveTo(x, BARRIER_Y + 10);
          ctx.lineTo(x, BARRIER_Y + 2);
          ctx.lineTo(x + 3.5, BARRIER_Y - 2.5);
          ctx.lineTo(x + 7, BARRIER_Y + 2);
          ctx.lineTo(x + 7, BARRIER_Y + 10);
          ctx.closePath();
        }
        ctx.fill();
        g.rect(WALL, BARRIER_Y + 4, FW - 2 * WALL, 2.5, "#6a4218");
      }

      // the shield: lifted while a smash is armed
      {
        const lift = paddle.swing > 0 ? 3 : 0;
        const y = PADDLE_Y - 6 - lift;
        if (!st.dying) g.rrect(paddle.x - paddle.w / 2, PADDLE_Y - 3, paddle.w, 12, 5, "rgba(0,0,0,0.35)");
        // a smash sets the shield on fire (the art, or a glow without it)
        const fire = !st.dying && (paddle.swing > 0 || paddle.flash > 0) ? art("escudo-fuego" + (((st.t >> 2) % 4) + 1), 80, 26) : null;
        if (!fire && !st.dying && (paddle.swing > 0 || paddle.flash > 0)) g.rrect(paddle.x - paddle.w / 2 - 4, y - 4, paddle.w + 8, 20, 9, "rgba(255,140,40,0.4)");
        // the knight, small, standing on the glass under the shield and
        // holding it up over his head
        const falling = st.dying && st.dying.t >= CRACK;
        // the archers broke the shield: nothing left to hold up
        const bare = st.dying && st.dying.bare;
        const kn = art("caballero-" + (falling ? "cae" : knightPose()), 30, 28);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, FW, FH + 20);
        ctx.clip();
        if (falling) {
          // down into the void, spinning, with the shield tumbling after him
          const t = st.dying.t - CRACK, dy = t * t * 0.06;
          ctx.globalAlpha = Math.max(0, 1 - t / 70);
          if (kn) g.sprite(kn, paddle.x, FLOOR_Y - 14 + dy, { rot: t * 0.05 });
          ctx.translate(paddle.x + t * 0.6, y + 6 + dy * 0.9);
          ctx.rotate(-t * 0.08);
          if (!bare) drawPaddle(ctx, 0, -6, paddle.w, {});
        } else if (kn) {
          // drawn over the shield so his gauntlets show pushing its bottom
          // edge; a smash lifts him with it
          if (!bare) drawShield(y);
          ctx.drawImage(kn, paddle.x - 15, FLOOR_Y - 28 - lift, 30, 28);
        }
        if (!kn && !falling && !bare) drawShield(y);
        if (fire) {
          // dying out over the last frames of the smash
          ctx.globalAlpha = paddle.swing > 0 ? 1 : Math.min(1, paddle.flash / 6);
          ctx.drawImage(fire, paddle.x - (paddle.w + 16) / 2, y + 12 - 26, paddle.w + 16, 26);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        drawGlass();
      }

      // cannonballs: smoke trail; flames when smashed or with the fire power; frost with ice
      for (const b of balls) {
        if (b.gun) continue; // inside the cannon
        const hot = b.pierce > 0 || st.fire > 0;
        const cold = b.ice > 0 && !hot;
        b.trail.forEach(([tx, ty], i) => {
          const k = (i + 1) / b.trail.length;
          ctx.globalAlpha = k * (hot ? 0.75 : 0.35);
          g.circle(tx, ty, R * (hot ? 1.25 : 0.9) * k, hot ? (i % 2 ? "#ff8a3d" : "#ffd23f") : cold ? "#bff0ff" : "#9a94a8");
        });
        ctx.globalAlpha = 1;
        if (hot) g.circle(b.x, b.y, 12, g.rad(b.x, b.y, 2, 12, ["rgba(255,200,80,0.7)", "rgba(255,80,20,0)"]));
        else if (cold) g.circle(b.x, b.y, 9, "rgba(160,230,255,0.3)");
        const ballArt = hot ? art("bala-fuego" + (((st.t >> 2) % 3) + 1), 16, 20) : art(cold ? "bala-hielo" : "bala", 11, 11);
        if (ballArt) {
          // the flames trail behind the ball
          if (hot) {
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(Math.atan2(-b.vy || -1, -b.vx || 0) + Math.PI / 2);
            ctx.drawImage(ballArt, -8, -13, 16, 20);
            ctx.restore();
          }
          else ctx.drawImage(ballArt, b.x - R, b.y - R, R * 2, R * 2);
          continue;
        }
        g.circle(b.x, b.y, R, g.rad(b.x - 2, b.y - 2, 0.5, 7, cold ? ["#ffffff", "#a8d8f0", "#3a6a8a"] : hot ? ["#fff6c0", "#ff8a3d", "#8a2a0a"] : ["#c8ccd8", "#4a4e5c", "#16181f"]));
        g.circle(b.x - 1.8, b.y - 1.8, 1.4, "rgba(255,255,255,0.6)");
      }
      parts.draw();
      floats.draw();
      ctx.restore();

      const right = [["NIVEL", String(st.level + 1), "#b06cff"], ["BLOQUES", String(bricks.filter(solid).length), "#7fe0ff"]];
      if (st.creep) right.push(["MURALLA", Math.ceil(st.creepT / 60) + " s", st.creepT < 240 ? "#ff7a90" : "#ffb46a"]);
      right.push(["ESCUDO", `${SHIELD_HP - paddle.hits}/${SHIELD_HP}`, paddle.hits >= SHIELD_HP - 1 ? "#ff7a90" : "#ffd8a0"]);
      ctx.restore();

      g.sideHud(fx, FW,
        [["PUNTOS", String(st.score)], HC.hud(api.hiscore), ["VIDAS", String(Math.max(0, st.lives)), "#ff7a90"]],
        right,
        k
      );
      if (st.banner > 0 && !st.intro) g.banner(st.bannerText, st.clearT || st.bannerText[0] === "¡" ? null : st.name, 100 - st.banner);
      if (st.intro) drawIntro();
    }

    // How to play: the shield and the smash, the special blocks, the power-ups
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 382;
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(6,4,16,0.6)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(22,18,36,0.95)" });
      g.text("CASTLES", DW / 2, 32, {
        size: 34, align: "center",
        color: g.lin(0, 14, 0, 48, ["#fff6c0", "#ffd23f", "#e8803a"]),
        stroke: "#1a0f2a", strokeWidth: 8,
      });
      g.text("Asedio al castillo", DW / 2, 58, { size: 13, weight: 600, align: "center", color: "#c8b8e8", shadow: false });
      // the shield and the smash
      // the knight holding it up over his head, as in the game
      drawPaddle(ctx, 62, 70, 64, {});
      const kn = art("caballero-quieto", 30, 28);
      if (kn) ctx.drawImage(kn, 47, 72, 30, 28);
      g.text("◀ ▶ mover el escudo   ·   A / B lanzar la bala", 108, 89, { size: 14, weight: 600, color: "#fff2e0", shadow: false });
      g.text("REMATE: apretá A justo antes de que la bala toque el escudo:", 24, 110, { size: 11, weight: 700, color: "#ffb21f", shadow: false });
      g.text("sale en llamas y atraviesa 3 bloques sin rebotar.", 24, 123, { size: 11, weight: 600, color: "#ffd8a0", shadow: false });
      g.text("El remate se recarga en 3 segundos y prende fuego el hierro: se rompe a los 3 segundos.", 24, 136, { size: 10, weight: 600, color: "#ffb21f", shadow: false });
      // the special blocks
      g.text("BLOQUES ESPECIALES", 24, 150, { size: 12, color: "#c8b8e8", shadow: false });
      const blocks = [["T", "Pólvora", "explota alrededor"], ["I", "Hielo", "frena la bala"], ["s", "Hierro", "varios golpes"], ["x", "Oro", "con remate o flecha"]];
      blocks.forEach(([ch, name, desc], i) => {
        const x = DW / 2 + (i - 1.5) * 120, y = 172;
        ctx.drawImage(brickArt(ch, 1) || brickSprite(ch, 0), x - BW / 2, y - BH / 2, BW, ch === "T" && brickArt(ch, 1) ? 18 : BH);
        g.text(name, x, 195, { size: 13, align: "center", color: "#fff2e0", shadow: false });
        g.text(desc, x, 210, { size: 10, weight: 600, align: "center", color: "#d8d0e8", shadow: false });
      });
      // the power-ups
      g.text("MEJORAS (caen de los bloques con gente encima)", 24, 236, { size: 12, color: "#c8b8e8", shadow: false });
      // the people on the blocks: a soldier, an archer and the king
      const blink = (st.t >> 5) % 2 + 1;
      [["soldado-asoma" + blink, 16, 21], ["arquero-asoma" + blink, 16, 21], ["rey-saluda", 22, 28]].forEach(([n, w, h], i) => {
        const img = art(n, w, h);
        if (img) ctx.drawImage(img, 440 + i * 34 - w / 2, 244 - h, w, h);
      });
      Object.keys(POWER).forEach((kind, i) => {
        const x = DW / 2 + (i - 3) * 78;
        g.sprite(tokenSprite(kind), x, 260);
        g.text(POWER[kind].short, x, 284, { size: 11, weight: 600, align: "center", color: "#fff2e0", shadow: false });
      });
      // the archer who shoots: aiming down, his arrow, and the shield it splits
      const ar = art("arquero-tira", 16, 21), fl = art("flecha", 6, 18);
      if (ar) ctx.drawImage(ar, 22, 292, 16, 21);
      if (fl) ctx.drawImage(fl, 46, 296 + ((st.t >> 1) % 12), 6, 18);
      g.text("ARQUERO: te tira flechas y con 5 te rompe el escudo.", 64, 304, { size: 11, weight: 700, color: "#ffb21f", shadow: false });
      g.text("Esquivalas, o hacé el REMATE justo cuando llegan: vuelven en llamas y rompen un bloque.", 64, 318, { size: 11, weight: 600, color: "#ffd8a0", shadow: false });
      g.text("Desde el nivel 11 la muralla avanza: rompela antes de que llegue a la línea roja.", DW / 2, 336, { size: 10.5, weight: 600, align: "center", color: "#ff9aa8", shadow: false });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 360, { size: 16, align: "center", color: "#7dff9a" });
      ctx.restore();
    }

    // test hook: lets automated tests set up situations
    // The end of the run (the engine's ending screen): the siege camp, the
    // knight on the left and the castle's royals on the right
    // ---------------------------------------------------------- the victory
    // The game won, full screen (phase 1 of the engine's victory): at sunset
    // the last castle comes down tower by tower into a smoking ruin; on the
    // battlements of the keep the knight kneels, the queen walks up with a
    // crown, raises it and puts it on him, and he jumps up, sword high; the
    // king runs off along the wall, trips once and flees; banners with the
    // knight's eagle, the people cheering behind the parapet, heralds with
    // trumpets, rose petals. Everything is a function of t (frames).
    const CROWN = { falls: [8, 20, 32], ruin: 52, queenIn: 40, queenAt: 128, raise: 140, put: 172, crowned: 186, rise: 214, kingRun: 46, trip: 84, up: 112 };
    const smooth = (k) => (k = U.clamp(k, 0, 1), k * k * (3 - 2 * k));
    // the sunset landscape (the third castle's painting) covering the screen
    function sunset(W) {
      const pic = Retro.assets.get("castles/paisaje3");
      if (!pic) return g.rect(0, 0, W, H, g.lin(0, 0, 0, H, ["#2a1a4a", "#c86a5a", "#ffb070"]));
      const sky = g.cached(`svg:castles/atardecer-${Math.round(W)}`, W, H, (c, w) => {
        const k = Math.max(w / 640, H / 360);
        c.drawImage(pic, (w - 640 * k) / 2, (H - 360 * k) * 0.3, 640 * k, 360 * k);
      });
      ctx.drawImage(sky, 0, 0, W, H);
    }
    // the rays of the low sun through the smoke
    function sunRays(t, W, x, y) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.004) * 0.1);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + 0.25 + (i / 8) * (Math.PI - 0.5), l = W * 0.9, w = 0.04 + (i % 3) * 0.015;
        ctx.fillStyle = g.rad(0, 0, 10, l, ["rgba(255,210,140,0.16)", "rgba(255,190,120,0)"]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - w) * l, Math.sin(a - w) * l);
        ctx.lineTo(Math.cos(a + w) * l, Math.sin(a + w) * l);
        ctx.fill();
      }
      ctx.restore();
      g.circle(x, y, 90, g.rad(x, y, 4, 90, ["rgba(255,230,170,0.55)", "rgba(255,170,110,0)"]));
    }
    // the last castle, on the hill at (x, base), k its scale: three towers
    // toppling one after the other, then the wall crumbling into the ruin;
    // returns how hard the ground shakes
    function lastCastle(t, x, base, k) {
      let shake = 0;
      const ruin = smooth((t - CROWN.ruin) / 20);
      const T = [["castillo-torre-izq", -62, 54, 160, -1], ["castillo-torre-centro", 0, 72, 210, 1], ["castillo-torre-der", 58, 50, 140, 1]];
      // the centre one goes first, then the left, then the right
      [1, 0, 2].forEach((ti, n) => {
        const [name, dx, w, h, dir] = T[ti];
        const u = (t - CROWN.falls[n]) / 34;
        const img = art(name, Math.round((w / 2) * k), Math.round((h / 2) * k));
        if (u < 1 && img) {
          const e = Math.max(0, u);
          ctx.save();
          ctx.translate(x + dx * k, base);
          ctx.rotate(dir * e * e * 1.2);
          ctx.globalAlpha = 1 - Math.max(0, e - 0.6) / 0.4;
          ctx.drawImage(img, -img.lw / 2, -img.lh + e * e * 40 * k, img.lw, img.lh);
          ctx.restore();
        }
        // its dust where it hits
        if (u > 0.4 && u < 2) {
          const d = (u - 0.4) / 1.6;
          const pv = art("polvo", Math.round(60 * k), Math.round(36 * k));
          for (let j = 0; j < 4; j++) if (pv) g.sprite(pv, x + dx * k + (j - 1.5) * 24 * k * (0.6 + d), base - 20 * k - d * 40 * k - j * 6, { alpha: 0.9 * (1 - d), sx: 1 + d * 1.6, sy: 1 + d * 1.6 });
          if (u > 0.6 && u < 1.1) shake = Math.max(shake, (1.1 - u) * 6);
        }
      });
      // the wall, then the ruin in its place as the dust clears
      const wall = art("castillo-muro", Math.round(110 * k), Math.round(45 * k));
      if (wall && ruin < 1) {
        ctx.globalAlpha = 1 - ruin;
        ctx.drawImage(wall, x - wall.lw / 2, base - wall.lh, wall.lw, wall.lh);
        ctx.globalAlpha = 1;
      }
      const rn = art("castillo-ruinas", Math.round(110 * k), Math.round(65 * k));
      if (rn && ruin > 0) {
        ctx.globalAlpha = ruin;
        ctx.drawImage(rn, x - rn.lw / 2, base - rn.lh, rn.lw, rn.lh);
        ctx.globalAlpha = 1;
      }
      if (t > CROWN.ruin - 6 && t < CROWN.ruin + 40) {
        const d = (t - CROWN.ruin + 6) / 46;
        const pv = art("polvo", Math.round(90 * k), Math.round(54 * k));
        for (let j = 0; j < 5; j++) if (pv) g.sprite(pv, x + (j - 2) * 30 * k * (0.7 + d), base - 16 * k - d * 30 * k, { alpha: 0.85 * (1 - d), sx: 1 + d, sy: 1 + d });
        if (d < 0.4) shake = Math.max(shake, (0.4 - d) * 10);
      }
      // the ruin smoking: grey puffs rising and drifting with the wind
      if (ruin > 0) for (let i = 0; i < 6; i++) {
        const u = ((t * 0.005 + i / 6) % 1);
        const pv = art("polvo", Math.round(40 * k), Math.round(24 * k));
        if (pv) g.sprite(pv, x + (-40 + (i % 3) * 40) * k + u * 50 * k, base - 50 * k - u * 120 * k, { alpha: 0.5 * ruin * Math.sin(u * Math.PI), sx: 1 + u * 2, sy: 1 + u * 2 });
      }
      return shake;
    }
    // the parapet behind the scene, the people cheering behind it, the
    // banners on it, the heralds on its ends; and the walk in front
    function battlements(t, W, top, gy, cheer, trump) {
      const ppl = art("pueblo" + (cheer && (t >> 3) % 2 ? 2 : 1), 384, 72);
      if (ppl) for (let x = -20; x < W; x += 383) ctx.drawImage(ppl, x, top - 52 + (cheer ? Math.abs(Math.sin(t * 0.2)) * 3 : 6), 384, 72);
      const pp = art("parapeto", 400, 75);
      if (pp) for (let x = -8; x < W; x += 399) ctx.drawImage(pp, x, top, 400, 75);
      const fl = art("losas", 400, 50);
      if (fl) {
        const k = (gy + 14 - (top + 72)) / 50;
        ctx.drawImage(fl, W / 2 - 200 * k * 1.2, top + 72, 400 * k * 1.2, 50 * k);
        for (let x = W / 2 - 200 * k * 1.2; x > -400 * k; x -= 400 * k * 1.2 - 1) ctx.drawImage(fl, x - 400 * k * 1.2, top + 72, 400 * k * 1.2, 50 * k);
        for (let x = W / 2 + 200 * k * 1.2; x < W; x += 400 * k * 1.2 - 1) ctx.drawImage(fl, x, top + 72, 400 * k * 1.2, 50 * k);
      }
      // the banners hanging from the merlons, swaying
      const n = Math.max(3, Math.round(W / 150));
      for (let i = 0; i < n; i++) {
        const b = art("estandarte" + ((((t >> 3) + i) % 3) + 1), 26, 61);
        if (b) ctx.drawImage(b, ((i + 0.5) / n) * W - 13, top + 2, 26, 61);
      }
      // the heralds on the ends of the wall, blowing
      for (const [x, flip] of [[22, false], [W - 22, true]]) {
        const h = art("heraldo" + (trump && (t >> 4) % 2 ? 2 : 1), 36, 53);
        if (h) g.sprite(h, x, top + 4 - 26, { flip });
      }
    }
    // rose petals falling over the crowning
    function petals(t, W, H, a) {
      const pet = art("petalo", 10, 10);
      if (!pet || a <= 0) return;
      for (let i = 0; i < 18; i++) {
        const q = ((t * (0.003 + (i % 4) * 0.0008) + i / 18) % 1);
        const x = ((i * 97.3) % W) + Math.sin(q * 10 + i) * 18, y = -10 + q * (H + 20);
        g.sprite(pet, x, y, { alpha: a * Math.min(1, (1 - q) * 4), rot: q * 9 + i, sx: Math.cos(q * 14 + i) });
      }
    }
    // a figure standing with its feet at (x, y), squashed / stretched from them
    function figure(img, x, y, o) {
      if (!img) return;
      o = o || {};
      ctx.save();
      ctx.translate(x, y);
      if (o.rot) ctx.rotate(o.rot);
      if (o.flip) ctx.scale(-1, 1);
      ctx.scale(o.sx || 1, o.sy || 1);
      ctx.drawImage(img, -img.lw / 2, -img.lh, img.lw, img.lh);
      ctx.restore();
    }
    // the knight cheering with his crown on: jumping, stretched in the air,
    // squashed when he lands
    function crownedCheer(t, x, gy, kk) {
      const c = (t % 44) / 44;
      let lift = 0, sx = 1, sy = 1;
      if (c < 0.7) {
        const k = Math.sin((c / 0.7) * Math.PI);
        lift = k * 5 * kk;
        sx = 1 - 0.05 * (1 - k);
        sy = 1 + 0.06 * (1 - k);
      } else {
        const q = Math.sin(((c - 0.7) / 0.3) * Math.PI);
        sx = 1 + 0.1 * q;
        sy = 1 - 0.1 * q;
      }
      g.shadow(x, gy, 34 * kk * sx, 7 * kk, 0.4 * (1 - lift / (60 * kk)));
      figure(art("caballero-corona" + [1, 2, 1, 3][(t >> 3) % 4], Math.round(60 * kk), Math.round(56 * kk)), x, gy + 0.6 * kk - lift, { sx, sy });
    }
    function victory(t, lay) {
      const W = lay.W, gy = lay.ground;
      const top = gy - 128, kk = U.clamp(W / 640, 0.9, 1.15) * 2.5, qk = (kk / 2.5) * 1.15;
      ctx.save();
      sunset(W);
      sunRays(t, W, W * 0.5, top - 30);
      const shake = lastCastle(t, W * 0.8, top + 26, 1.3);
      if (shake) ctx.translate(Math.sin(t * 2.4) * shake, Math.cos(t * 1.9) * shake * 0.5);
      const crowned = t >= CROWN.crowned;
      const kx = W * 0.56;
      battlements(t, W, top, gy, t > CROWN.ruin, crowned);
      // the queen: in from the left with the crown, raising it, putting it
      // on him, then clapping beside him
      const qx = U.lerp(-60, kx - 24 * qk - 2, smooth((t - CROWN.queenIn) / (CROWN.queenAt - CROWN.queenIn)));
      let qn;
      if (t < CROWN.queenAt) qn = "reina-camina" + (((t >> 3) % 2) + 1);
      else if (t < CROWN.raise) qn = "reina-camina1";
      else if (t < CROWN.put) qn = "reina-levanta";
      else if (t < CROWN.crowned) qn = "reina-pone";
      else qn = "reina-feliz";
      const walking = t < CROWN.queenAt && t >= CROWN.queenIn;
      const qxx = t >= CROWN.rise ? U.lerp(qx, qx - 34 * qk, smooth((t - CROWN.rise) / 20)) : qx;
      g.shadow(qxx, gy, 30 * qk, 6, 0.4);
      figure(art(qn, Math.round(64 * qk), Math.round(130 * qk)), qxx, gy + 2 * qk, { rot: walking ? Math.sin(t * 0.4) * 0.03 : t >= CROWN.put && t < CROWN.crowned ? 0.05 : 0, sy: qn === "reina-feliz" ? 1 + Math.abs(Math.sin(t * 0.15)) * 0.02 : 1 });
      // the knight in the middle of the red carpet: kneeling, crowned, then up
      if (t < CROWN.rise) {
        g.shadow(kx, gy, 20 * kk, 8, 0.4);
        figure(art(crowned ? "caballero-arrodilla-corona" : "caballero-arrodilla", Math.round(60 * kk), Math.round(56 * kk)), kx, gy + 0.6 * kk, { sy: 1 + Math.sin(t * 0.08) * 0.01 });
      } else crownedCheer(t, kx, gy, kk);
      // the king: scared stiff by the knight, then running off to the right,
      // tripping, the crown rolling, up again and away
      if (t < CROWN.up + 70) {
        let kxr = Math.min(W - 40, kx + 130 * qk * 1.1), rot = 0, fr = "rey-corre1", lift = 0, crownAt = null;
        const run = (a, b) => smooth((t - a) / (b - a));
        if (t < CROWN.kingRun) fr = "rey-corre" + ((t >> 4) % 2 ? 1 : 3);
        else if (t < CROWN.trip) {
          kxr += run(CROWN.kingRun, CROWN.trip) * 70;
          fr = "rey-corre" + (((t >> 2) % 3) + 1);
          lift = Math.abs(Math.sin(t * 0.4)) * 4;
        } else if (t < CROWN.up) {
          // tripped: flat on his face, the crown bouncing off ahead
          kxr += 70 + Math.min(1, (t - CROWN.trip) / 8) * 14;
          rot = Math.min(1, (t - CROWN.trip) / 8) * 1.45;
          const c = t - CROWN.trip;
          crownAt = { x: kxr + 50 + Math.min(c, 26) * 1.6, y: gy - 8 - Math.abs(Math.sin(c * 0.22)) * 20 * Math.max(0, 1 - c / 26), r: c * 0.3 };
        } else {
          kxr += 84 + (t - CROWN.up) * 4;
          fr = "rey-corre" + (((t >> 2) % 3) + 1);
          lift = Math.abs(Math.sin(t * 0.5)) * 4;
        }
        g.shadow(kxr, gy, 24 * qk, 5, 0.35);
        figure(art(fr, Math.round(64 * qk * 0.96), Math.round(130 * qk * 0.96)), kxr, gy + 2 * qk - lift, { rot });
        if (crownAt) {
          const c = art("corona-rey", Math.round(18 * qk), Math.round(14 * qk));
          if (c) g.sprite(c, crownAt.x, crownAt.y, { rot: crownAt.r });
        }
      }
      petals(t, W, H, U.clamp((t - CROWN.crowned) / 30, 0, 1));
      // the flash of the crowning
      if (t >= CROWN.crowned && t < CROWN.crowned + 20) {
        const a = 1 - (t - CROWN.crowned) / 20, hy = gy - 98 * qk * 0.95;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        g.circle(kx, hy, 60, g.rad(kx, hy, 0, 60, [`rgba(255,240,180,${0.8 * a})`, "rgba(255,200,90,0)"]));
        ctx.restore();
      }
      ctx.restore();
    }
    // the small scene of phase 2 (ending("win")): the same sunset, the
    // ruin smoking on its hill, the knight crowned and cheering on the left,
    // the queen clapping on the right, banners and people on the wall
    function winSide(t, lay) {
      const W = lay.W, gy = lay.ground, top = gy - 128;
      sunset(W);
      sunRays(t, W, W * 0.5, top - 30);
      lastCastle(400 + t, W * 0.8, top + 26, 1.3);
      battlements(t, W, top, gy, true, true);
      const s = U.clamp(lay.side / 110, 0.6, 1.4);
      crownedCheer(t, lay.lx, gy, 2 * s);
      const qk = 0.8 * s;
      g.shadow(lay.rx, gy, 30 * qk, 6, 0.4);
      figure(art("reina-feliz", Math.round(64 * qk), Math.round(130 * qk)), lay.rx, gy + 2 * qk, { sy: 1 + Math.abs(Math.sin(t * 0.15)) * 0.02 });
      petals(t, W, H, 1);
    }

    function ending(kind, t, lay) {
      // won: the sunset of the crowning, the same knight, queen and ruin
      if (kind === "win") return winSide(t, lay);
      drawSky(lay.W);
      const s = U.clamp(lay.side / 110, 0.6, 1.5), gy = lay.ground, f = (t >> 4) % 2;
      const A = (n, w, h) => art(n, Math.round(w * s), Math.round(h * s));
      // a sprite standing at (x, y), squashed / stretched from its feet and
      // tilted about them
      const pose = (img, x, y, o) => {
        if (!img) return;
        o = o || {};
        const sx = o.sx || 1, sy = o.sy || 1;
        g.shadow(x, gy, img.lw * 0.34 * sx * (o.shadow ?? 1), img.lw * 0.08, 0.4);
        ctx.save();
        ctx.translate(x, y);
        if (o.rot) ctx.rotate(o.rot);
        ctx.scale(sx, sy);
        ctx.drawImage(img, -img.lw / 2, -img.lh, img.lw, img.lh);
        ctx.restore();
      };
      // the knight cheering: sword up, arms pumping, jumping for joy
      // (stretched in the air, squashed when he lands)
      const cheer = (x) => {
        const c = (t % 44) / 44;
        let lift = 0, sx = 1, sy = 1;
        if (c < 0.7) {
          const k = Math.sin((c / 0.7) * Math.PI);
          lift = k * 16 * s;
          sx = 1 - 0.05 * (1 - k);
          sy = 1 + 0.06 * (1 - k);
        } else {
          const q = Math.sin(((c - 0.7) / 0.3) * Math.PI);
          sx = 1 + 0.1 * q;
          sy = 1 - 0.1 * q;
        }
        pose(A("caballero-gloria" + [1, 2, 1, 3][(t >> 3) % 4], 118, 110), x, gy - lift, { sx, sy, shadow: 1 - lift / (40 * s) });
      };
      if (kind === "sad") {
        // the knight flat on his back, breathing, seeing stars; now and then
        // he lifts his head, dazed, and flops back with a thump
        const c = t % 230, up = c >= 150 && c < 205, thump = c >= 205 && c < 215;
        const kn = A(up ? "caballero-derrotado-levanta" : "caballero-derrotado", 118, 110);
        const br = up ? 1 : thump ? 0.94 + (c - 205) * 0.006 : 1 + Math.sin(t * 0.07) * 0.025;
        pose(kn, lay.lx, gy, { sy: br, sx: thump ? 1.03 : 1, rot: up ? Math.sin(t * 0.18) * 0.03 : 0 });
        // the stars going round his head (faster when he's up)
        const star = A("estrellita", 20, 20);
        if (star) {
          const hx = lay.lx - 34 * s, hy = gy - (up ? 62 : 44) * s, sp = up ? 0.12 : 0.06;
          for (let i = 0; i < 3; i++) {
            const ang = t * sp + (i * Math.PI * 2) / 3, z = Math.sin(ang);
            g.sprite(star, hx + Math.cos(ang) * 18 * s, hy + z * 5 * s, { alpha: 0.6 + 0.4 * z, sx: 0.8 + 0.25 * z, sy: 0.8 + 0.25 * z, rot: t * 0.1 });
          }
        }
        // the king laughing his head off: rocking back, his belly bouncing
        const kf = [1, 2, 1, 3][Math.floor(t / 6) % 4];
        pose(A("rey-carcajada" + kf, 70, 90), lay.rx, gy - Math.abs(Math.sin(t * 0.26)) * 3 * s, { rot: -0.05 + Math.sin(t * 0.13) * 0.06, sy: 1 + Math.abs(Math.sin(t * 0.26)) * 0.03 });
      } else if (kind === "record") {
        cheer(lay.lx);
        // the king scared stiff: shaking, his crown slipping, now and then a
        // step back
        const c = t % 180, back = c < 14 ? c / 14 : c < 140 ? 1 : 1 - (c - 140) / 40;
        const x = lay.rx + back * 8 * s + Math.sin(t * 1.9) * 0.9 * s;
        pose(A(Math.floor(t / 24) % 2 ? "rey-asustado2" : "rey-asustado", 70, 90), x, gy, { rot: Math.sin(t * 2.3) * 0.012, sy: 1 - 0.015 * Math.abs(Math.sin(t * 1.1)) });
      }
    }

    return { update, draw, ending, victory, intro: () => !!st.intro, _peek: () => ({ st, paddle, get bricks() { return bricks; }, get balls() { return balls; }, get caps() { return caps; }, get shots() { return shots; }, hitBrick, onTop }) };
  }

  Retro.register({
    id: "castles",
    art: "castles",
    title: "CASTLES",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#9ae8f0", sad: ["EL CASTILLO RESISTIÓ", "El rey sigue a salvo en su torre"], record: ["¡ASEDIO HISTÓRICO!", "El castillo aguantó, pero hiciste historia"], win: "Derribaste todos los castillos: el reino es tuyo" },
    hardcore: Retro.hardcoreDef("castles"),
    desc: "Asediá el castillo a cañonazos",
    color: "#36d1dc",
    // the loading screen: the knight running with the shield over his head
    runner: { frames: ["castles-caballero-corre1", "castles-caballero-corre2", "castles-caballero-corre3", "castles-caballero-corre4"], w: 70, h: 65, fps: 10, dy: 1 },
    music,
    levels: LEVELS.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js),
    // the code-drawn one below while it isn't loaded
    iconArt: "castles-icono",
    icon(c, w, h) {
      const ill = g.asset("castles-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        // from its top: the king stands right at the top of the picture
        c.drawImage(ill, (w - 160 * k) / 2, 0, 160 * k, 64 * k);
        return;
      }
      c.fillStyle = g.lin(0, 0, 0, h, ["#0a0c2a", "#1a1440", "#2c1a3c"], c);
      c.fillRect(0, 0, w, h);
      g.circle(w * 0.86, h * 0.2, 12, "#fff4d0", null, 0, c);
      const rows = ["r", "o", "T", "g"];
      rows.forEach((ch, r) => {
        for (let i = 0; i < 6; i++) {
          const k = r === 2 && i % 3 !== 1 ? "y" : ch;
          c.drawImage(brickArt(k, 1) || brickSprite(k, 0), 4 + i * (BW + 1), 10 + r * BH, BW, BH);
        }
      });
      const bx = w * 0.58, by = h * 0.66;
      g.circle(bx, by, 11, g.rad(bx, by, 2, 11, ["rgba(255,200,80,0.7)", "rgba(255,80,20,0)"], c), null, 0, c);
      g.circle(bx, by, 5.5, g.rad(bx - 2, by - 2, 0.5, 7, ["#fff6c0", "#ff8a3d", "#8a2a0a"], c), null, 0, c);
      drawPaddle(c, w * 0.3 + 32, h * 0.84, 64, {});
    },
  });
})();
