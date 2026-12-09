// SUPERNOVA — space shooter against a swarm of diving cosmic horrors.
(function () {
  "use strict";
  const { U, g, T: tr } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;

  // "Game 8-bit" (0:00.14 to 2:22, without the quiet ends) by inono777, from Pixabay (Pixabay Content License): a
  // recorded track, looped by the engine. It may only ship inside the game.
  const music = { file: "music/supernova.mp3" };

  const TYPES = [
    { body: "#7dff9a", dark: "#14603a", glow: "rgba(125,255,154,0.35)", pts: 150, name: "Primigenio" },
    { body: "#ff6ad8", dark: "#7a1462", glow: "rgba(255,106,216,0.3)", pts: 80, name: "Cefalópodo" },
    { body: "#c49aff", dark: "#4e2496", glow: "rgba(196,154,255,0.35)", pts: 50, name: "Cerebro" },
    { body: "#6af2ff", dark: "#145a8a", glow: "rgba(106,242,255,0.3)", pts: 30, name: "Medusa" },
  ];
  const WAVES = Retro.LEVELS.supernova;
  const TYPE_OF = { Q: 0, R: 1, P: 2, B: 3 };
  const SPACING_X = 36, SPACING_Y = 27;

  // Cosmic horrors, two animation frames each
  // k: k times bigger, still sharp (the endings)
  // dead: the eyes crossed out (the endings' beaten horrors)
  function bugSprite(type, frame, k, dead) {
    const T = TYPES[type];
    k = k || 1;
    return g.cached(`enj-mon${type}-${frame}${dead ? "x" : ""}${k > 1 ? "@" + k : ""}`, 42 * k, 40 * k, (c) => {
      c.scale(k, k);
      const cx = 21, cy = 17;
      c.lineCap = "round";
      // a dead eye: the white, a dark X over it and a dull rim
      const xEye = (x, y, r) => {
        g.circle(x, y, r, "#f4f0e4", null, 0, c);
        c.strokeStyle = "#2a0a18";
        c.lineWidth = Math.max(0.9, r * 0.42);
        const d = r * 0.6;
        c.beginPath();
        c.moveTo(x - d, y - d);
        c.lineTo(x + d, y + d);
        c.moveTo(x + d, y - d);
        c.lineTo(x - d, y + d);
        c.stroke();
      };
      const tentacle = (x0, y0, len, side, w, col) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x0, y0);
        const sw = (frame ? 1 : -1) * side;
        c.bezierCurveTo(x0 + sw * 4, y0 + len * 0.35, x0 - sw * 5, y0 + len * 0.7, x0 + sw * 3, y0 + len);
        c.stroke();
      };
      // eerie halo
      g.circle(cx, cy + 2, 17, g.rad(cx, cy + 2, 4, 18, [T.glow, "rgba(0,0,0,0)"], c), null, 0, c);
      if (type === 0) {
        // the Elder One: a huge single eye in a crown of tentacles
        for (let k = 0; k < 6; k++) {
          const a = Math.PI * (0.15 + k * 0.14);
          tentacle(cx + Math.cos(a) * 9, cy + Math.sin(a) * 7, 13, k % 2 ? 1 : -1, 2.6, T.dark);
        }
        for (let k = 0; k < 4; k++) {
          const a = -Math.PI * (0.2 + k * 0.2);
          c.strokeStyle = T.body;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9);
          c.quadraticCurveTo(cx + Math.cos(a) * 14 + (frame ? 2 : -2), cy + Math.sin(a) * 14, cx + Math.cos(a) * 16, cy + Math.sin(a) * 15 - 2);
          c.stroke();
        }
        g.circle(cx, cy, 11, g.rad(cx - 3, cy - 4, 1, 13, ["#d8ffe0", T.body, T.dark], c), null, 0, c);
        if (dead) xEye(cx, cy + 0.5, 7);
        else {
          g.ellipse(cx, cy + 0.5, 8, 6.5, "#fffbe8", c);
          g.circle(cx, cy + 0.5, 4.6, g.rad(cx, cy, 0.5, 5, ["#ffe14a", "#ff7a1a"], c), null, 0, c);
          g.ellipse(cx, cy + 0.5, 1.2, 4, "#1a0a10", c);
          g.circle(cx - 1.6, cy - 1.4, 1, "#ffffff", null, 0, c);
        }
      } else if (type === 1) {
        // the cephalopod: bulbous head, glowing eyes, tentacles for a mouth
        for (let k = 0; k < 5; k++) tentacle(cx - 8 + k * 4, cy + 6, 14 - Math.abs(k - 2) * 2, k % 2 ? 1 : -1, 2.4, k % 2 ? T.dark : T.body);
        c.beginPath();
        c.ellipse(cx, cy - 1, 12, 11, 0, Math.PI, 0);
        c.quadraticCurveTo(cx + 12, cy + 9, cx, cy + 9);
        c.quadraticCurveTo(cx - 12, cy + 9, cx - 12, cy - 1);
        c.fillStyle = g.rad(cx - 4, cy - 6, 1, 15, ["#ffd8f4", T.body, T.dark], c);
        c.fill();
        c.strokeStyle = "rgba(0,0,0,0.2)";
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(cx - 4, cy - 6, 3, 0, Math.PI * 2);
        c.arc(cx + 5, cy - 8, 2, 0, Math.PI * 2);
        c.stroke();
        for (const sx of [-1, 1]) {
          if (dead) {
            xEye(cx + sx * 5, cy + 2, 3.2);
            continue;
          }
          g.circle(cx + sx * 5, cy + 2, 3.2, "#fff6a0", null, 0, c);
          g.ellipse(cx + sx * 5, cy + 2, 1, 2.6, "#3a0a20", c);
        }
      } else if (type === 2) {
        // the brain: folded lobes and dangling tendrils
        for (let k = 0; k < 3; k++) tentacle(cx - 6 + k * 6, cy + 7, 15, k % 2 ? -1 : 1, 1.6, T.dark);
        const pulse = frame ? 1 : 0;
        g.circle(cx, cy, 13 + pulse, g.rad(cx, cy, 6, 15, ["rgba(255,255,255,0.25)", "rgba(0,0,0,0)"], c), null, 0, c);
        c.beginPath();
        c.ellipse(cx, cy, 12, 9.5, 0, 0, Math.PI * 2);
        c.fillStyle = g.rad(cx - 4, cy - 4, 1, 14, ["#f4e4ff", T.body, T.dark], c);
        c.fill();
        c.strokeStyle = T.dark;
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(cx, cy - 9);
        c.lineTo(cx, cy + 9);
        for (const sx of [-1, 1]) {
          c.moveTo(cx + sx * 2, cy - 6);
          c.quadraticCurveTo(cx + sx * 9, cy - 7, cx + sx * 6, cy - 2);
          c.moveTo(cx + sx * 3, cy);
          c.quadraticCurveTo(cx + sx * 11, cy - 1, cx + sx * 8, cy + 4);
          c.moveTo(cx + sx * 2, cy + 5);
          c.quadraticCurveTo(cx + sx * 6, cy + 8, cx + sx * 9, cy + 6);
        }
        c.stroke();
        if (dead) for (const sx of [-1, 1]) xEye(cx + sx * 4.4, cy + 1.6, 2.6);
        else g.circle(cx, cy + 2, 2.2, "#ff4a8a", null, 0, c);
      } else {
        // the eyed jelly: a translucent bell full of little eyes
        const sy = frame ? 0.85 : 1.05;
        for (let k = 0; k < 4; k++) tentacle(cx - 7 + k * 4.6, cy + 6 * sy, 13, k % 2 ? 1 : -1, 1.3, "rgba(106,242,255,0.7)");
        c.save();
        c.translate(cx, cy);
        c.scale(1 / sy, sy);
        c.beginPath();
        c.arc(0, 2, 12, Math.PI, 0);
        for (let k = 0; k <= 6; k++) c.lineTo(12 - k * 4, 2 + (k % 2 ? 3 : 0));
        c.closePath();
        c.fillStyle = g.rad(-3, -5, 1, 14, ["rgba(230,255,255,0.95)", "rgba(106,242,255,0.75)", "rgba(20,90,138,0.8)"], c);
        c.fill();
        c.restore();
        for (const [ex, ey, r] of [[-5, -2, 2.4], [4, -4, 2], [0, 1, 2.8], [6, 1, 1.6], [-7, 2, 1.5]]) {
          if (dead) {
            xEye(cx + ex, cy + ey, r);
            continue;
          }
          g.circle(cx + ex, cy + ey, r, "#ffffff", null, 0, c);
          g.circle(cx + ex + 0.4, cy + ey + 0.4, r * 0.5, "#0a1a3a", null, 0, c);
        }
      }
    });
  }

  // The ship, rebuilt around whatever it carries so the weapons are part of
  // the hull: gun pods on the wings (double shot), a long nose with a red
  // emitter crystal (laser), a dorsal dome and missile racks (homing).
  // A silver hull with a framed canopy, canards, air intakes and an engine
  // bell; swept blue wings with orange racing stripes and tail fins.
  // mods.broken: the wreck of the endings, scorched, a piece of a wing gone; k: k times
  // bigger, still sharp; roll: how far it banks, -ROLLS..ROLLS (negative: to
  // the left), see shipRoll
  function shipSprite(mods, k, roll) {
    mods = mods || {};
    k = k || 1;
    roll = mods.broken ? 0 : roll || 0;
    const key = `enj-ship-${mods.double ? 1 : 0}${mods.laser ? 1 : 0}${mods.homing ? 1 : 0}${mods.rapid ? 1 : 0}${mods.broken ? "x" : ""}${k > 1 ? "@" + k : ""}${roll ? "r" + roll : ""}`;
    return g.cached(key, 48 * k, 48 * k, (c) => {
      c.scale(k, k);
      if (!roll) return shipFlat(c, mods);
      // Banked: the ship turns about its long axis, so it is drawn in three
      // depths. The wings (the lowest) narrow, the one dipping away shrinks
      // and goes into shadow and the one rising grows and catches the light;
      // the hull's flank shows on the high side as a solid wall, its top
      // slides towards the turn and the canopy, higher still, slides further.
      const r = shipRoll(roll);
      for (const side of [-1, 1]) {
        const rises = side * roll < 0, f = 1 + (rises ? 1 : -1) * 0.16 * Math.abs(r.s);
        c.save();
        c.beginPath();
        c.rect(side < 0 ? 0 : 24, 0, 24, 48);
        c.clip();
        c.translate(24, 28);
        c.scale(r.co * f, 1 + (f - 1) * 0.5);
        c.translate(-24, -28);
        shipFlat(c, mods, "wings");
        c.restore();
        c.save();
        c.beginPath();
        c.rect(side < 0 ? 0 : 24, 0, 24, 48);
        c.clip();
        c.globalCompositeOperation = "source-atop";
        const a = Math.abs(r.s);
        c.fillStyle = rises
          ? g.lin(24, 0, 24 + side * 24, 0, ["rgba(255,255,255,0)", `rgba(220,235,255,${0.32 * a})`], c)
          : g.lin(24, 0, 24 + side * 24, 0, [`rgba(8,10,40,${0.25 * a})`, `rgba(8,10,40,${0.75 * a})`], c);
        c.fillRect(side < 0 ? 0 : 24, 0, 24, 48);
        c.restore();
      }
      // the hull's flank: its outline stacked from the belly to the deck
      const top = mods.laser ? 2 : 5, n = Math.ceil(Math.abs(r.hull) * 3) + 1;
      const flank = g.lin(0, top, 0, 38, ["#7a88d8", "#3a4498", "#1c2262"], c);
      for (const pass of ["edge", "fill"])
        for (let i = 0; i <= n; i++) {
          c.save();
          c.translate((r.hull * i) / n, 0);
          hullPath(c, top);
          c.rect(20, 33.5, 8, 5);
          if (pass === "edge") (c.strokeStyle = "rgba(12,16,52,0.85)"), (c.lineWidth = 1.6), c.stroke();
          else (c.fillStyle = flank), c.fill();
          c.restore();
        }
      c.save();
      c.translate(r.hull, 0);
      shipFlat(c, mods, "hull");
      // a rim of light along the edge of the deck over the flank
      const ex = roll > 0 ? 18.6 : 29.4;
      c.strokeStyle = `rgba(200,230,255,${0.7 * Math.abs(r.s)})`;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(ex, top + 12);
      c.lineTo(ex, 31);
      c.stroke();
      c.restore();
      c.save();
      c.translate(r.top, 0);
      shipFlat(c, mods, "top");
      c.restore();
    });
  }
  // Banking: ROLLS steps to each side, up to 40 degrees. co: how much the
  // wings narrow; hull, top: how far the deck and the canopy slide sideways
  const ROLLS = 4;
  function shipRoll(roll) {
    const a = (roll / ROLLS) * 0.7, s = Math.sin(a);
    return { s, co: Math.cos(a), hull: s * 4, top: s * 6.5 };
  }
  // the hull's outline (top: where the nose ends)
  function hullPath(c, top) {
    c.beginPath();
    c.moveTo(24, top);
    c.quadraticCurveTo(29.5, top + 6, 29.5, top + 12);
    c.lineTo(29.5, 31);
    c.quadraticCurveTo(29.5, 35.5, 24, 35.5);
    c.quadraticCurveTo(18.5, 35.5, 18.5, 31);
    c.lineTo(18.5, top + 12);
    c.quadraticCurveTo(18.5, top + 6, 24, top);
    c.closePath();
  }
  // The ship seen from straight above; only: just one depth of it ("wings",
  // "hull" or "top": the canopy and the turret dome), for the banked frames
  function shipFlat(c, mods, only) {
    const L = (n) => !only || only === n;
    {
      c.lineCap = "round";
      c.lineJoin = "round";
      const line = (col, w, pts) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      };
      const EDGE = "rgba(12,16,52,0.85)";
      const wingGrad = g.lin(0, 14, 0, 38, ["#c8d4ff", "#5a6cf0", "#27309a"], c);
      const hullGrad = g.lin(18, 0, 30, 0, ["#ffffff", "#e4eaff", "#8e9cdc"], c);
      // wings (wider when they carry the gun pods), outlined in dark navy
      const tip = mods.double ? 5 : 7;
      if (L("wings")) {
      c.beginPath();
      c.moveTo(24, 12);
      c.quadraticCurveTo(34, 21, 48 - tip, 32);
      c.lineTo(48 - tip, 36.5);
      c.quadraticCurveTo(41, 38.5, 33, 36.5);
      c.lineTo(24, 33);
      c.lineTo(15, 36.5);
      c.quadraticCurveTo(7, 38.5, tip, 36.5);
      c.lineTo(tip, 32);
      c.quadraticCurveTo(14, 21, 24, 12);
      c.closePath();
      c.strokeStyle = EDGE;
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = wingGrad;
      c.fill();
      for (const sx of [-1, 1]) {
        // a lit leading edge, an orange racing stripe and panel seams
        line("rgba(255,255,255,0.55)", 1.1, [[24 + sx * 3, 15.5], [24 + sx * 10, 22.5], [24 + sx * (23 - tip), 32.2]]);
        line("#ff8a3d", 1.5, [[24 + sx * 6.5, 24], [24 + sx * (21 - tip), 33.5]]);
        line("rgba(255,210,150,0.8)", 0.6, [[24 + sx * 6.5, 23.2], [24 + sx * (21 - tip), 32.7]]);
        line("rgba(10,14,60,0.35)", 0.8, [[24 + sx * 7, 30], [24 + sx * 12, 35.5]]);
        line("rgba(10,14,60,0.35)", 0.8, [[24 + sx * 11.5, 27.5], [24 + sx * 15.5, 30.5]]);
        if (!mods.double) {
          // tail fins at the wing tips
          const fx = 24 + sx * (24 - tip - 1.5);
          c.beginPath();
          c.moveTo(fx - 1.6, 37);
          c.lineTo(fx - 1.6, 29.5);
          c.quadraticCurveTo(fx, 24.5, fx + 1.6, 29.5);
          c.lineTo(fx + 1.6, 37);
          c.closePath();
          c.strokeStyle = EDGE;
          c.lineWidth = 1.4;
          c.stroke();
          c.fillStyle = g.lin(fx - 1.6, 0, fx + 1.6, 0, ["#ffffff", "#aab6f0", "#6a78d0"], c);
          c.fill();
        }
      }
      }
      if (mods.double && L("wings"))
        for (const sx of [-1, 1]) {
          // gun nacelles growing out of the wing tips, in the wing's own colours
          const x = 24 + sx * 15;
          const by = mods.rapid ? 8 : 12; // rapid fire: longer barrels
          g.rrect(x - 1.3, by, 2.6, 18 - by, 1, g.lin(x - 1.3, 0, x + 1.3, 0, ["#ffffff", "#8a92b8"], c), EDGE, 0.8, c);
          if (mods.rapid) (c.fillStyle = "#7dff9a"), c.fillRect(x - 1.6, 12, 3.2, 1.6);
          c.beginPath();
          c.moveTo(x - 3, 37);
          c.lineTo(x - 3, 20);
          c.quadraticCurveTo(x, 14, x + 3, 20);
          c.lineTo(x + 3, 37);
          c.closePath();
          c.strokeStyle = EDGE;
          c.lineWidth = 1.4;
          c.stroke();
          c.fillStyle = g.lin(x - 3, 0, x + 3, 0, ["#c8d2ff", "#6a7ce8", "#3a46b8"], c);
          c.fill();
          (c.fillStyle = "rgba(255,255,255,0.55)"), c.fillRect(x - 1.8, 21, 1.2, 12);
          (c.fillStyle = "#ff8a3d"), c.fillRect(x - 3, 27, 6, 1.2);
          (c.fillStyle = "#ff5a78"), c.fillRect(x - 3, 33, 6, 1.6);
        }
      if (L("hull")) {
      // canards and air intakes on the sides of the hull
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.moveTo(24 + sx * 5, 13.5);
        c.lineTo(24 + sx * 9.5, 18.5);
        c.lineTo(24 + sx * 5, 18.5);
        c.closePath();
        c.strokeStyle = EDGE;
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = "#b8c4f8";
        c.fill();
        g.rrect(24 + sx * 6.6 - 1.4, 22, 2.8, 7, 1.2, "#1a1e3e", EDGE, 0.6, c);
        g.rrect(24 + sx * 6.6 - 0.6, 22.8, 1.2, 2, 0.6, "rgba(120,200,255,0.6)", null, 0, c);
      }
      // engine bell under the tail
      g.rrect(20, 33.5, 8, 5, 2, g.lin(20, 0, 28, 0, ["#8a90b0", "#3a3e5a", "#1a1c2e"], c), EDGE, 0.8, c);
      g.ellipse(24, 37.6, 2.6, 1.2, "#ffd29a", c);
      // hull, longer and pointed when it carries the laser
      const hull = (top) => {
        hullPath(c, top);
        c.strokeStyle = EDGE;
        c.lineWidth = 1.6;
        c.stroke();
        c.fillStyle = hullGrad;
        c.fill();
      };
      hull(mods.laser ? 2 : 5);
      // seams, a spine and a stripe across the hull
      line("rgba(90,100,170,0.45)", 0.7, [[19.5, 26], [28.5, 26]]);
      line("rgba(90,100,170,0.45)", 0.7, [[19.5, 31], [28.5, 31]]);
      line("rgba(255,255,255,0.8)", 0.8, [[21, 12], [21, 30]]);
      if (!mods.laser) {
        g.rrect(19.2, 10.4, 9.6, 1.6, 0.8, "#ff8a3d", null, 0, c);
        g.circle(24, 6.8, 1.1, "#ff5a78", null, 0, c);
      }
      if (mods.laser) {
        // energy conduits down the hull feeding the emitter
        c.strokeStyle = "rgba(200,20,70,0.55)";
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(20.5, 12);
        c.lineTo(20.5, 31);
        c.moveTo(27.5, 12);
        c.lineTo(27.5, 31);
        c.stroke();
        // the emitter crystal set into the nose
        c.beginPath();
        c.moveTo(24, 4.5);
        c.lineTo(26.6, 8.5);
        c.lineTo(24, 12);
        c.lineTo(21.4, 8.5);
        c.closePath();
        c.fillStyle = g.lin(0, 4, 0, 12, ["#ffd0e0", "#ff2a6a", "#8a0030"], c);
        c.fill();
        c.strokeStyle = "#7a80a0";
        c.lineWidth = 0.8;
        c.stroke();
      }
      }
      if (L("top")) {
      // framed cockpit canopy with a glare
      const cy = 18.5;
      c.beginPath();
      c.ellipse(24, cy, 3.8, 5.6, 0, 0, Math.PI * 2);
      c.fillStyle = "#2a3070";
      c.fill();
      c.beginPath();
      c.ellipse(24, cy, 3, 4.8, 0, 0, Math.PI * 2);
      c.fillStyle = g.lin(0, cy - 5, 0, cy + 5, ["#d8ffff", "#30c0ff", "#0c3a96"], c);
      c.fill();
      line("rgba(42,48,112,0.9)", 0.7, [[21.2, cy + 1.2], [26.8, cy + 1.2]]);
      g.ellipse(23, cy - 1.8, 1, 2, "rgba(255,255,255,0.85)", c);
      }
      if (mods.homing && L("wings")) {
        // a pair of missiles slung on top of each wing root
        for (const sx of [-1, 1])
          for (const k of [0, 1]) {
            const x = 24 + sx * (8.5 + k * 3.5), y = 22 + k * 3;
            g.rrect(x - 1.4, y, 2.8, 9, 1.4, g.lin(x - 1.4, 0, x + 1.4, 0, ["#ffffff", "#b8c0e0"], c), EDGE, 0.6, c);
            c.fillStyle = "#ff5a3d";
            c.beginPath();
            c.moveTo(x - 1.4, y + 1.5);
            c.lineTo(x, y - 1.8);
            c.lineTo(x + 1.4, y + 1.5);
            c.fill();
          }
      }
      if (mods.homing && L("top")) {
        // dorsal turret dome (its barrel is drawn live, aiming at the target)
        g.circle(24, 29, 4.2, g.rad(22.8, 27.6, 0.5, 4.6, ["#ffffff", "#dfe6ff", "#8a9ae8"], c), EDGE, 0.8, c);
        g.circle(23, 28, 1.2, "rgba(255,255,255,0.9)", null, 0, c);
      }
      // rapid fire without the wing guns: a cannon on the nose
      if (mods.rapid && !mods.double && L("hull")) {
        const barrel = (x, y0, w) => {
          g.rrect(x - w / 2, y0, w, 9, w / 2, g.lin(x - w / 2, 0, x + w / 2, 0, ["#ffffff", "#9aa2c8", "#5a6290"], c), EDGE, 0.6, c);
          (c.fillStyle = "#2a2d45"), c.fillRect(x - w / 2 + 0.6, y0, w - 1.2, 1.4);
          (c.fillStyle = "#7dff9a"), c.fillRect(x - w / 2, y0 + 5, w, 1.4);
        };
        if (mods.laser) {
          // the laser crystal keeps the tip: two slim barrels flank it
          barrel(20.6, 4, 2.4);
          barrel(27.4, 4, 2.4);
        } else {
          g.rrect(20.5, 7, 7, 4, 2, "#c8d2ff", null, 0, c);
          barrel(24, 0, 3.6);
        }
      }
      // wing-tip lights on the fins
      if (!mods.double && L("wings"))
        for (const x of [tip + 1.5, 46.5 - tip]) {
          g.circle(x, 34, 2.4, "rgba(255,90,120,0.4)", null, 0, c);
          g.circle(x, 34, 1.5, "#ff5a78", null, 0, c);
          g.circle(x - 0.4, 33.6, 0.5, "#ffd0d8", null, 0, c);
        }
      if (mods.broken && !only) {
        // scorch marks on the hull and the wings
        c.globalCompositeOperation = "source-atop";
        for (const [x, y, r] of [[21, 22, 9], [33, 31, 8], [12, 36, 5]]) {
          c.fillStyle = g.rad(x, y, 0, r, ["rgba(20,12,10,0.85)", "rgba(40,24,16,0.5)", "rgba(40,24,16,0)"], c);
          c.fillRect(x - r, y - r, r * 2, r * 2);
        }
        // the canopy burnt out, its glass blackened
        c.fillStyle = g.rad(24, 17, 0, 6, ["rgba(10,6,6,0.9)", "rgba(20,12,10,0.7)", "rgba(20,12,10,0)"], c);
        c.fillRect(18, 11, 12, 12);
        // chunks torn off: the edge burnt black, fading into the paint, with
        // the dull red of the still-hot metal right at the tear; then the
        // piece is gone
        const tear = (poly, x, y, r) => {
          c.globalCompositeOperation = "source-atop";
          for (const [rr, cols] of [
            [r, ["rgba(16,8,6,0.95)", "rgba(16,8,6,0.95)", "rgba(30,16,10,0.6)", "rgba(30,16,10,0)"]],
            [r * 0.5, ["rgba(255,120,40,0.55)", "rgba(200,60,20,0.25)", "rgba(200,60,20,0)"]],
          ]) {
            c.fillStyle = g.rad(x, y, 0, rr, cols, c);
            c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
          }
          c.globalCompositeOperation = "destination-out";
          c.fillStyle = "#000";
          c.beginPath();
          poly.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
          c.closePath();
          c.fill();
        };
        // the right wing tip, a bite out of the left wing's trailing edge,
        // the nose snapped off and a hole blown through the hull
        tear([[33.6, 26], [36.8, 28.4], [35.4, 30.8], [38.6, 32], [36.8, 34.8], [39.8, 36.2], [38.6, 40], [49, 40], [49, 22]], 39, 33, 9);
        tear([[-1, 26], [3, 27.4], [5.4, 30.4], [8.6, 30], [9.4, 33.4], [12.8, 34], [12.4, 37.2], [15.8, 38.4], [15.4, 41], [-1, 41]], 8, 34, 8);
        tear([[17, -1], [31, -1], [30.4, 8.6], [27.8, 7], [26, 10.2], [23.6, 7.8], [21.2, 10], [19.2, 6.8], [17.6, 8.4]], 24.4, 8.6, 6.6);
        tear([[20.4, 25.4], [22.2, 24.2], [23.2, 25.8], [25, 25.6], [24.4, 27.6], [25.4, 29.2], [23, 29.4], [21.6, 30.6], [20.8, 28.6], [19.2, 27.6]], 22.4, 27.4, 5.4);
        c.globalCompositeOperation = "source-over";
      }
    }
  }

  // Power-ups: shield, double shot, homing missile, laser (one charge, fired with B)
  const POWERS = {
    shield: { col: "#6ad8ff", label: "¡ESCUDO!" },
    rapid: { col: "#7dff9a", label: "¡RÁFAGA!" },
    double: { col: "#ffd23f", label: "¡DOBLE DISPARO!" },
    homing: { col: "#ff8a3d", label: "¡MISIL TELEDIRIGIDO!" },
    laser: { col: "#ff4a8a", label: "¡LÁSER! (botón B)" },
  };
  function powerIcon(c, kind, cx, cy, k) {
    c.save();
    c.translate(cx, cy);
    c.scale(k, k);
    c.lineCap = "round";
    if (kind === "shield") {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 5.5, 0, Math.PI * 2);
      c.stroke();
      g.circle(-2, -2, 1.5, "#ffffff", null, 0, c);
    } else if (kind === "rapid") {
      // three shots in a row
      for (const y of [-5, 0, 5]) g.rrect(-1.5, y - 2, 3, 4, 1.5, "#ffffff", null, 0, c);
    } else if (kind === "double") {
      g.rrect(-4.5, -5, 3, 10, 1.5, "#ffffff", null, 0, c);
      g.rrect(1.5, -5, 3, 10, 1.5, "#ffffff", null, 0, c);
    } else if (kind === "homing") {
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.moveTo(0, -6);
      c.lineTo(3, -1);
      c.lineTo(3, 4);
      c.lineTo(5, 6);
      c.lineTo(-5, 6);
      c.lineTo(-3, 4);
      c.lineTo(-3, -1);
      c.closePath();
      c.fill();
    } else {
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.moveTo(2, -7);
      c.lineTo(-4, 1);
      c.lineTo(0, 1);
      c.lineTo(-2, 7);
      c.lineTo(4, -1);
      c.lineTo(0, -1);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  function capsuleSprite(kind) {
    return g.cached("enj-cap-" + kind, 24, 24, (c) => {
      const col = POWERS[kind].col;
      g.circle(12, 12, 11.5, g.rad(12, 12, 4, 12, [col, "rgba(0,0,0,0)"], c), null, 0, c);
      g.circle(12, 12, 8.5, g.rad(9, 8, 1, 10, ["#ffffff", col, "rgba(20,10,40,0.9)"], c), "rgba(255,255,255,0.8)", 1.2, c);
      powerIcon(c, kind, 12, 12, 0.85);
    });
  }

  function create(api) {
    const parts = new Retro.Particles();
    const floats = new Retro.Floaters();
    const st = {
      score: 0, lives: 3, wave: (api.level || 1) - 1, t: 0,
      nextLife: 15000,
      player: { x: 0, alive: true, dead: 0, inv: 0, cool: 0 },
      bullets: [], ebullets: [], bugs: [],
      diveTimer: 120, banner: 0, bannerText: "", clearT: 0,
      sway: 0,
      pow: { shield: false, rapid: false, double: false, homing: false, laser: 0 },
      caps: [], missiles: [], beam: 0, homingT: 60, shieldFx: 0, flash: 0, turretA: -Math.PI / 2, aim: null,
    };
    // Hardcore: one run from wave 1 with only the lives you keep and earn;
    // every lap of 20 is harder and multiplies the points. It's saved at the
    // start of each wave (you can leave and carry on) and wiped when you die.
    const HC = !!(api.opts && api.opts.hardcore);
    const HC_SAVE = "supernova.hcsave";
    if (HC) {
      const sv = Retro.store.get(HC_SAVE, null);
      st.wave = sv ? sv.wave - 1 : 0;
      if (sv) Object.assign(st, { score: sv.score, lives: sv.lives, nextLife: sv.nextLife, pow: sv.pow, rapidT: sv.rapidT || 0 });
    }
    // starting on a wave you've cleared the one before: the power-ups that
    // last that you had then (rapid fire runs out, so it isn't kept)
    const PERM = ["shield", "double", "homing", "laser"];
    if (!HC) {
      const sv = Retro.upgrades.get("supernova", st.wave + 1);
      if (sv) for (const k of PERM) if (k in sv) st.pow[k] = sv[k];
    }
    const lapOf = () => Math.floor((Math.max(1, st.wave) - 1) / WAVES.length);
    // hardcore: the points count double from the start, one more every lap;
    // the first lap plays like the normal game, the later ones get harder
    const mult = () => (HC ? lapOf() + 2 : 1);
    // the wave within its lap (1 to 20) and whether it's past the first lap
    const WV = () => ((Math.max(1, st.wave) - 1) % WAVES.length) + 1;
    const hard = () => lapOf() > 0;
    let fw = 640;
    const stars = [];
    for (let i = 0; i < 110; i++) {
      const z = Math.random();
      stars.push({ x: Math.random() * 2000, y: Math.random() * H, z, c: U.pick(["#ffffff", "#bcd0ff", "#ffe0b0", "#d8c0ff"]) });
    }

    function layout() {
      // keep the play area between the on-screen controls when there's room
      fw = U.clamp(Retro.W - 340, Math.min(Retro.W, 400), 680);
    }
    layout();
    st.player.x = fw / 2;
    const PY = H - 40;

    const slotX = (b) => fw / 2 + (b.col - 4.5) * SPACING_X + st.sway;
    const slotY = (b) => 70 + b.row * SPACING_Y + Math.sin(st.t * 0.03) * b.row * 1.2;

    function newWave() {
      st.wave++;
      api.reached(st.wave);
      if (HC) Retro.store.set(HC_SAVE, { wave: st.wave, score: st.score, lives: st.lives, nextLife: st.nextLife, pow: { ...st.pow }, rapidT: st.rapidT || 0 });
      const def = WAVES[(st.wave - 1) % WAVES.length];
      st.entry = def.entry;
      st.bugs = [];
      st.boss = null;
      if (def.boss) {
        st.boss = makeBoss(def.boss);
        st.banner = 130;
        st.bannerText = "¡JEFE!";
        st.bannerSub = def.name;
        return;
      }
      def.rows.forEach((line, row) => {
        [...line].forEach((ch, col) => {
          if (ch === ".") return;
          const delay = st.entry === "espiral" ? -(row * 10 + col) * 2.2 : -row * 10 - Math.abs(col - 4.5) * 3;
          st.bugs.push({ type: TYPE_OF[ch], row, col, x: 0, y: 0, state: "enter", t: delay, rot: 0, shots: 0 });
        });
      });
      st.diveTimer = 150;
      st.banner = 110;
      st.bannerText = (HC ? "HARDCORE · " : "") + tr("OLEADA {n}", { n: st.wave });
      st.bannerSub = tr(def.name) + (mult() > 1 ? " · " + tr("puntos x{n}", { n: mult() }) : "");
    }

    function startDive(b, dir) {
      b.state = "dive";
      b.t = 0;
      b.dir = dir || (b.x < fw / 2 ? -1 : 1);
      b.ox = b.x;
      b.oy = b.y;
      b.vx = 0;
      b.vy = 0;
      b.shots = 0;
      b.maxShots = Math.min(1 + Math.floor(WV() / 6) + lapOf(), 3);
    }

    // with only a few bugs left they mustn't take turns non-stop: each one
    // rests in its place a while after coming back, and fewer go at once,
    // so there's time to get under them and shoot
    const fewLeft = () => st.bugs.length <= 8;
    function pickDiver() {
      const all = st.bugs.filter((b) => b.state === "form");
      const inForm = all.filter((b) => !(b.rest > st.t));
      if (!inForm.length) return;
      const divers = st.bugs.length - all.length;
      const most = st.bugs.length <= 4 ? 1 : fewLeft() ? 2 : Math.min(2 + Math.floor(WV() / 3) + lapOf() * 2, 6);
      if (divers >= most) return;
      // Prefer bugs on the edges of their rows
      const b = U.pick(inForm.filter((b) => U.chance(0.5) || b.col <= 1 || b.col >= 8)) || U.pick(inForm);
      startDive(b);
      api.sfx("dive");
      if (b.type === 0) {
        // Queen dives with up to two escorts
        const esc = inForm.filter((e) => e.type === 1 && Math.abs(e.col - b.col) <= 2 && e !== b).slice(0, 2);
        for (const e of esc) startDive(e, b.dir);
      }
    }

    function killBug(b, i) {
      const T = TYPES[b.type];
      const diving = b.state !== "form";
      const pts = T.pts * (diving ? 2 : 1);
      addScore(pts);
      if (diving) floats.add(b.x, b.y - 10, String(pts), T.body);
      parts.burst(b.x, b.y, 18, [T.body, T.dark, "#ffffff"], { speed: 3.5, life: 34 });
      st.bugs.splice(i, 1);
      api.sfx("pop");
      // some horrors leave a power-up behind (the Elder Ones more often)
      if (st.caps.length < 2 && U.chance(b.type === 0 ? 0.25 : 0.07)) dropPower(b.x, b.y);
    }

    // a capsule, preferring a power-up the player doesn't have
    function dropPower(x, y) {
      const owned = (k) => (k === "laser" ? st.pow.laser > 0 : st.pow[k]);
      const kinds = Object.keys(POWERS);
      const fresh = kinds.filter((k) => !owned(k));
      st.caps.push({ x, y, kind: U.pick(fresh.length ? fresh : kinds), t: 0 });
    }

    const RAPID_TIME = 10 * 60; // the rapid fire lasts 10 seconds
    function takePower(kind) {
      const had = kind === "laser" ? st.pow.laser > 0 : st.pow[kind];
      if (kind === "laser") st.pow.laser = 1;
      else st.pow[kind] = true;
      if (kind === "homing" && !had) st.homingT = 30;
      if (kind === "rapid") st.rapidT = RAPID_TIME; // (picking it again refills the 10 s)
      if (had) addScore(500);
      floats.add(st.player.x, PY - 34, had ? "+500" : POWERS[kind].label, POWERS[kind].col);
      api.sfx("power");
    }

    // a hit: the shield soaks it up and blasts away nearby bullets
    function hitPlayer() {
      const p = st.player;
      if (st.pow.shield) {
        st.pow.shield = false;
        p.inv = 60;
        st.shieldFx = 24;
        st.ebullets = st.ebullets.filter((e) => Math.hypot(e.x - p.x, e.y - PY) > 90);
        parts.burst(p.x, PY, 26, ["#6ad8ff", "#ffffff", "#b8f0ff"], { speed: 4.5, life: 30 });
        api.sfx("shield");
        return;
      }
      killPlayer();
    }

    function addScore(n) {
      st.score += n * mult();
      if (st.score >= st.nextLife) {
        st.nextLife += 15000;
        st.lives++;
        api.sfx("life");
        floats.add(st.player.x, PY - 30, "+1 VIDA", "#7dff9a");
      }
    }

    function killPlayer() {
      const p = st.player;
      p.alive = false;
      p.dead = 110;
      st.lives--;
      parts.burst(p.x, PY, 40, ["#ffffff", "#9fb4ff", "#ff5a78", "#ffd23f"], { speed: 4.5, life: 50 });
      api.sfx("boom");
      st.ebullets = [];
      // losing a life costs the weapons (the shield, if any, is already gone)
      st.pow = { shield: false, rapid: false, double: false, homing: false, laser: 0 };
      st.beam = 0;
      st.missiles = [];
    }

    // ---------------------------------------------------------------- bosses
    // Every 5th wave a mutant horror. Its weak points shield it; break them all
    // and its core opens for 5 seconds: only hits on the open core cost it life.
    const BOSSES = {
      medusa: {
        name: "Medusa Madre", hp: 40, body: [52, 36, -6],
        weak: [[-34, 54, 9, 6], [0, 64, 9, 6], [34, 54, 9, 6]], core: [0, -6, 14],
        seq: ["spores", "brood", "whip"],
      },
      cerebro: {
        name: "Mente Colmena", hp: 55, body: [56, 40, 0],
        weak: [[-48, -2, 13, 10], [48, -2, 13, 10]], core: [0, 8, 13],
        seq: ["ring", "burst", "teleport", "ring", "burst"],
      },
      kraken: {
        name: "Kraken Estelar", hp: 70, body: [46, 40, -12],
        weak: [[-46, 66, 9, 7], [-16, 76, 9, 7], [16, 76, 9, 7], [46, 66, 9, 7]], core: [0, 16, 12], core2: [0, -34, 11],
        seq: ["meteor", "spiral", "holes", "meteor", "spiral"],
      },
      primigenio: {
        name: "Primigenio Mayor", hp: 90, body: [48, 48, 0],
        weak: [[-60, -16, 11, 10], [60, -16, 11, 10], [0, -66, 11, 10]], core: [0, 0, 18],
        seq: ["spiral2", "summon", "spiral2", "ring"],
      },
    };
    const BOSS_ORDER = ["medusa", "cerebro", "kraken", "primigenio"];
    const WHIP_WARN = 54; // frames of warning before the Medusa's lash
    // the Kraken's meteor: frames of warning (a sight on the ship's spot)
    // and of its flight from the top of the sky down to the ship's row
    const METEOR_WARN = 54, METEOR_FALL = 28;
    // the Kraken's black holes: they grow on its four tentacle tips, the
    // tentacles curl back and then lash to fling them at the ship
    const HOLE_GROW = 60, HOLE_THROW = 66, HOLE_R = 14;
    // how far apart they fly: room for the ship with its shield between two
    const HOLE_GAP = 100;
    st.hazards = [];

    function makeBoss(kind) {
      const D = BOSSES[kind];
      const lap = Math.floor((st.wave - 1) / WAVES.length);
      const hp = Math.round(D.hp * (1 + lap * 0.5));
      st.hazards = [];
      api.sfx("roar");
      return {
        kind, name: D.name, n: BOSS_ORDER.indexOf(kind) + 1, lap,
        x: fw / 2, y: -90, hp, maxHp: hp, t: 0, enterT: 130, open: 0, dying: 0,
        hurt: 0, alpha: 1, clink: 0, timer: 90, step: 0, atk: null,
        weak: D.weak.map(([ox, oy, r, w]) => ({ ox, oy, r, hp: w + lap * 3, max: w + lap * 3, alive: true, flash: 0 })),
        core: { ox: D.core[0], oy: D.core[1], r: D.core[2] },
        core2: D.core2 ? { ox: D.core2[0], oy: D.core2[1], r: D.core2[2] } : null, // a second mouth
        body: D.body,
      };
    }
    // the Elder One floats lower so its crown and top eye clear the score chips
    const bossHome = (b) => (b.kind === "primigenio" ? 120 : 100);
    const bossSpeed = (b) => 1 + b.lap * 0.3 + (b.hp < b.maxHp / 2 ? 0.25 : 0);

    // the Elder One's 12 tentacles: [base, bend, tip] relative to its centre.
    // While summoning, the chosen ones curl back and then lash out to fling
    // the spawn held on their tips.
    const THROW_WIND = 36, THROW_LASH = 10, THROW_AT = 42;
    function elderTentacle(b, k) {
      const t = st.t;
      let da = 0, dr = 0;
      const a = b.atk;
      if (a && a.name === "summon" && a.tips.includes(k)) {
        if (a.t < THROW_WIND) {
          const e = 1 - Math.pow(1 - a.t / THROW_WIND, 2);
          da = -0.6 * e;
          dr = -24 * e;
        } else if (a.t < THROW_WIND + THROW_LASH) {
          const e = (a.t - THROW_WIND) / THROW_LASH;
          da = -0.6 + 1.1 * e;
          dr = -24 + 40 * e;
        } else {
          const e = Math.max(0, 1 - (a.t - THROW_WIND - THROW_LASH) / 20);
          da = 0.5 * e;
          dr = 16 * e;
        }
      }
      const a0 = (k / 12) * Math.PI * 2 + Math.sin(t * 0.02) * 0.1;
      const r0 = 46, r1 = 84 + Math.sin(t * 0.06 + k) * 9 + dr;
      return [
        [Math.cos(a0) * r0, Math.sin(a0) * r0],
        [Math.cos(a0 + 0.3 + da * 0.4) * (r0 + 22), Math.sin(a0 + 0.3 + da * 0.4) * (r0 + 22)],
        [Math.cos(a0 - 0.15 + da) * r1, Math.sin(a0 - 0.15 + da) * r1],
      ];
    }
    // lets go of the spawn still held on the tentacles: they rush the ship
    function throwHeld(b) {
      const p = st.player;
      for (const m of b.atk.held) {
        if (m.state !== "held" || !st.bugs.includes(m)) continue;
        startDive(m, m.x < b.x ? -1 : 1);
        m.t = 41; // skip the little loop: they come out flung
        m.maxShots = 0; // they only ram: with the Elder One's fire, shots would be too much
        const dx = p.x - m.x, dy = PY - m.y, d = Math.hypot(dx, dy) || 1;
        m.vx = (dx / d) * 2.5;
        m.vy = Math.max(0.5, (dy / d) * 2.5);
      }
      b.atk.held = [];
    }

    // where the missiles and the turret aim on a boss
    function bossTarget() {
      const b = st.boss;
      if (!b || b.enterT > 0 || b.dying) return null;
      if (b.open) return { x: b.x + b.core.ox, y: b.y + b.core.oy, boss: true };
      const w = b.weak.find((w) => w.alive);
      return w ? { x: b.x + w.ox, y: b.y + w.oy, boss: true } : null;
    }

    // a hit at (x, y): true when the boss absorbed it
    function bossHit(x, y, dmg) {
      const b = st.boss;
      if (!b || b.enterT > 0 || b.dying) return false;
      for (const w of b.weak) {
        if (!w.alive || Math.hypot(b.x + w.ox - x, b.y + w.oy - y) > w.r + 8) continue;
        w.hp -= dmg;
        w.flash = 6;
        if (w.hp <= 0) {
          w.alive = false;
          addScore(300);
          // a broken weak point may leave a power-up behind
          if (st.caps.length < 2 && U.chance(0.35)) dropPower(b.x + w.ox, b.y + w.oy);
          floats.add(b.x + w.ox, b.y + w.oy - 12, "300", "#ffd84a");
          parts.burst(b.x + w.ox, b.y + w.oy, 16, ["#fff", "#ff6ad8", "#ffd23f"], { speed: 3.5, life: 30 });
          api.sfx("pop");
          if (b.weak.every((v) => !v.alive)) {
            b.open = 300;
            floats.add(b.x, b.y - 50, "¡AHORA! ¡AL NÚCLEO!", "#7dff9a");
            api.sfx("coreRoar"); // the wounded beast roars as its core opens
          }
        } else api.sfx("wall");
        return true;
      }
      const inCore = (c) => c && Math.hypot(b.x + c.ox - x, b.y + c.oy - y) < c.r + 12;
      if (b.open && (inCore(b.core) || inCore(b.core2))) {
        b.hp -= dmg;
        b.hurt = 6;
        parts.burst(x, y, 4, ["#ffffff", "#ff4a8a"], { speed: 2, life: 16 });
        if (b.clink <= 0) {
          api.sfx("hurt");
          b.clink = 5;
        }
        if (b.hp <= 0) bossDie();
        return true;
      }
      // the hide takes no damage: shots pass through it (leaving a faint
      // spark) so they can reach the weak points and the open core behind
      const [rx, ry, oy] = b.body;
      const dx = (x - b.x) / rx, dy = (y - (b.y + oy)) / ry;
      if (dx * dx + dy * dy < 1 && b.clink <= 0) {
        parts.burst(x, y, 2, ["#ffffff", "#9fb4ff"], { speed: 1.5, life: 10 });
        b.clink = 4;
      }
      return false;
    }

    function bossDie() {
      const b = st.boss;
      b.hp = 0;
      b.dying = 150;
      b.shatterAt = 118; // shakes and burns first, then flies apart
      b.open = 0;
      st.ebullets = [];
      st.hazards = [];
      // spawn still held on its tentacles dies with it
      if (b.atk && b.atk.held)
        for (const m of b.atk.held) {
          const i = st.bugs.indexOf(m);
          if (i < 0) continue;
          st.bugs.splice(i, 1);
          parts.burst(m.x, m.y, 10, ["#ffffff", "#b4ffc8"], { speed: 2.5, life: 25 });
        }
      b.atk = null;
      addScore(5000 * b.n);
      floats.add(b.x, b.y - 40, "+" + 5000 * b.n, "#ffd84a");
    }

    function lapDone(b) {
      if (HC) {
        st.banner = 150;
        st.bannerText = "¡VUELTA COMPLETA!";
        st.bannerSub = tr("Ahora todo vale x{n}", { n: lapOf() + 3 });
        return;
      }
      // beat the game: the engine's ending celebrates and opens the hardcore
      if (b.lap === 0) api.win(st.score);
    }

    function minion(type, x, y) {
      const m = { type, row: 0, col: 4.5, x, y, state: "form", t: 0, rot: 0, shots: 0, minion: true };
      st.bugs.push(m);
      startDive(m, x < fw / 2 ? 1 : -1);
    }
    const aimAt = (x, y, sp) => {
      const p = st.player, dx = p.x - x, dy = PY - y, d = Math.hypot(dx, dy) || 1;
      return { x, y, vx: (dx / d) * sp, vy: (dy / d) * sp };
    };

    function bossAttack(b, name) {
      const sp = bossSpeed(b);
      const cx = b.x, cy = b.y;
      if (name === "spores") {
        b.atk = { name, t: 0, volleys: 2 };
        return 120;
      }
      if (name === "brood") {
        for (const dx of [-36, 0, 36]) minion(3, cx + dx, cy + 30);
        api.sfx("dive");
        return 160;
      }
      if (name === "whip") {
        // the strike lands exactly where it was announced
        b.atk = { name, t: 0, xs: b.weak.map((w) => b.x + w.ox), ys: b.weak.map((w) => b.y + w.oy) };
        api.sfx("charge");
        return 150;
      }
      if (name === "ring" || name === "ringNow") {
        const n = 14 + b.lap * 2, off = Math.random() * Math.PI;
        for (let k = 0; k < n; k++) {
          const a = off + (k / n) * Math.PI * 2;
          st.ebullets.push({ x: cx, y: cy, vx: Math.cos(a) * 1.8 * sp, vy: Math.sin(a) * 1.8 * sp });
        }
        api.sfx("laser");
        return 95;
      }
      if (name === "burst") {
        b.atk = { name, t: 0 };
        return 85;
      }
      if (name === "teleport") {
        let nx;
        do nx = U.rnd(70, fw - 70);
        while (Math.abs(nx - b.x) < 120 && fw > 300);
        b.atk = { name, t: 0, nx };
        api.sfx("power");
        return 80;
      }
      if (name === "meteor") {
        // falls slanting in from the side of the field it's farther from
        const tx = st.player.x, side = tx < fw / 2 ? 1 : -1;
        b.atk = { name, t: 0 };
        st.hazards.push({ type: "meteor", tx, sx: tx + side * Math.min(150, fw * 0.3), t: 0, warn: METEOR_WARN, fall: Math.round(METEOR_FALL / sp), seed: Math.random() * 6 });
        api.sfx("charge");
        return 110;
      }
      if (name === "spiral" || name === "spiral2") {
        b.atk = { name, t: 0, a: Math.random() * 6 };
        return 90;
      }
      if (name === "holes") {
        b.atk = { name, t: 0 };
        api.sfx("charge");
        return 120;
      }
      if (name === "beam") {
        const p = st.player;
        st.hazards.push({ type: "beam", t: 0, warn: 48, life: 70, a: Math.atan2(PY - cy, p.x - cx) });
        return 130;
      }
      if (name === "summon") {
        // the spawn grows on the tips of 4 random tentacles, held there
        // until the Elder One flings them at the ship
        const tips = [];
        while (tips.length < 4) {
          const k = U.irnd(0, 11);
          if (!tips.includes(k)) tips.push(k);
        }
        b.atk = { name, t: 0, tips };
        b.atk.held = tips.map((k, i) => {
          const [, , [tx, ty]] = elderTentacle(b, k);
          const m = { type: [1, 2, 3, 2][i], row: 0, col: 4.5, x: cx + tx, y: cy + ty, state: "held", t: 0, rot: 0, shots: 0, minion: true };
          st.bugs.push(m);
          return m;
        });
        api.sfx("roar");
        return 170;
      }
      return 60;
    }

    function updateBoss() {
      const b = st.boss, p = st.player;
      b.t++;
      if (b.hurt > 0) b.hurt--;
      if (b.clink > 0) b.clink--;
      for (const w of b.weak) if (w.flash > 0) w.flash--;
      if (b.dying) {
        if (b.dying % 7 === 0) {
          const ex = b.x + U.rnd(-55, 55), ey = b.y + U.rnd(-45, 45);
          parts.burst(ex, ey, 18, ["#ffffff", "#ffd23f", "#ff6ad8", "#7dff9a"], { speed: 4.5, life: 40 });
          if (b.dying % 14 === 0) api.sfx("boom");
        }
        if (!b.shards) b.y += 0.15;
        else
          for (const sh of b.shards) {
            sh.x += sh.vx;
            sh.y += sh.vy;
            sh.vy += 0.09;
            sh.vx *= 0.995;
            sh.rot += sh.vr;
            if (st.t % 5 === 0 && Math.random() < 0.3) parts.burst(sh.x, sh.y, 1, ["#ffb04a", "#ff6a3d", "#fff2a0"], { speed: 0.6, life: 18, rmin: 1, r: 2.5 });
          }
        if (b.dying === b.shatterAt) {
          api.sfx("boom");
          api.sfx("blast");
          parts.burst(b.x, b.y, 50, ["#ffffff", "#ffd23f", "#ff6ad8", "#7dff9a"], { speed: 7, life: 45 });
        }
        if (--b.dying <= 0) {
          if (b.kind === "primigenio") lapDone(b);
          parts.burst(b.x, b.y, 60, ["#ffffff", "#ffd23f", "#ff6ad8", "#7dff9a"], { speed: 6, life: 60 });
          api.sfx("boom");
          // a guaranteed power-up for the road
          st.caps.push({ x: b.x, y: b.y, kind: U.pick(Object.keys(POWERS)), t: 0 });
          st.boss = null;
        }
        return;
      }
      if (b.enterT > 0) {
        b.enterT--;
        b.y = U.lerp(-90, bossHome(b), 1 - Math.pow(b.enterT / 130, 2));
        return;
      }
      const sp = bossSpeed(b);
      // patrol
      // (holds still while teleporting or lashing, so the warnings stay true)
      // also stunned in place while its core is open, so it can be hit
      if (b.open <= 0 && (!b.atk || (b.atk.name !== "teleport" && b.atk.name !== "whip"))) {
        const range = Math.max(0, fw / 2 - 80);
        const home = b.kind === "cerebro" ? b.home || fw / 2 : fw / 2;
        // its own patrol clock only runs while it patrols, so after holding
        // still for an attack it carries on from where it stopped
        b.pt = (b.pt || 0) + 0.012 * sp;
        b.x = home + Math.sin(b.pt) * (b.kind === "cerebro" ? Math.min(40, range) : range);
        b.y = bossHome(b) + Math.sin(b.t * 0.03) * 8;
      }
      // the Medusa opens its tentacles wide while it charges the lash
      // (so the strike covers more ground) and closes them again after
      if (b.kind === "medusa") {
        const lashing = b.atk && b.atk.name === "whip";
        const want = lashing ? Math.min(1, b.atk.t / WHIP_WARN) : 0;
        b.spread = lashing ? want : Math.max(0, (b.spread || 0) - 0.04);
        const base = BOSSES.medusa.weak, e = 1 - Math.pow(1 - b.spread, 2);
        b.weak.forEach((w, i) => {
          w.ox = base[i][0] * (1 + e * 1.1);
          w.oy = base[i][1] + e * 8;
        });
      }
      // the kraken's tentacle tips (its weak points) sway
      if (b.kind === "kraken") {
        const base = BOSSES.kraken.weak;
        b.weak.forEach((w, i) => {
          w.ox = base[i][0] + Math.sin(b.t * 0.05 + i * 1.7) * 9;
          w.oy = base[i][1] + Math.cos(b.t * 0.04 + i) * 6;
          // holding the black holes they curl up and back, then lash down
          const a = b.atk;
          if (a && a.name === "holes") {
            const e = a.t < HOLE_GROW ? 1 - Math.pow(1 - a.t / HOLE_GROW, 2) : a.t < HOLE_THROW ? 1 - ((a.t - HOLE_GROW) / (HOLE_THROW - HOLE_GROW)) * 2 : Math.max(-1, -1 + (a.t - HOLE_THROW) / 12);
            w.oy -= 14 * e;
            w.ox += Math.sign(base[i][0]) * 6 * e + Math.sin(b.t * 0.5 + i) * 1.5 * Math.max(0, e);
          }
        });
      }
      // the open core closes again and the weak points grow back
      if (b.open > 0 && --b.open === 0) {
        for (const w of b.weak) {
          w.max = Math.max(3, Math.ceil(w.max * 0.85));
          w.hp = w.max;
          w.alive = true;
        }
        api.sfx("steel");
      }
      // attacks in progress
      const a = b.atk;
      if (a) {
        a.t++;
        if (a.name === "spores" && a.t % 32 === 1 && a.volleys-- > 0) {
          const n = 5 + Math.min(2, b.lap);
          for (let k = 0; k < n; k++) {
            const ang = Math.PI / 2 + (k - (n - 1) / 2) * 0.3; // wide enough for the shielded ship between two
            st.ebullets.push({ x: b.x, y: b.y + 20, vx: Math.cos(ang) * 2.1 * sp, vy: Math.sin(ang) * 2.1 * sp });
          }
          api.sfx("shoot");
        }
        if (a.name === "whip") {
          // warning glow, then the tentacles lash down
          if (a.t === WHIP_WARN) {
            // strikes from where the opened tentacles ended up
            b.weak.forEach((w) => {
              const x = b.x + w.ox, y0 = b.y + w.oy;
              st.hazards.push({ type: "whip", x: () => x, y0: () => y0, t: 0 });
            });
            api.sfx("beam");
          }
          if (a.t > WHIP_WARN + 44) b.atk = null;
        }
        if (a.name === "summon") {
          // the spawn rides the tentacle tips until they're flung
          for (const m of a.held) {
            const [, , [tx, ty]] = elderTentacle(b, a.tips[a.held.indexOf(m)]);
            m.x = b.x + tx;
            m.y = b.y + ty;
          }
          if (a.t === THROW_AT) {
            throwHeld(b);
            api.sfx("dive");
          }
        }
        if (a.name === "holes") {
          if (a.t % 12 === 0 && a.t < HOLE_GROW) api.sfx("eat");
          if (a.t === HOLE_THROW) {
            // flung from the tips in a fan that reaches the ship's row all at
            // once, HOLE_GAP apart and centred on the ship: holding still
            // between the middle two (or slipping between any two) is safe
            // (they fly to their spot a little above the ship, then drop
            // straight down, so they don't slide sideways into it)
            const vy = 1.45 * sp, dropAt = PY - 70;
            b.weak.forEach((w, i) => {
              const x = b.x + w.ox, y = b.y + w.oy, fr = Math.max(12, (dropAt - y) / vy);
              const tx = st.player.x + (i - 1.5) * HOLE_GAP;
              st.ebullets.push({ x, y, vx: (tx - x) / fr, vy, dropAt, r: HOLE_R, hole: true, spin: Math.random() * 6 });
            });
            api.sfx("dive");
          }
        }
        if (a.name === "burst" && a.t % 9 === 1 && a.t < 28) {
          st.ebullets.push(aimAt(b.x, b.y + 10, 3 * sp));
          api.sfx("shoot");
        }
        if (a.name === "teleport") {
          b.alpha = a.t < 36 ? 1 - a.t / 36 : Math.min(1, (a.t - 36) / 12);
          if (a.t === 36) {
            b.home = a.nx;
            b.x = a.nx;
            parts.burst(b.x, b.y, 24, ["#c49aff", "#ffffff"], { speed: 4, life: 30 });
          }
          if (a.t === 48) {
            bossAttack(b, "ringNow");
            b.atk = null;
            b.alpha = 1;
          }
        }
        if ((a.name === "spiral" || a.name === "spiral2") && a.t % (a.name === "spiral" ? 4 : 5) === 0 && a.t < 66) {
          a.a += 0.32;
          const arms = a.name === "spiral2" ? 2 : 1;
          for (let k = 0; k < arms; k++) {
            const ang = a.a + k * Math.PI;
            st.ebullets.push({ x: b.x + b.core.ox, y: b.y + b.core.oy, vx: Math.cos(ang) * 2.2 * sp, vy: Math.sin(ang) * 2.2 * sp });
          }
        }
        if (a.t > 70 && a.name !== "whip" && a.name !== "teleport") b.atk = null;
      }
      // next attack in its sequence (faster when it's hurt)
      if (--b.timer <= 0 && !b.atk) {
        const seq = BOSSES[b.kind].seq;
        b.timer = bossAttack(b, seq[b.step++ % seq.length]) / sp;
      }
      // hazards: tentacle lashes, meteors and the eye beam
      for (let i = st.hazards.length - 1; i >= 0; i--) {
        const h = st.hazards[i];
        h.t++;
        let hit = false;
        if (h.type === "whip") {
          const len = h.t < 12 ? h.t * 20 : h.t < 30 ? 240 : Math.max(0, 240 - (h.t - 30) * 20);
          h.len = len;
          const x = h.x(), y0 = h.y0();
          if (len > 0 && Math.abs(p.x - x) < 11 && PY > y0 && PY < y0 + len) hit = true;
          if (h.t > 42) st.hazards.splice(i, 1);
        } else if (h.type === "meteor") {
          // it crosses the whole screen through the aimed spot and goes on
          // into space: dodged, it just flies past
          const u = (h.t - h.warn) / h.fall;
          if (h.t === h.warn + 1) api.sfx("rocket");
          if (u > 0) {
            h.x = U.lerp(h.sx, h.tx, u);
            h.y = U.lerp(-50, PY, u);
            if (Math.hypot(p.x - h.x, PY - h.y) < 24) hit = true;
            if (st.t % 2 === 0) parts.burst(h.x, h.y, 2, ["#ffd27a", "#ff7a2a", "#7a5a50"], { speed: 1.2, life: 22, rmin: 1, r: 3 });
            if (h.y > H + 160) st.hazards.splice(i, 1);
          }
        } else if (h.type === "beam") {
          const ox = b.x + b.core.ox, oy = b.y + b.core.oy;
          if (h.t > h.warn) {
            // sweeps slowly after the ship
            const want = Math.atan2(PY - oy, p.x - ox);
            h.a += U.clamp(Math.atan2(Math.sin(want - h.a), Math.cos(want - h.a)), -0.009 * sp, 0.009 * sp);
            const dx = p.x - ox, dy = PY - oy;
            const along = dx * Math.cos(h.a) + dy * Math.sin(h.a);
            const off = Math.abs(-dx * Math.sin(h.a) + dy * Math.cos(h.a));
            if (along > 0 && off < 12) hit = true;
            if (h.t === h.warn + 1) api.sfx("beam");
          }
          if (h.t > h.warn + h.life) st.hazards.splice(i, 1);
        }
        if (hit && p.alive && p.inv === 0) hitPlayer();
      }
      // ramming into the boss hurts
      const [rx, ry, oy] = b.body;
      const dx = (p.x - b.x) / (rx + 12), dy = (PY - (b.y + oy)) / (ry + 12);
      if (p.alive && p.inv === 0 && dx * dx + dy * dy < 1) hitPlayer();
    }

    // Boss art: big, glowing and detailed. Weak points show their damage
    // (orbs crack, the Elder One's eyes grow bloodshot) so it's clear how
    // close they are to breaking.
    const seeded = (n) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    function crackedOrb(w, i, col, dark) {
      if (!w.alive) {
        // a shattered stump
        g.circle(w.ox, w.oy, w.r * 0.65, "rgba(50,20,40,0.85)");
        for (let k = 0; k < 4; k++) {
          const a = k * 1.6 + i;
          g.circle(w.ox + Math.cos(a) * w.r * 0.5, w.oy + Math.sin(a) * w.r * 0.5, 1.6, "rgba(120,80,100,0.8)");
        }
        return;
      }
      const dmg = 1 - w.hp / w.max;
      const pulse = 0.5 + 0.5 * Math.sin(st.t * 0.12 + i);
      g.circle(w.ox, w.oy, w.r + 6 + pulse * 3, `rgba(255,255,255,${0.12 + pulse * 0.12})`);
      g.circle(w.ox, w.oy, w.r + 2, dark);
      g.circle(w.ox, w.oy, w.r, g.rad(w.ox - w.r * 0.35, w.oy - w.r * 0.35, 1, w.r * 1.2, ["#ffffff", col, dark]));
      // the cracks spread as it takes hits
      const n = Math.ceil(dmg * 6);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let k = 0; k < n; k++) {
        const a0 = seeded(i * 13 + k) * Math.PI * 2;
        let x = w.ox + Math.cos(a0) * w.r * 0.15, y = w.oy + Math.sin(a0) * w.r * 0.15;
        const pts = [[x, y]];
        for (let sgm = 1; sgm <= 3; sgm++) {
          const a = a0 + (seeded(i * 31 + k * 7 + sgm) - 0.5) * 1.1;
          const rr = w.r * (0.15 + sgm * 0.3);
          pts.push([w.ox + Math.cos(a) * Math.min(rr, w.r), w.oy + Math.sin(a) * Math.min(rr, w.r)]);
        }
        for (const [lw, c] of [[2.2, "rgba(30,6,20,0.85)"], [0.8, "rgba(255,255,255,0.55)"]]) {
          ctx.strokeStyle = c;
          ctx.lineWidth = lw;
          ctx.beginPath();
          pts.forEach(([px, py], q) => (q ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.stroke();
        }
      }
      // badly damaged: it flickers and leaks light
      if (dmg > 0.6 && (st.t >> 2) % 2) g.circle(w.ox, w.oy, w.r * 0.5, "rgba(255,255,255,0.35)");
      if (w.flash) g.circle(w.ox, w.oy, w.r, "rgba(255,255,255,0.75)");
    }
    function bloodshotEye(x, y, r, dmg, i, slitIris) {
      // the white turns red and veins creep in from the rim
      const red = Math.min(1, dmg * 1.2);
      g.ellipse(x, y, r, r * 0.85, `rgb(255,${Math.round(251 - 120 * red)},${Math.round(232 - 150 * red)})`);
      const n = Math.ceil(dmg * 9);
      ctx.strokeStyle = `rgba(200,10,30,${0.5 + 0.4 * red})`;
      ctx.lineWidth = 1;
      for (let k = 0; k < n; k++) {
        const a = seeded(i * 17 + k) * Math.PI * 2;
        const x0 = x + Math.cos(a) * r * 0.95, y0 = y + Math.sin(a) * r * 0.8;
        const x1 = x + Math.cos(a + 0.25) * r * 0.55, y1 = y + Math.sin(a + 0.25) * r * 0.48;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x + Math.cos(a - 0.2) * r * 0.75, y + Math.sin(a - 0.2) * r * 0.65, x1, y1);
        ctx.stroke();
      }
      g.circle(x, y, r * 0.55, g.rad(x, y, 1, r * 0.55, ["#ffe14a", "#ff7a1a", "#8a2a00"]));
      if (slitIris) g.ellipse(x, y, r * 0.13, r * 0.45, "#1a0a10");
      else g.circle(x, y, r * 0.26, "#1a0a10");
      g.circle(x - r * 0.25, y - r * 0.25, r * 0.12, "#ffffff");
    }
    // how shut an eye is right now (0 open, 1 closed): a quick blink every
    // few seconds, out of step from eye to eye by its seed
    function blinkAmt(seed, period) {
      const p = (st.t + seed) % period;
      return p < 14 ? Math.sin((p / 14) * Math.PI) : 0;
    }
    // upper and lower lids sliding over an elliptical eye until they meet
    function eyelids(x, y, rx, ry, k, skin, edge) {
      if (k <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, rx + 0.5, ry + 0.5, 0, 0, Math.PI * 2);
      ctx.clip();
      const bow = ry * 0.4 * (1 - k);
      const eu = y - ry + ry * k, el = y + ry - ry * k;
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.moveTo(x - rx - 1, y - ry - 1);
      ctx.lineTo(x + rx + 1, y - ry - 1);
      ctx.lineTo(x + rx + 1, eu);
      ctx.quadraticCurveTo(x, eu + bow, x - rx - 1, eu);
      ctx.moveTo(x - rx - 1, y + ry + 1);
      ctx.lineTo(x + rx + 1, y + ry + 1);
      ctx.lineTo(x + rx + 1, el);
      ctx.quadraticCurveTo(x, el - bow * 0.5, x - rx - 1, el);
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1.5, ry * 0.12);
      ctx.beginPath();
      ctx.moveTo(x - rx - 1, eu);
      ctx.quadraticCurveTo(x, eu + bow, x + rx + 1, eu);
      ctx.moveTo(x - rx - 1, el);
      ctx.quadraticCurveTo(x, el - bow * 0.5, x + rx + 1, el);
      ctx.stroke();
      ctx.restore();
    }
    // ring of runes / energy that orbits a boss
    function runeRing(r, col, speed, count) {
      ctx.save();
      ctx.rotate(st.t * speed);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha *= 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2;
        ctx.save();
        ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(-3, -3);
        ctx.lineTo(3, 0);
        ctx.lineTo(-3, 3);
        ctx.moveTo(0, -4);
        ctx.lineTo(0, 4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawBoss() {
      const b = st.boss;
      const t = st.t;
      ctx.save();
      ctx.globalAlpha = b.alpha;
      if (b.dying && !st.snapping) {
        // violent shaking and flashes before it bursts
        const k = 1 - (b.dying - b.shatterAt) / (150 - b.shatterAt);
        ctx.translate(b.x + (Math.random() - 0.5) * (4 + k * 10), b.y + (Math.random() - 0.5) * (2 + k * 6));
        if ((st.t >> 1) % 3 === 0) ctx.globalAlpha = 0.75;
      } else ctx.translate(b.x, b.y);
      const T = TYPES[{ medusa: 3, cerebro: 2, kraken: 1, primigenio: 0 }[b.kind]];
      const open = b.open > 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.1);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // aura: layered glow and slow energy motes
      g.circle(0, 0, 120, g.rad(0, 0, 20, 120, [T.glow, "rgba(0,0,0,0)"]));
      g.circle(0, 0, 70 + pulse * 6, g.rad(0, 0, 30, 76, ["rgba(0,0,0,0)", T.glow, "rgba(0,0,0,0)"]));
      for (let k = 0; k < 10; k++) {
        const a = t * 0.01 * (k % 2 ? 1 : -1) + k * 0.63;
        const rr = 78 + Math.sin(t * 0.03 + k) * 10;
        g.circle(Math.cos(a) * rr, Math.sin(a) * rr * 0.75, 1.5 + (k % 3), T.body);
      }
      const coreGlow = (x, y, r) => {
        g.circle(x, y, r * 2.2 + pulse * 6, g.rad(x, y, r * 0.5, r * 2.4, ["rgba(255,80,120,0.55)", "rgba(255,40,80,0)"]));
      };

      if (b.kind === "medusa") {
        runeRing(66, "#9ff6ff", 0.006, 10);
        const charging = b.atk && b.atk.name === "whip" && b.atk.t < WHIP_WARN ? b.atk.t / WHIP_WARN : 0;
        // frilly decorative tentacles behind
        for (let k = 0; k < 9; k++) {
          const x0 = -44 + k * 11;
          ctx.strokeStyle = "rgba(106,242,255,0.35)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x0, 18);
          for (let sgm = 1; sgm <= 6; sgm++) ctx.lineTo(x0 + Math.sin(t * 0.07 + k + sgm * 0.8) * 6, 18 + sgm * 11);
          ctx.stroke();
        }
        // the three lashing tentacles end in the weak orbs
        b.weak.forEach((w, i) => {
          ctx.save();
          const red = charging ? 0.5 + 0.5 * Math.abs(Math.sin(t * 0.35)) : 0;
          if (charging) ctx.translate((Math.random() - 0.5) * 2 * charging, 0);
          const x0 = [-26, 0, 26][i];
          for (const [lw, c] of [[9 + charging * 3, charging ? `rgba(120,0,20,0.9)` : "rgba(120,30,110,0.9)"], [5 + charging * 2, charging ? `rgba(255,${Math.round(60 - 40 * red)},70,1)` : "rgba(255,120,220,0.95)"]]) {
            ctx.strokeStyle = c;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(x0, 16);
            ctx.bezierCurveTo(x0 + Math.sin(t * 0.06 + i) * 12, 32, w.ox - Math.sin(t * 0.05 + i) * 10, w.oy - 16, w.ox, w.oy);
            ctx.stroke();
          }
          ctx.restore();
        });
        // the bell, with glowing organs inside and a crown of spines
        const sq = 1 + Math.sin(t * 0.08) * 0.05;
        ctx.save();
        ctx.scale(1 / sq, sq);
        for (let k = 0; k < 9; k++) {
          const a = Math.PI + (k / 8) * Math.PI;
          ctx.fillStyle = "#1a5a8a";
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.08) * 54, 12 + Math.sin(a - 0.08) * 54);
          ctx.lineTo(Math.cos(a) * 70, 12 + Math.sin(a) * 70);
          ctx.lineTo(Math.cos(a + 0.08) * 54, 12 + Math.sin(a + 0.08) * 54);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 12, 56, Math.PI, 0);
        for (let k = 0; k <= 11; k++) ctx.lineTo(56 - k * (112 / 11), 12 + (k % 2 ? 9 : 0));
        ctx.closePath();
        ctx.fillStyle = g.rad(-16, -22, 4, 74, ["rgba(240,255,255,0.97)", "rgba(106,242,255,0.8)", "rgba(16,60,120,0.92)"]);
        ctx.fill();
        ctx.strokeStyle = "rgba(220,255,255,0.7)";
        ctx.lineWidth = 2;
        ctx.stroke();
        // inner organs
        g.ellipse(-18, -4, 12, 16, `rgba(255,120,220,${0.25 + pulse * 0.2})`);
        g.ellipse(20, -6, 10, 13, `rgba(255,120,220,${0.25 + (1 - pulse) * 0.2})`);
        for (const [x, y, r] of [[-34, -14, 4], [30, -20, 3.4], [-10, -34, 3.4], [40, 0, 3.8], [-44, 4, 3.2], [12, -40, 3]]) {
          g.circle(x, y, r + 3 + pulse * 2, "rgba(255,240,120,0.25)");
          bloodshotEye(x, y, r * 1.8, 0, x, false);
        }
        ctx.restore();
        if (open) {
          coreGlow(b.core.ox, b.core.oy, 16);
          bloodshotEye(b.core.ox, b.core.oy, 17 + pulse * 2, 0.3, 99, true);
        } else g.ellipse(b.core.ox, b.core.oy, 16, 4, "rgba(10,40,90,0.95)");
        b.weak.forEach((w, i) => crackedOrb(w, i, "#ff6ad8", "#6a0a50"));
      } else if (b.kind === "cerebro") {
        runeRing(72, "#e0c8ff", -0.008, 12);
        // tendrils with sparking tips
        for (let k = 0; k < 6; k++) {
          const x0 = -36 + k * 14.4;
          ctx.strokeStyle = T.dark;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(x0, 30);
          const tx = x0 + Math.sin(t * 0.04 + k) * 8, ty = 82 + Math.cos(t * 0.05 + k) * 5;
          ctx.bezierCurveTo(x0 + Math.sin(t * 0.05 + k) * 12, 50, x0 - 8, 66, tx, ty);
          ctx.stroke();
          g.circle(tx, ty, 2.5 + pulse * 1.5, "#ffd23f");
        }
        // orbiting mini-brains
        for (let k = 0; k < 3; k++) {
          const a = t * 0.025 + (k * Math.PI * 2) / 3;
          const x = Math.cos(a) * 88, y = Math.sin(a) * 30 - 10;
          g.circle(x, y, 7, g.rad(x - 2, y - 2, 1, 8, ["#f4e4ff", T.body, T.dark]));
          ctx.strokeStyle = "rgba(78,36,150,0.8)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 4, y);
          ctx.quadraticCurveTo(x, y - 4, x + 4, y);
          ctx.stroke();
        }
        const s = 1 + Math.sin(t * 0.07) * 0.03;
        ctx.save();
        ctx.scale(s, s);
        g.ellipse(0, 4, 62, 46, "rgba(40,10,80,0.6)");
        g.ellipse(0, 0, 60, 44, g.rad(-18, -16, 4, 70, ["#fbf2ff", T.body, T.dark]));
        // folds and pulsing veins
        ctx.strokeStyle = T.dark;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -42);
        ctx.lineTo(0, 42);
        for (const sx of [-1, 1])
          for (let k = 0; k < 5; k++) {
            const y = -32 + k * 15;
            ctx.moveTo(sx * 4, y);
            ctx.bezierCurveTo(sx * 18, y - 10, sx * 34, y + 8 - (k % 2) * 6, sx * 50, y + 4);
          }
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,60,140,${0.35 + pulse * 0.35})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const sx of [-1, 1]) {
          ctx.moveTo(sx * 8, -20);
          ctx.quadraticCurveTo(sx * 26, -30, sx * 40, -14);
          ctx.moveTo(sx * 10, 18);
          ctx.quadraticCurveTo(sx * 28, 30, sx * 44, 14);
        }
        ctx.stroke();
        ctx.restore();
        // crackling arcs between the lobes while they stand
        if (b.weak.every((w) => w.alive) && (t >> 2) % 3 === 0) {
          ctx.strokeStyle = "rgba(255,240,140,0.85)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-46, -2);
          for (let k = 1; k < 8; k++) ctx.lineTo(-46 + k * 13, -2 + (Math.random() - 0.5) * 18);
          ctx.lineTo(46, -2);
          ctx.stroke();
        }
        if (open) {
          coreGlow(b.core.ox, b.core.oy, 14);
          bloodshotEye(b.core.ox, b.core.oy, 16 + pulse * 2, 0.3, 77, false);
        } else g.ellipse(b.core.ox, b.core.oy, 14, 3, "#3a1478");
        b.weak.forEach((w, i) => crackedOrb(w, i, "#ffd23f", "#8a4a00"));
        if (b.atk && b.atk.name === "teleport" && b.atk.t < 36) {
          // where it will reappear
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = `rgba(196,154,255,${0.4 + pulse * 0.4})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(b.atk.nx, b.y, 40 + (b.atk.t % 12), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (b.kind === "kraken") {
        runeRing(70, "#ffb0e8", 0.007, 8);
        // four extra arms behind, in shadow
        for (let k = 0; k < 4; k++) {
          const sx = k < 2 ? -1 : 1, ax = sx * (34 + (k % 2) * 10);
          ctx.strokeStyle = "rgba(90,10,70,0.85)";
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(ax * 0.6, 4);
          ctx.bezierCurveTo(ax * 1.3, 10 + Math.sin(t * 0.04 + k) * 8, ax * 1.7, 40, ax * 1.55 + Math.sin(t * 0.05 + k) * 8, 62);
          ctx.stroke();
        }
        const slamWarn = st.hazards.some((h) => h.type === "meteor" && h.t <= h.warn);
        // the four arms whose tips are the weak points, with suckers
        b.weak.forEach((w, i) => {
          const ax = [-30, -10, 10, 30][i];
          const cx1 = ax * 1.2, cy1 = 40, cx2 = w.ox - Math.sin(t * 0.05 + i) * 12, cy2 = w.oy - 20;
          for (const [lw, c] of [[11, slamWarn && (t >> 2) % 2 ? "#8a0010" : T.dark], [6.5, slamWarn ? "#ff6a6a" : T.body]]) {
            ctx.strokeStyle = c;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(ax, 18);
            ctx.bezierCurveTo(cx1, cy1, cx2, cy2, w.ox, w.oy);
            ctx.stroke();
          }
          for (let q = 1; q <= 4; q++) {
            const u = q / 5, v = 1 - u;
            const px = v * v * v * ax + 3 * v * v * u * cx1 + 3 * v * u * u * cx2 + u * u * u * w.ox;
            const py = v * v * v * 18 + 3 * v * v * u * cy1 + 3 * v * u * u * cy2 + u * u * u * w.oy;
            g.circle(px, py, 1.8, "#ffe0f4");
          }
        });
        // armoured head with horns
        for (const sx of [-1, 1]) {
          ctx.fillStyle = "#4a0a3a";
          ctx.beginPath();
          ctx.moveTo(sx * 30, -40);
          ctx.quadraticCurveTo(sx * 58, -62, sx * 62, -84);
          ctx.quadraticCurveTo(sx * 46, -62, sx * 20, -48);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.ellipse(0, -14, 50, 46, 0, Math.PI, 0);
        ctx.quadraticCurveTo(50, 28, 0, 28);
        ctx.quadraticCurveTo(-50, 28, -50, -14);
        ctx.fillStyle = g.rad(-16, -34, 4, 66, ["#ffe2f6", T.body, T.dark]);
        ctx.fill();
        // a scar across one side
        ctx.strokeStyle = "rgba(120,0,40,0.6)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(30, -40);
        ctx.lineTo(42, -18);
        ctx.stroke();
        // big eyes
        bloodshotEye(-21, -8, 13, 0.4, 5, true);
        bloodshotEye(21, -8, 13, 0.4, 6, true);
        const kb = blinkAmt(0, 210);
        for (const sx of [-1, 1]) eyelids(sx * 21, -8, 13, 13 * 0.85, kb, T.body, T.dark);
        // two mouths: closed they're curved slits like a parenthesis lying
        // down; open, a round maw ringed with fangs (both are its core)
        const mouth = (m, up) => {
          const mx = m.ox, my = m.oy;
          if (open) {
            const r = m.r + 3 + pulse * 1.5;
            coreGlow(mx, my, m.r);
            g.circle(mx, my, r + 2.5, "#5a0a2a");
            g.circle(mx, my, r, g.rad(mx, my, 1, r, ["#ff5a3a", "#8a0a1a", "#2a0008"]));
            ctx.fillStyle = "#fffbe8";
            const n = 12;
            for (let k = 0; k < n; k++) {
              const a = (k / n) * Math.PI * 2 + 0.13;
              const len = k % 2 ? r * 0.38 : r * 0.55;
              ctx.beginPath();
              ctx.moveTo(mx + Math.cos(a - 0.2) * r, my + Math.sin(a - 0.2) * r);
              ctx.lineTo(mx + Math.cos(a) * (r - len), my + Math.sin(a) * (r - len));
              ctx.lineTo(mx + Math.cos(a + 0.2) * r, my + Math.sin(a + 0.2) * r);
              ctx.fill();
            }
            g.circle(mx, my, r * 0.3, "#1a0004");
          } else {
            const w = m.r + 3, bend = up ? -5 : 5;
            for (const [lw, c] of [[5, "#5a0a2a"], [2, "#ff9ad5"]]) {
              ctx.strokeStyle = c;
              ctx.lineWidth = lw;
              ctx.beginPath();
              ctx.moveTo(mx - w, my - bend * 0.3);
              ctx.quadraticCurveTo(mx, my + bend, mx + w, my - bend * 0.3);
              ctx.stroke();
            }
          }
        };
        mouth(b.core2, true);
        mouth(b.core, false);
        b.weak.forEach((w, i) => crackedOrb(w, i, "#ffd23f", "#8a4a00"));
      } else {
        // the Elder One: halo of runes, horned crown, tentacles and a cosmic eye
        runeRing(84, "#b4ffc8", 0.004, 14);
        runeRing(96, "#ffd23f", -0.003, 18);
        for (let k = 0; k < 12; k++) {
          const pts = elderTentacle(b, k);
          for (const [lw, c] of [[8, "#0e3a22"], [5, k % 2 ? T.dark : "#3a9a5a"]]) {
            ctx.strokeStyle = c;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(...pts[0]);
            ctx.quadraticCurveTo(...pts[1], ...pts[2]);
            ctx.stroke();
          }
          g.circle(pts[2][0], pts[2][1], 2.5, "#b4ffc8");
        }
        // horned crown
        for (const [ax, h] of [[-0.5, 38], [-0.25, 30], [0, 44], [0.25, 30], [0.5, 38]]) {
          const a = -Math.PI / 2 + ax;
          ctx.fillStyle = "#1a4a2a";
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.1) * 48, Math.sin(a - 0.1) * 48);
          ctx.lineTo(Math.cos(a) * (48 + h), Math.sin(a) * (48 + h));
          ctx.lineTo(Math.cos(a + 0.1) * 48, Math.sin(a + 0.1) * 48);
          ctx.fill();
        }
        g.circle(0, 0, 52, g.rad(-16, -18, 4, 58, ["#e0ffe8", T.body, T.dark]));
        g.circle(0, 0, 52, null, "rgba(200,255,210,0.5)", 2);
        g.ellipse(0, 1, 40, 34, "#fffbe8");
        // a nebula swirling inside the iris
        if (open) {
          coreGlow(0, 1, 20);
          g.circle(0, 1, 28, g.rad(0, 0, 2, 28, ["#ffe14a", "#ff4a1a", "#5a0a2a"]));
          g.circle(0, 1, 13 + pulse * 3, "#1a0a10");
          g.circle(0, 1, 32 + pulse * 4, null, `rgba(255,80,60,${0.5 + pulse * 0.4})`, 3);
        } else {
          g.circle(0, 1, 26, g.rad(0, 0, 2, 26, ["#fff2a0", "#ffb01a", "#c04a00"]));
          ctx.save();
          ctx.rotate(t * 0.01);
          for (let k = 0; k < 3; k++) {
            ctx.rotate(Math.PI * 2 / 3);
            g.ellipse(10, 0, 9, 3, "rgba(255,255,255,0.25)");
          }
          ctx.restore();
          g.ellipse(0, 1, 4.5, 21, "#1a0a10");
        }
        g.circle(-11, -11, 4.5, "#ffffff");
        if (!open) eyelids(0, 1, 40, 34, blinkAmt(0, 250), T.body, "#0e3a22");
        // the three lesser eyes grow bloodshot as they're hurt
        b.weak.forEach((w, i) => {
          if (!w.alive) {
            g.circle(w.ox, w.oy, w.r * 0.9, "#3a0a10");
            ctx.strokeStyle = "#1a0408";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(w.ox - w.r * 0.6, w.oy);
            ctx.lineTo(w.ox + w.r * 0.6, w.oy);
            ctx.stroke();
            return;
          }
          const dmg = 1 - w.hp / w.max;
          g.circle(w.ox, w.oy, w.r + 6 + pulse * 3, `rgba(255,${Math.round(255 - 200 * dmg)},${Math.round(255 - 200 * dmg)},${0.15 + pulse * 0.15})`);
          g.circle(w.ox, w.oy, w.r + 3, "#1a4a2a");
          bloodshotEye(w.ox, w.oy, w.r, dmg, i + 40, true);
          eyelids(w.ox, w.oy, w.r, w.r * 0.85, blinkAmt(70 + i * 57, 170 + i * 23), "#1a4a2a", "#0a2414");
          if (w.flash) g.circle(w.ox, w.oy, w.r, "rgba(255,255,255,0.7)");
        });
      }
      if (b.hurt) g.circle(b.core.ox, b.core.oy, b.core.r + 10, "rgba(255,255,255,0.5)");
      ctx.restore();
    }

    // Freeze the boss's picture and cut it into jagged shards. Drawn on the
    // main canvas over a cleared patch (before the background goes down this
    // frame) and copied out, so the pieces carry only the boss.
    const SNAP = 280;
    function shatterBoss(fx) {
      const b = st.boss;
      const tr = ctx.getTransform();
      const dx = Math.round(tr.a * (fx + b.x - SNAP / 2) + tr.e), dy = Math.round(tr.d * (b.y - SNAP / 2) + tr.f);
      const dw = Math.round(tr.a * SNAP), dh = Math.round(tr.d * SNAP);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(dx, dy, dw, dh);
      ctx.restore();
      ctx.save();
      ctx.translate(fx, 0);
      st.snapping = true;
      drawBoss();
      st.snapping = false;
      ctx.restore();
      const snap = document.createElement("canvas");
      snap.width = dw;
      snap.height = dh;
      snap.getContext("2d").drawImage(ctx.canvas, dx, dy, dw, dh, 0, 0, dw, dh);
      // a jittered grid split into triangles
      const N = 10, step = SNAP / N, pts = [];
      for (let r = 0; r <= N; r++) {
        pts.push([]);
        for (let c = 0; c <= N; c++) {
          const edge = r === 0 || c === 0 || r === N || c === N;
          pts[r].push([-SNAP / 2 + c * step + (edge ? 0 : U.rnd(-step * 0.35, step * 0.35)), -SNAP / 2 + r * step + (edge ? 0 : U.rnd(-step * 0.35, step * 0.35))]);
        }
      }
      b.snap = snap;
      b.shards = [];
      // only pieces that actually hold part of the boss fly off
      const img = snap.getContext("2d").getImageData(0, 0, dw, dh).data;
      const solidAt = (x, y) => {
        const px = Math.round(((x + SNAP / 2) / SNAP) * (dw - 1)), py = Math.round(((y + SNAP / 2) / SNAP) * (dh - 1));
        return px >= 0 && py >= 0 && px < dw && py < dh && img[(py * dw + px) * 4 + 3] > 60;
      };
      for (let r = 0; r < N; r++)
        for (let c = 0; c < N; c++) {
          const q = [pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c]];
          for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
            const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            const d = Math.hypot(cx, cy) || 1;
            const samples = [[cx, cy], ...tri.map(([x, y]) => [(x + cx) / 2, (y + cy) / 2])];
            if (samples.filter(([x, y]) => solidAt(x, y)).length < 2) continue;
            const sp = U.rnd(1.5, 5.5);
            b.shards.push({
              x: b.x + cx, y: b.y + cy, cx, cy,
              tri: tri.map(([x, y]) => [x - cx, y - cy]),
              vx: (cx / d) * sp + U.rnd(-0.6, 0.6), vy: (cy / d) * sp - U.rnd(1, 3),
              rot: 0, vr: U.rnd(-0.18, 0.18),
            });
          }
        }
    }
    function drawShards() {
      const b = st.boss;
      const fade = Math.min(1, b.dying / 40);
      for (const sh of b.shards) {
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.beginPath();
        sh.tri.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.save();
        ctx.clip();
        ctx.drawImage(b.snap, -SNAP / 2 - sh.cx, -SNAP / 2 - sh.cy, SNAP, SNAP);
        ctx.restore();
        // glowing, burning edges
        ctx.strokeStyle = `rgba(255,150,60,${0.35 * fade})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }
    }

    // A black hole: a lensed violet halo, the accretion disk (its far half
    // behind the event horizon, the near half in front), a thin photon ring
    // and motes spiralling in. k (0..1) is how formed it is.
    function drawHole(x, y, r, spin, k) {
      const R = r * k;
      if (R < 0.5) return;
      ctx.save();
      ctx.translate(x, y);
      g.circle(0, 0, R * 3, g.rad(0, 0, R * 0.8, R * 3, ["rgba(190,130,255,0.55)", "rgba(110,50,230,0.22)", "rgba(60,20,160,0)"]));
      // spiral streaks of light being dragged around it
      ctx.lineCap = "round";
      for (let q = 0; q < 3; q++) {
        const a0 = -spin * 1.4 + (q * Math.PI * 2) / 3;
        ctx.strokeStyle = q % 2 ? "rgba(255,200,150,0.45)" : "rgba(210,180,255,0.55)";
        ctx.lineWidth = R * 0.14;
        ctx.beginPath();
        for (let u = 0; u <= 1; u += 0.1) {
          const a = a0 + u * 2.6, d = R * (2.7 - u * 1.3);
          u ? ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) : ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        ctx.stroke();
      }
      // matter being swallowed
      for (let q = 0; q < 7; q++) {
        const u = ((st.t * 0.02 + q / 7) % 1), a = spin * 0.6 + q * 2.4 + u * 5;
        const d = R * (2.4 - u * 1.5);
        ctx.globalAlpha = Math.min(1, u * 3) * (1 - u * 0.6);
        g.circle(Math.cos(a) * d, Math.sin(a) * d * 0.45, 1.1 + (1 - u), q % 2 ? "#ffd8a0" : "#d8b8ff");
      }
      ctx.globalAlpha = 1;
      const disk = (a0, a1) => {
        ctx.save();
        ctx.rotate(-0.35);
        ctx.scale(1, 0.32);
        for (const [w, c] of [[R * 0.9, "rgba(255,120,60,0.35)"], [R * 0.5, "rgba(255,190,110,0.85)"], [R * 0.18, "rgba(255,250,230,0.95)"]]) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.arc(0, 0, R * 1.55, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      };
      disk(Math.PI, Math.PI * 2);
      // the event horizon with its photon ring
      g.circle(0, 0, R * 1.08, "rgba(255,220,180,0.85)");
      g.circle(0, 0, R, g.rad(-R * 0.2, -R * 0.2, 0, R, ["#000000", "#05020a", "#140828"]));
      ctx.strokeStyle = "rgba(200,170,255,0.5)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.25, 0, Math.PI * 2);
      ctx.stroke();
      // the near half of the disk crosses in front of it
      ctx.save();
      ctx.rotate(-0.35);
      ctx.scale(1, 0.32);
      for (const [w, c] of [[R * 0.9, "rgba(255,110,50,0.4)"], [R * 0.5, "rgba(255,200,120,0.95)"], [R * 0.16, "rgba(255,255,240,1)"]]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.55, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    // The Kraken's meteor: first a sight on the ship's spot and the dotted
    // path it will cross, then a burning rock with a trail of fire that flies
    // past and on out of the screen.
    function drawMeteor(h) {
      const u = (h.t - h.warn) / h.fall;
      const ang = Math.atan2(PY + 50, h.tx - h.sx);
      if (h.t <= h.warn + h.fall) {
        // the sight locked on the ship's spot, closing in
        const k = Math.min(1, h.t / h.warn), blink = (h.t >> 2) % 2;
        const r = 34 - k * 10;
        ctx.save();
        ctx.translate(h.tx, PY);
        ctx.rotate(h.t * 0.04);
        g.circle(0, 0, r + 6, `rgba(255,70,40,${0.08 + 0.08 * blink})`);
        ctx.strokeStyle = `rgba(255,${blink ? 220 : 120},80,0.9)`;
        ctx.lineWidth = 2;
        for (let q = 0; q < 4; q++) {
          ctx.beginPath();
          ctx.arc(0, 0, r, q * Math.PI / 2 + 0.25, (q + 1) * Math.PI / 2 - 0.25);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(Math.cos(q * Math.PI / 2) * (r - 6), Math.sin(q * Math.PI / 2) * (r - 6));
          ctx.lineTo(Math.cos(q * Math.PI / 2) * (r + 6), Math.sin(q * Math.PI / 2) * (r + 6));
          ctx.stroke();
        }
        ctx.restore();
        // the path, dotted and faint, from where it enters the sky
        if (u <= 0) {
          ctx.save();
          ctx.setLineDash([3, 7]);
          ctx.lineDashOffset = -h.t * 1.5;
          ctx.strokeStyle = `rgba(255,150,80,${0.25 + 0.2 * k})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          const ue = (H + 60) / (PY + 50);
          ctx.moveTo(h.sx, -10);
          ctx.lineTo(U.lerp(h.sx, h.tx, ue), H + 10);
          ctx.stroke();
          ctx.restore();
          // a spark high up, where it's coming from
          const ex = U.lerp(h.sx, h.tx, 50 / (PY + 50)), ey = 2;
          g.circle(ex, ey, 6 + k * 8, g.rad(ex, ey, 0, 6 + k * 8, ["rgba(255,240,200,0.9)", "rgba(255,140,60,0.35)", "rgba(255,90,40,0)"]));
        }
      }
      if (u > 0) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(ang);
        // trail of fire behind it (along -x)
        ctx.globalCompositeOperation = "lighter";
        for (const [L, w, c0, c1] of [[150, 34, "rgba(255,90,30,0.45)", "rgba(255,40,10,0)"], [110, 20, "rgba(255,180,80,0.75)", "rgba(255,90,30,0)"], [64, 9, "rgba(255,250,220,0.95)", "rgba(255,200,120,0)"]]) {
          ctx.fillStyle = g.lin(0, 0, -L, 0, [c0, c1]);
          ctx.beginPath();
          ctx.moveTo(4, -w / 2);
          ctx.quadraticCurveTo(-L * 0.4, -w * 0.45, -L, Math.sin(st.t * 0.7 + L) * 3);
          ctx.quadraticCurveTo(-L * 0.4, w * 0.45, 4, w / 2);
          ctx.fill();
        }
        g.circle(0, 0, 34, g.rad(0, 0, 6, 34, ["rgba(255,200,120,0.6)", "rgba(255,90,30,0)"]));
        ctx.globalCompositeOperation = "source-over";
        const img = Retro.assets.get("supernova/meteorito");
        if (img) g.sprite(img, 0, 0, { rot: h.seed + h.t * 0.15 });
        else meteorRock(h.seed + h.t * 0.15);
        ctx.restore();
      }
    }
    // the rock itself while there's no painted one: craggy, lit from the fire
    // at its front (+x), with craters
    function meteorRock(rot) {
      ctx.save();
      ctx.rotate(rot);
      const n = 11, R = 17;
      ctx.beginPath();
      for (let q = 0; q < n; q++) {
        const a = (q / n) * Math.PI * 2, rr = R * (0.8 + 0.22 * Math.sin(q * 2.7 + 1.3));
        q ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = g.rad(-4, -4, 1, R * 1.3, ["#a08a7c", "#5a4640", "#241816"]);
      ctx.fill();
      ctx.strokeStyle = "#1a100e";
      ctx.lineWidth = 1;
      ctx.stroke();
      for (const [cx, cy, cr] of [[-4, 4, 4.2], [6, -4, 3], [4, 7, 2.2], [-7, -6, 2]]) {
        g.circle(cx, cy, cr, "#2e2220");
        g.circle(cx - cr * 0.3, cy - cr * 0.3, cr * 0.6, "#4a3a36");
      }
      ctx.restore();
      // molten glow on the side facing the fall
      g.circle(8, 0, 13, g.rad(11, 0, 0, 14, ["rgba(255,230,160,0.85)", "rgba(255,120,40,0.35)", "rgba(255,80,20,0)"]));
    }

    function drawHazards() {
      const b = st.boss;
      for (const h of st.hazards) {
        if (h.type === "whip") {
          const x = h.x(), y0 = h.y0();
          ctx.strokeStyle = "rgba(255,120,220,0.95)";
          ctx.lineWidth = 7;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x, y0);
          ctx.lineTo(x + Math.sin(st.t * 0.4) * 3, y0 + (h.len || 0));
          ctx.stroke();
        } else if (h.type === "meteor") {
          drawMeteor(h);
        } else if (h.type === "beam" && b) {
          const ox = b.x + b.core.ox, oy = b.y + b.core.oy;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(h.a);
          if (h.t <= h.warn) {
            ctx.globalAlpha = 0.3 + 0.4 * ((h.t >> 2) % 2);
            g.rect(0, -1, 700, 2, "#ff4a4a");
          } else {
            const w = 12 + Math.sin(st.t * 0.6) * 2;
            g.rect(0, -w, 700, w * 2, "rgba(255,60,60,0.35)");
            g.rect(0, -w / 2, 700, w, "rgba(255,160,140,0.9)");
            g.rect(0, -2, 700, 4, "#ffffff");
          }
          ctx.restore();
        }
      }
    }

    // the boss's life: a vertical bar in the free column on the left, so it
    // never covers the boss (inside the field's left edge on narrow screens)
    function drawBossBar() {
      const b = st.boss;
      if (!b || b.enterT > 100) return;
      const W = Retro.W, fx = (W - fw) / 2;
      const wide = fx >= 80;
      // in the left margin whenever there is one (clear of the D-pad below)
      const cx = fx >= 24 ? fx / 2 : fx + 12;
      const top = 74, bh = 96, bw = wide ? 16 : 10;
      if (wide) {
        const open = b.open && (st.t >> 3) % 2;
        g.text(open ? "¡NÚCLEO ABIERTO!" : tr(b.name).toLocaleUpperCase(Retro.lang() || "es"), cx, top - 14, { size: 11, align: "center", color: open ? "#7dff9a" : "#e8ecff", shadow: false });
      }
      g.rrect(cx - bw / 2 - 3, top - 3, bw + 6, bh + 6, (bw + 6) / 2, "rgba(10,8,30,0.8)");
      const k = Math.max(0, b.hp / b.maxHp);
      const col = k > 0.5 ? "#7dff9a" : k > 0.25 ? "#ffd23f" : "#ff5a78";
      // drains from the top down
      if (k > 0) g.rrect(cx - bw / 2, top + bh * (1 - k), bw, bh * k, bw / 2, col);
      if (b.open && (st.t >> 3) % 2) g.rrect(cx - bw / 2 - 3, top - 3, bw + 6, bh + 6, (bw + 6) / 2, null, "#7dff9a", 2);
    }

    // the first wave opens with a how-to-play screen; A starts the game
    st.intro = st.wave === 0 && !HC;
    if (!st.intro) newWave();
    // hardcore left mid-wave: the swarm as it was (the bugs you shot down,
    // the boss's wounds) and the power-ups you had, or had lost
    api.persist({ save: () => ({ st }), load: (s) => Object.assign(st, s.st) });

    function update(inp) {
      layout();
      st.t++;
      st.sway = Math.sin(st.t * 0.012) * Math.max(0, Math.min(70, (fw - 10 * SPACING_X) / 2 - 24));
      for (const s of stars) {
        s.y += 0.25 + s.z * 1.6;
        if (s.y > H) {
          s.y = 0;
          s.x = Math.random() * Retro.W;
        }
      }
      if (st.intro) {
        st.introT = (st.introT || 0) + 1;
        if (st.introT > 20 && (inp.pressed.a || inp.pressed.b)) {
          st.intro = false;
          api.sfx("select");
          newWave();
        }
        return;
      }
      if (st.banner > 0) st.banner--;

      // player
      const p = st.player;
      if (p.alive) {
        // the ship banks a little when it slides sideways
        const steer = (inp.held.right ? 1 : 0) - (inp.held.left ? 1 : 0);
        st.tilt = (st.tilt || 0) + (steer * 0.22 - (st.tilt || 0)) * 0.2;
        if (inp.held.left) p.x -= 3.8;
        if (inp.held.right) p.x += 3.8;
        p.x = U.clamp(p.x, 22, fw - 22);
        if (p.cool > 0) p.cool--;
        if (p.inv > 0) p.inv--;
        // one shot (or one pair, with the double) on screen at a time; the
        // rapid-fire power-up lets three of them fly at once
        const perShot = st.pow.double ? 2 : 1;
        const maxB = perShot * (st.pow.rapid ? 3 : 1);
        // the guns stay cold while the swarm is still flying into formation
        const arriving = st.bugs.some((b) => b.state === "enter");
        if (!arriving && (inp.pressed.a || (inp.held.a && p.cool === 0)) && st.bullets.length + perShot <= maxB && p.cool < 8) {
          // the double shot comes out of the wing machine guns
          if (st.pow.double) st.bullets.push({ x: p.x - 15, y: PY - 14 }, { x: p.x + 15, y: PY - 14 });
          else st.bullets.push({ x: p.x, y: st.pow.rapid && !st.pow.laser ? PY - 24 : PY - 18 });
          if (st.pow.double || st.pow.rapid) st.flash = 4;
          p.cool = st.pow.rapid ? 11 : 14;
          api.sfx(st.pow.double ? "shoot2" : "shoot");
        }
        if (!arriving && inp.pressed.b && st.pow.laser > 0 && !st.beam) {
          // a half-second blast fixed on the column where it was fired:
          // it clears that column but can't be swept across the swarm
          st.pow.laser = 0;
          st.beam = 30;
          st.beamX = p.x;
          api.sfx("beam");
        }
        // homing missile: launches by itself every 3 seconds
        if (st.pow.homing && st.bugs.length && !arriving && --st.homingT <= 0) {
          st.homingT = 180;
          // fired from the turret, along the direction it is aiming
          const a = st.turretA;
          st.missiles.push({ x: p.x + Math.cos(a) * 10, y: PY + 5 + Math.sin(a) * 10, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, t: 0, target: st.aim });
          api.sfx("rocket");
        }
      } else if (st.lives <= 0) {
        if (--p.dead === 0) {
          // in hardcore, dying ends the run for good
          if (HC) Retro.store.set(HC_SAVE, null);
          api.gameOver(st.score);
        }
      } else if (--p.dead <= 0) {
        p.alive = true;
        p.inv = 120;
        p.x = fw / 2;
      }

      // player bullets
      for (let i = st.bullets.length - 1; i >= 0; i--) {
        const bl = st.bullets[i];
        bl.y -= 8.5;
        let hit = false;
        for (let j = st.bugs.length - 1; j >= 0; j--) {
          const b = st.bugs[j];
          if (Math.abs(b.x - bl.x) < 14 && Math.abs(b.y - bl.y) < 14) {
            killBug(b, j);
            hit = true;
            break;
          }
        }
        if (!hit && st.boss && bossHit(bl.x, bl.y, 1)) hit = true;
        if (hit || bl.y < -20) st.bullets.splice(i, 1);
      }

      // homing missiles steer towards the nearest horror
      const nearest = (x, y) => {
        let best = bossTarget(), bd = best ? Math.hypot(best.x - x, best.y - y) : Infinity;
        for (const b of st.bugs) {
          const d = Math.hypot(b.x - x, b.y - y);
          if (d < bd) (bd = d), (best = b);
        }
        return best;
      };
      for (let i = st.missiles.length - 1; i >= 0; i--) {
        const m = st.missiles[i];
        m.t++;
        if (!m.target || !st.bugs.includes(m.target)) m.target = nearest(m.x, m.y);
        if (m.target) {
          const a = Math.atan2(m.target.y - m.y, m.target.x - m.x);
          const cur = Math.atan2(m.vy, m.vx);
          let da = Math.atan2(Math.sin(a - cur), Math.cos(a - cur));
          const na = cur + U.clamp(da, -0.12, 0.12);
          const sp = Math.min(6, 3 + m.t * 0.08);
          m.vx = Math.cos(na) * sp;
          m.vy = Math.sin(na) * sp;
        }
        m.x += m.vx;
        m.y += m.vy;
        if (st.t % 2 === 0) parts.burst(m.x, m.y, 1, ["#ffb04a", "#fff2a0"], { speed: 0.6, life: 14, rmin: 1, r: 2.5 });
        let hit = false;
        for (let j = st.bugs.length - 1; j >= 0; j--) {
          const b = st.bugs[j];
          if (Math.abs(b.x - m.x) < 15 && Math.abs(b.y - m.y) < 15) {
            killBug(b, j);
            // the rocket goes off with a bang
            parts.burst(m.x, m.y, 16, ["#fff2a0", "#ffb04a", "#ff5a3d"], { speed: 4, life: 30 });
            api.sfx("blast");
            hit = true;
            break;
          }
        }
        if (!hit && st.boss && bossHit(m.x, m.y, 3)) {
          parts.burst(m.x, m.y, 16, ["#fff2a0", "#ffb04a", "#ff5a3d"], { speed: 4, life: 30 });
          api.sfx("blast");
          hit = true;
        }
        if (hit || m.t > 260 || m.y < -30 || m.y > H + 30 || m.x < -30 || m.x > fw + 30) st.missiles.splice(i, 1);
      }

      // the laser beam burns everything in its column for 3 seconds
      if (st.beam > 0) {
        st.beam--;
        if (!p.alive) st.beam = 0;
        for (let j = st.bugs.length - 1; j >= 0; j--) {
          const b = st.bugs[j];
          if (b.state !== "enter" && b.y < PY && Math.abs(b.x - st.beamX) < 14) killBug(b, j);
        }
        st.ebullets = st.ebullets.filter((e) => Math.abs(e.x - st.beamX) > 10 || e.y > PY);
        const bs = st.boss;
        if (bs && !bs.dying && bs.enterT <= 0) {
          // burns through the weak points in its column, and the open core
          for (const w of bs.weak) if (w.alive && Math.abs(bs.x + w.ox - st.beamX) < w.r + 10) bossHit(bs.x + w.ox, bs.y + w.oy, 99);
          if (bs.open && Math.abs(bs.x + bs.core.ox - st.beamX) < bs.core.r + 10) bossHit(bs.x + bs.core.ox, bs.y + bs.core.oy, 0.5);
          else if (bs.open && bs.core2 && Math.abs(bs.x + bs.core2.ox - st.beamX) < bs.core2.r + 10) bossHit(bs.x + bs.core2.ox, bs.y + bs.core2.oy, 0.5);
        }
      }

      // falling power-up capsules
      for (let i = st.caps.length - 1; i >= 0; i--) {
        const cp = st.caps[i];
        cp.t++;
        cp.y += 1.1;
        cp.x += Math.sin(cp.t * 0.07) * 0.5;
        if (p.alive && Math.abs(cp.x - p.x) < 20 && Math.abs(cp.y - PY) < 18) {
          takePower(cp.kind);
          st.caps.splice(i, 1);
        } else if (cp.y > H + 20) st.caps.splice(i, 1);
      }
      if (st.shieldFx > 0) st.shieldFx--;
      if (st.flash > 0) st.flash--;
      if (st.pow.rapid && p.alive && --st.rapidT <= 0) {
        st.pow.rapid = false;
        floats.add(p.x, PY - 34, "fin de la ráfaga", "#7dff9a");
        api.sfx("wall");
      }
      // the missile turret keeps tracking the nearest horror
      if (st.pow.homing && p.alive) {
        st.aim = nearest(p.x, PY);
        if (st.aim) {
          const a = Math.atan2(st.aim.y - (PY + 5), st.aim.x - p.x);
          const d = Math.atan2(Math.sin(a - st.turretA), Math.cos(a - st.turretA));
          st.turretA += U.clamp(d, -0.15, 0.15);
        }
      } else st.aim = null;

      // bugs: faster every wave; every hardcore lap starts slow again, but
      // as fast as around wave 10 more than the one before, and goes past
      // where a normal game stops
      const lap = lapOf();
      const speedUp = Math.min((WV() - 1) * 0.45 + lap * 4, 9 + Math.min(lap, 2) * 3);
      for (let i = st.bugs.length - 1; i >= 0; i--) {
        const b = st.bugs[i];
        b.t++;
        if (b.state === "enter") {
          const k = U.clamp(b.t / (hard() ? 52 : 70), 0, 1);
          const e = 1 - Math.pow(1 - k, 3);
          if (st.entry === "arriba") {
            // straight down in columns, with a little sway
            b.x = slotX(b) + Math.sin(k * Math.PI * 2) * (1 - e) * 30;
            b.y = slotY(b) - (1 - e) * 320;
            b.rot = 0;
          } else if (st.entry === "espiral") {
            // spiral in from the screen centre
            const a = (1 - e) * Math.PI * 3 + b.col;
            const r = (1 - e) * 170;
            b.x = slotX(b) + Math.cos(a) * r;
            b.y = slotY(b) + Math.sin(a) * r * 0.7 - (1 - e) * 60;
            b.rot = (1 - e) * 4;
          } else {
            b.x = slotX(b) + (1 - e) * (b.col < 5 ? -1 : 1) * 160;
            b.y = slotY(b) - (1 - e) * 280;
            b.rot = (1 - e) * (b.col < 5 ? 2 : -2);
          }
          if (k >= 1) {
            b.state = "form";
            b.rot = 0;
          }
        } else if (b.state === "form") {
          b.x = slotX(b);
          b.y = slotY(b);
        } else if (b.state === "dive") {
          const LOOP = 40;
          if (b.t <= LOOP) {
            const th = (b.t / LOOP) * Math.PI;
            const R = 26;
            b.x = b.ox + b.dir * R * (1 - Math.cos(th));
            b.y = b.oy - R * Math.sin(th) * 1.2;
            b.rot = b.dir * (b.t / LOOP) * Math.PI * 2;
            b.vx = b.dir * 1.2;
          } else {
            const maxV = 1.7 + speedUp * 0.15;
            b.vy = Math.min(2.3 + speedUp * 0.22, b.vy + 0.12);
            if (p.alive) b.vx += Math.sign(p.x - b.x) * 0.09;
            b.vx = U.clamp(b.vx, -maxV, maxV);
            b.x += b.vx + Math.sin(b.t * 0.08) * 0.8;
            b.y += b.vy;
            b.rot = -Math.atan2(b.vx, b.vy) * 0.7;
            if (p.alive && b.shots < b.maxShots && b.y > 100 && b.y < PY - 60 && U.chance(0.025 + speedUp * 0.004)) {
              b.shots++;
              const dx = p.x - b.x, dy = PY - b.y;
              const d = Math.hypot(dx, dy);
              const sp = Math.min(hard() ? 5 : 4.2, 2.7 + speedUp * 0.2);
              st.ebullets.push({ x: b.x, y: b.y + 8, vx: (dx / d) * sp * 0.5, vy: (dy / d) * sp });
            }
            if (b.y > H + 30 && b.minion) {
              // a boss's spawn doesn't come back
              st.bugs.splice(i, 1);
              continue;
            }
            if (b.y > H + 30) {
              b.state = "return";
              b.y = -30;
              b.x = slotX(b);
            }
          }
          if (p.alive && p.inv === 0 && Math.abs(b.x - p.x) < 20 && Math.abs(b.y - PY) < 18) {
            killBug(b, i);
            hitPlayer();
            continue;
          }
        } else if (b.state === "return") {
          const tx = slotX(b), ty = slotY(b);
          const dx = tx - b.x, dy = ty - b.y;
          const d = Math.hypot(dx, dy);
          if (d < 4) {
            b.state = "form";
            b.rot = 0;
            if (fewLeft()) b.rest = st.t + (hard() ? 150 : 200);
          } else {
            b.x += (dx / d) * (hard() ? 4 : 3);
            b.y += (dy / d) * (hard() ? 4 : 3);
            b.rot *= 0.9;
          }
        }
      }

      if (st.boss) updateBoss();

      // dive scheduling
      if (st.banner < 60 && p.alive && st.bugs.length) {
        // with a few left, the clock only runs while they're all in their
        // places: after a dive comes a breather before the next one
        const few = fewLeft();
        const busy = few && st.bugs.some((b) => b.state === "dive" || b.state === "return");
        if (!busy && --st.diveTimer <= 0) {
          pickDiver();
          st.diveTimer = few
            ? Math.max(70, 120 - WV() * 2) * U.rnd(0.8, 1.2) * (hard() ? 0.8 : 1)
            : Math.max(24, 105 - WV() * 4) * U.rnd(0.6, 1.3) * (hard() ? 0.75 : 1);
        }
      }

      // enemy bullets
      for (let i = st.ebullets.length - 1; i >= 0; i--) {
        const e = st.ebullets[i];
        e.x += e.vx;
        e.y += e.vy;
        if (e.hole) {
          e.spin += 0.12;
          if (e.dropAt && e.y >= e.dropAt) e.vx = e.dropAt = 0;
          const dx = e.x - p.x, d = Math.hypot(dx, e.y - PY);
          if (p.alive && d < 130) p.x = U.clamp(p.x + Math.sign(dx) * 0.7 * (1 - d / 130), 22, fw - 22);
          st.bullets = st.bullets.filter((bl) => {
            if (Math.hypot(bl.x - e.x, bl.y - e.y) > e.r + 4) return true;
            parts.burst(bl.x, bl.y, 3, ["#c49aff", "#ffffff"], { speed: 1, life: 12 });
            return false;
          });
        }
        const er = (e.r || 0) + 10; // the shield hugs the hull: it takes only the hits that would reach the ship
        if (p.alive && p.inv === 0 && Math.abs(e.x - p.x) < er && Math.abs(e.y - PY) < er + 2) {
          hitPlayer(); // a real hit also clears the enemy bullets
          break;
        }
        if (e.y > H + 20 || e.y < -40 || e.x < -40 || e.x > fw + 40) st.ebullets.splice(i, 1);
      }

      // wave cleared
      if (!st.bugs.length && !st.boss) {
        if (st.clearT === 0) {
          st.clearT = 120;
          api.sfx("clear");
          st.banner = 110;
          st.bannerText = "¡OLEADA SUPERADA!";
          addScore(500 * st.wave);
        } else if (--st.clearT === 0) {
          if (!HC) Retro.upgrades.set("supernova", st.wave + 1, Object.fromEntries(PERM.map((k) => [k, st.pow[k]])));
          // the free version ends here
          if (api.freeStop(st.wave, st.score)) return;
          newWave();
        }
      }

      parts.update();
      floats.update();
    }

    // the ship and the pieces its power-ups add
    // roll: how far it banks (shipRoll); the live parts (flame, muzzle
    // flashes, laser glow, turret) follow the depth they sit at
    function drawShip(p, roll) {
      roll = roll || 0;
      const pw = st.pow;
      const pu = 0.5 + 0.5 * Math.sin(st.t * 0.12);
      const r = shipRoll(roll), hx = p.x + r.hull, tx = p.x + r.top;
      const fl = 6 + (Math.sin(st.t * 1.7) * 0.5 + 0.5) * 5;
      g.ellipse(hx, PY + 16 + fl / 2, 4, fl, "rgba(255,160,60,0.8)");
      g.ellipse(hx, PY + 15 + fl / 3, 2, fl / 2, "#fff3c0");
      const mods = { double: pw.double, laser: pw.laser > 0 || st.beam > 0, homing: pw.homing, rapid: pw.rapid };
      const ship = shipSprite(mods, 1, roll);
      if (mods.rapid && !mods.double && st.flash > 0) {
        g.circle(hx, PY - 26, 5, "rgba(255,230,140,0.85)");
        g.circle(hx, PY - 26, 2.5, "#ffffff");
      }
      if (mods.double && st.flash > 0)
        for (const sx of [-1, 1]) {
          const f = 1 + (sx * roll < 0 ? 1 : -1) * 0.16 * Math.abs(r.s);
          g.circle(p.x + sx * 15 * r.co * f, PY - 12, 5, "rgba(255,230,140,0.85)");
          g.circle(p.x + sx * 15 * r.co * f, PY - 12, 2.5, "#ffffff");
        }
      g.sprite(ship, p.x, PY);
      if (mods.laser) {
        // the crystal and its conduits pulse while the charge builds
        const blink = st.beam > 0 ? 1 : 0.3 + 0.7 * Math.abs(Math.sin(st.t * 0.18));
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        g.circle(hx, PY - 15.5, 4 + blink * 5, `rgba(255,40,110,${0.25 * blink})`);
        g.circle(hx, PY - 15.5, 2, `rgba(255,150,190,${blink})`);
        g.rect(hx - 4, PY - 12, 1.2, 19, `rgba(255,60,120,${0.5 * blink})`);
        g.rect(hx + 2.9, PY - 12, 1.2, 19, `rgba(255,60,120,${0.5 * blink})`);
        ctx.restore();
      }
      if (mods.homing) {
        // the turret barrel follows the target
        ctx.save();
        ctx.translate(tx, PY + 5);
        ctx.rotate(st.turretA);
        g.rrect(2, -1.5, 8, 3, 1.5, g.lin(0, -1.5, 0, 1.5, ["#ffffff", "#8a9ae8"]));
        g.rect(8.5, -1.5, 1.5, 3, "#ff5a3d");
        ctx.restore();
      }
      if (pw.shield) {
        drawHullShield(p.x, PY, mods, 1, roll);
        // shield emitters on the wing tips
        const tipX = (mods.double ? 15 : 14) * r.co;
        for (const sx of [-1, 1]) g.circle(p.x + sx * tipX, PY + 10, 3.2, `rgba(160,240,255,${0.6 + pu * 0.4})`);
      }
    }

    // the hull shield: a skin of energy that follows the ship's outline,
    // pulsing, with a band of light sweeping down it once a second
    function drawHullShield(x, y, mods, k, roll) {
      k = k || 1;
      const hs = hullShield(mods, k, roll), pu = 0.5 + 0.5 * Math.sin(st.t * 0.12), S = 64 * k;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.75 + pu * 0.25;
      g.sprite(hs.fill, x, y);
      g.sprite(hs.rim, x, y);
      const sweep = ((st.t % 60) / 60 - 0.5) * S;
      ctx.beginPath();
      ctx.rect(x - S / 2, y + sweep - 3 * k, S, 6 * k);
      ctx.clip();
      ctx.globalAlpha = 0.9;
      g.sprite(hs.rim, x, y);
      g.sprite(hs.rim, x, y);
      ctx.restore();
    }

    // The hull shield for a ship with these mods: its outline grown a few
    // pixels all round (the sprite stamped in a ring of offsets), as a soft
    // inner glow (fill) and a bright rim with an outer halo (rim); 64x64
    // k: the ship's scale (the endings' big ship)
    function hullShield(mods, k, roll) {
      k = k || 1;
      const ship = shipSprite(mods, k, roll), key = "enj-shield-" + ["double", "laser", "homing", "rapid"].map((m) => (mods[m] ? 1 : 0)).join("") + (k > 1 ? "@" + k : "") + (roll ? "r" + roll : "");
      const S = 64 * k, o = (S - 48 * k) / 2;
      // the ship's outline grown by d, in a solid colour
      const grown = (c, d, col) => {
        const t = document.createElement("canvas");
        t.width = t.height = Math.ceil(S * Retro.scale);
        const x = t.getContext("2d");
        x.scale(Retro.scale, Retro.scale);
        const n = Math.ceil(24 * k);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          x.drawImage(ship, o + Math.cos(a) * d * k, o + Math.sin(a) * d * k, 48 * k, 48 * k);
        }
        x.drawImage(ship, o, o, 48 * k, 48 * k);
        x.globalCompositeOperation = "source-in";
        x.fillStyle = col;
        x.fillRect(0, 0, S, S);
        c.drawImage(t, 0, 0, S, S);
      };
      const fill = g.cached(key + "-fill", S, S, (c) => {
        grown(c, 5, "rgba(110,215,255,0.22)");
        // brighter towards the edge: cut out a smaller copy, fainter
        c.globalCompositeOperation = "destination-out";
        grown(c, 1.5, "rgba(0,0,0,0.55)");
      });
      const rim = g.cached(key + "-rim", S, S, (c) => {
        grown(c, 7.5, "rgba(120,220,255,0.28)"); // halo
        c.globalCompositeOperation = "destination-out";
        grown(c, 5.6, "#000");
        c.globalCompositeOperation = "source-over";
        grown(c, 5.6, "rgba(215,250,255,0.95)"); // the rim itself
        c.globalCompositeOperation = "destination-out";
        grown(c, 4.3, "#000");
      });
      return { fill, rim };
    }

    function draw() {
      const W = Retro.W;
      const fx = (W - fw) / 2;
      const bb = st.boss;
      if (bb && bb.dying && bb.dying <= bb.shatterAt && !bb.shards) shatterBoss(fx);
      // background
      // the illustrated sky of this group of five waves (web/assets/supernova),
      // drifting slowly; the code-drawn nebulae while it isn't loaded
      const skyN = (Math.floor(Math.max(0, st.wave - 1) / 5) % 4) + 1;
      const sky = Retro.assets.get("supernova/cielo" + skyN);
      if (sky) {
        const k = Math.max((W + 40) / 640, H / 360);
        const img = g.cached(`svg:supernova/cielo${skyN}-${Math.round(W)}`, W + 40, H, (c) => c.drawImage(sky, (W + 40 - 640 * k) / 2, (H - 360 * k) / 2, 640 * k, 360 * k));
        ctx.drawImage(img, -20 + Math.sin(st.t * 0.002) * 20, 0, W + 40, H);
      } else {
      g.rect(0, 0, W, H, g.lin(0, 0, 0, H, ["#060920", "#120b34", "#241046"]));
      const nx = W * 0.3 + Math.sin(st.t * 0.002) * 40;
      g.circle(nx, 120, 220, g.rad(nx, 120, 10, 220, ["rgba(120,60,220,0.22)", "rgba(120,60,220,0)"]));
      const nx2 = W * 0.75 + Math.cos(st.t * 0.0015) * 40;
      g.circle(nx2, 260, 200, g.rad(nx2, 260, 10, 200, ["rgba(30,140,220,0.18)", "rgba(30,140,220,0)"]));
      // a sickly green rift in the sky
      const nx3 = W * 0.55 + Math.sin(st.t * 0.001 + 2) * 60;
      g.circle(nx3, 60, 170, g.rad(nx3, 60, 10, 170, ["rgba(90,255,150,0.12)", "rgba(90,255,150,0)"]));
      }
      for (const s of stars) {
        if (s.x > W) continue;
        ctx.globalAlpha = 0.35 + s.z * 0.65 * (0.75 + 0.25 * Math.sin(st.t * 0.1 + s.x));
        g.circle(s.x, s.y, 0.6 + s.z * 1.4, s.c);
      }
      ctx.globalAlpha = 1;
      // the play area shrinks to fit between the on-screen controls
      const k = g.fieldK(fw + 8);
      ctx.save();
      g.zoom(k);
      if (fx > 4) {
        g.rect(fx - 2, 0, 2, H, "rgba(140,160,255,0.12)");
        g.rect(fx + fw, 0, 2, H, "rgba(140,160,255,0.12)");
      }

      ctx.save();
      ctx.translate(fx, 0);
      const p = st.player;
      // bugs
      const flap = (st.t >> 3) % 2;
      for (const b of st.bugs) {
        if (b.state === "held") continue;
        const img = bugSprite(b.type, b.state === "form" ? flap : (st.t >> 2) % 2);
        g.sprite(img, b.x, b.y, b.rot ? { rot: b.rot } : null);
      }
      // bullets
      for (const bl of st.bullets) {
        g.rrect(bl.x - 4, bl.y - 11, 8, 22, 4, "rgba(120,230,255,0.25)");
        g.rrect(bl.x - 1.8, bl.y - 8, 3.6, 16, 2, "#e8fdff");
      }
      if (st.boss) st.boss.shards ? drawShards() : drawBoss();
      // spawn held on the Elder One's tentacles shows in front of it
      for (const b of st.bugs) if (b.state === "held") g.sprite(bugSprite(b.type, (st.t >> 2) % 2), b.x, b.y);
      // black holes forming on the Kraken's tentacle tips
      if (st.boss && st.boss.atk && st.boss.atk.name === "holes" && st.boss.atk.t < HOLE_THROW && !st.boss.shards) {
        const b = st.boss, k = Math.min(1, b.atk.t / HOLE_GROW);
        b.weak.forEach((w, i) => drawHole(b.x + w.ox, b.y + w.oy + 6, HOLE_R, st.t * 0.12 + i, 0.15 + 0.85 * k));
      }
      drawHazards();
      for (const e of st.ebullets) {
        if (e.hole) {
          drawHole(e.x, e.y, e.r, e.spin, 1);
          continue;
        }
        // red, so they never get mixed up with the stars drifting down
        g.circle(e.x, e.y, 7.5, "rgba(255,50,60,0.3)");
        g.circle(e.x, e.y, 4, g.rad(e.x - 1, e.y - 1, 0.5, 4.5, ["#ffd0d0", "#ff3a3a", "#8a0a1e"]));
      }
      for (const m of st.missiles) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(Math.atan2(m.vy, m.vx) + Math.PI / 2);
        g.rrect(-2.5, -7, 5, 12, 2.5, "#ffe8c0");
        g.circle(0, -6, 2.5, "#ff5a3d");
        ctx.restore();
      }
      if (st.aim && st.pow.homing && p.alive) {
        // closes in and blinks during the last second before launch
        const k = U.clamp(st.homingT / 60, 0, 1);
        const r = 13 + k * 8;
        if (!(k < 1 && (st.t >> 2) % 2)) {
          ctx.strokeStyle = "#ff9a3d";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(st.aim.x, st.aim.y, r, 0, Math.PI * 2);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            ctx.moveTo(st.aim.x + dx * (r - 4), st.aim.y + dy * (r - 4));
            ctx.lineTo(st.aim.x + dx * (r + 4), st.aim.y + dy * (r + 4));
          }
          ctx.stroke();
        }
      }
      for (const cp of st.caps) g.sprite(capsuleSprite(cp.kind), cp.x, cp.y, { sx: 1 + Math.sin(cp.t * 0.15) * 0.06, sy: 1 + Math.sin(cp.t * 0.15) * 0.06 });
      if (st.beam > 0 && p.alive) {
        const wob = 1 + Math.sin(st.t * 0.6) * 0.15;
        const fade = Math.min(1, st.beam / 8);
        ctx.globalAlpha = fade;
        const bx = st.beamX, top = PY - 16; // from where the emitter crystal was when it fired
        g.rect(bx - 13 * wob, 0, 26 * wob, top, g.lin(bx - 13, 0, bx + 13, 0, ["rgba(255,60,140,0)", "rgba(255,60,140,0.5)", "rgba(255,60,140,0)"]));
        g.rect(bx - 5 * wob, 0, 10 * wob, top, "rgba(255,150,200,0.85)");
        g.rect(bx - 2, 0, 4, top, "#ffffff");
        g.circle(bx, top, 10 * wob, "rgba(255,200,230,0.8)");
        ctx.globalAlpha = 1;
      }
      // player: it banks towards the side it moves to, turning about its
      // long axis (the banked frames of shipSprite)
      if (p.alive && !(p.inv > 0 && (st.t >> 2) % 2)) drawShip(p, Math.round(U.clamp((st.tilt || 0) / 0.22, -1, 1) * ROLLS));
      if (st.shieldFx > 0) {
        // the burst ring when the shield gives way
        const k = 1 - st.shieldFx / 24;
        ctx.globalAlpha = 1 - k;
        g.circle(p.x, PY, 20 + k * 75, null, "#b8f0ff", 3);
        // the hull shield bursts outwards
        const hs = hullShield({ double: st.pow.double, laser: st.pow.laser > 0, homing: st.pow.homing, rapid: st.pow.rapid });
        ctx.globalAlpha = (1 - k) * 0.9;
        g.sprite(hs.rim, p.x, PY, { sx: 1 + k * 0.8, sy: 1 + k * 0.8 });
        ctx.globalAlpha = 1;
      }
      parts.draw();
      floats.draw();
      ctx.restore();
      ctx.restore();

      // HUD
      g.topHud([
        ["PUNTOS", String(st.score)],
        HC ? ["HARDCORE", "x" + mult(), "#ff6a7a"] : ["RÉCORD", String(Math.max(api.hiscore, st.score)), "#ffd84a"],
        ["OLEADA", String(st.wave), "#b06cff"],
        ["VIDAS", String(Math.max(0, st.lives)), "#ff7a90"],
      ]);
      drawBossBar();
      drawPowers(W / 2 - (W / 2 - fx) * k, fw * k);
      if (st.banner > 0) g.banner(st.bannerText, st.clearT ? null : st.bannerSub, 110 - st.banner);
      if (st.intro) drawIntro();
    }

    // Active power-ups, in a column on the right-hand side (fx, fw: the play
    // area as shown), closer together if they'd reach the A/B buttons
    function drawPowers(fx, fw) {
      const W = Retro.W;
      const side = W - fx - fw;
      const c = Retro.controlsBox();
      const step = c ? U.clamp((c.abTop - 20 - 72) / 4, 30, 36) : 36;
      const wide = side >= 120;
      const cx = wide ? fx + fw + side / 2 : fx + fw - 22;
      let y = 72;
      const names = { shield: "Escudo", rapid: "Ráfaga", double: "Doble", homing: "Misil", laser: "Láser" };
      for (const k of ["shield", "rapid", "double", "homing", "laser"]) {
        const on = k === "laser" ? st.pow.laser > 0 : st.pow[k];
        if (!on) continue;
        const ix = wide ? cx - 34 : cx;
        if (wide) g.rrect(ix - 17, y - 15, 104, 30, 15, "rgba(12,14,38,0.7)", POWERS[k].col, 1.5);
        g.circle(ix, y, 13, POWERS[k].col);
        powerIcon(ctx, k, ix, y, 1);
        if (k === "rapid") {
          // ring and seconds left
          const left = Math.max(0, st.rapidT || 0) / RAPID_TIME;
          ctx.strokeStyle = left < 0.2 && (st.t >> 3) % 2 ? "#ff7a90" : "#ffffff";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ix, y, 16, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
          ctx.stroke();
        }
        if (k === "homing") {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ix, y, 16, -Math.PI / 2, -Math.PI / 2 + (1 - Math.max(0, st.homingT) / 180) * Math.PI * 2);
          ctx.stroke();
        }
        if (wide) {
          g.text(names[k], ix + 20, k === "laser" || k === "rapid" ? y - 6 : y, { size: 14, color: "#ffffff", shadow: false });
          if (k === "laser" && (st.t >> 4) % 2 === 0) g.text("B ¡listo!", ix + 20, y + 8, { size: 10, weight: 600, color: "#ffd0e4", shadow: false });
          if (k === "rapid") g.text(tr("quedan {n} s", { n: Math.ceil(Math.max(0, st.rapidT || 0) / 60) }), ix + 20, y + 8, { size: 10, weight: 600, color: "#c8ffd4", shadow: false });
        }
        y += step;
      }
    }

    // The end of the run (the engine's ending screen), in the sky of the
    // wave it ended on: the ship on the left; on the right, the horrors that
    // won, or that flee from it (from the supernova's nebula when won)
    function ending(kind, t, lay) {
      const W = lay.W, H = lay.H, f = (t >> 4) % 2;
      paintSky(kind === "win" ? 4 : (Math.floor(Math.max(0, st.wave - 1) / 5) % 4) + 1, W, t);
      const s = U.clamp(lay.side / 110, 0.6, 1.6);
      // won: the supernova's nebula still glows behind the fleeing horrors
      if (kind === "win") nebula(lay.rx, H * 0.3, Math.max(90, lay.side * 0.9), t, 1, 0.75);
      const k = Math.round(s * 5) / 2; // about 2.5x
      const by = H * 0.58;
      if (kind === "sad") {
        // the wreck drifts and turns, smoking, throwing sparks
        const x = lay.lx + Math.sin(t * 0.01) * 8, y = by + Math.sin(t * 0.017) * 10;
        for (let i = 0; i < 6; i++) {
          const u = ((t * 0.006 + i / 6) % 1);
          ctx.globalAlpha = 0.45 * (1 - u);
          g.circle(x - 14 * s + u * 30 * s, y - u * 90 * s, (6 + u * 18) * s, "#3a3442");
        }
        ctx.globalAlpha = 1;
        g.sprite(shipSprite({ broken: true }, k), x, y, { rot: 0.5 + t * 0.004 });
        if (t % 23 < 3) g.circle(x + 10 * s, y + 6 * s, 3 * s, "#ffd27a");
        // the horrors, big and looming
        g.sprite(bugSprite(0, f, k), lay.rx, by - 50 * s, { alpha: 0.9 });
        g.sprite(bugSprite(2, 1 - f, k), lay.rx - 30 * s, by + 40 * s, { alpha: 0.75 });
      } else {
        // the ship on a golden (or rainbow) trail
        const x = lay.lx, y = by + Math.sin(t * 0.05) * 8;
        const col = kind === "win" ? ["rgba(255,255,255,0.9)", "rgba(255,106,216,0.5)", "rgba(106,216,255,0)"] : ["rgba(255,250,210,0.9)", "rgba(255,210,60,0.5)", "rgba(255,160,40,0)"];
        ctx.fillStyle = g.lin(0, y, 0, y + 150 * s, col);
        ctx.beginPath();
        ctx.moveTo(x - 9 * s, y + 18 * s);
        ctx.lineTo(x + 9 * s, y + 18 * s);
        ctx.lineTo(x + 3 * s, H + 10);
        ctx.lineTo(x - 3 * s, H + 10);
        ctx.fill();
        // fully upgraded: every weapon built into the hull
        g.sprite(shipSprite({ double: true, laser: true, homing: true, rapid: true }, k), x, y);
        drawHullShield(x, y, { double: true, laser: true, homing: true, rapid: true }, k);
        if (kind === "record") {
          // the horrors it took down: dead, eyes crossed out, tumbling over
          // and drifting slowly in space
          for (const [i, dx, dy, rot] of [[1, -34, -70, 2.3], [2, 26, -10, -1.4], [3, -20, 56, 1.7]]) {
            const w = Math.sin(t * 0.02 + i * 2);
            g.sprite(bugSprite(i, 0, k, true), lay.rx + dx * s + w * 4 * s, by + dy * s + Math.cos(t * 0.017 + i) * 5 * s, { rot: rot + w * 0.12 });
          }
          return;
        }
        // the horrors scatter away from it, smaller and fading
        for (let i = 0; i < 3; i++) {
          const u = ((t * 0.004 + i / 3) % 1);
          ctx.globalAlpha = 1 - u;
          g.sprite(bugSprite(i + 1, f, k), lay.rx + (i - 1) * 30 * s + u * 40 * s * (i - 1), by - 60 * s + i * 50 * s - u * 60 * s, { sx: 1 - u * 0.5, sy: 1 - u * 0.5 });
        }
        ctx.globalAlpha = 1;
      }
    }

    // ------------------------------------------------------------ the victory
    // The illustrated sky n stretched over the whole screen, drifting slowly
    function paintSky(n, W, t) {
      const sky = Retro.assets.get("supernova/cielo" + n);
      if (sky) {
        const k = Math.max((W + 40) / 640, H / 360);
        const img = g.cached(`svg:supernova/cielo${n}-${Math.round(W)}`, W + 40, H, (c) => c.drawImage(sky, (W + 40 - 640 * k) / 2, (H - 360 * k) / 2, 640 * k, 360 * k));
        ctx.drawImage(img, -20 + Math.sin(t * 0.002) * 20, 0, W + 40, H);
      } else g.rect(-20, 0, W + 40, H, g.lin(0, 0, 0, H, ["#060920", "#120b34", "#241046"]));
    }

    // What the supernova leaves: three rings of glowing gas (pink, cyan and
    // gold) turning slowly round a pulsar. R: the outer ring's radius, e: how
    // far they spread (0..1), a: how bright
    const GAS = [[0.42, "255,106,216", 0.3], [0.68, "106,216,255", -0.4], [1, "255,196,90", 0.15]];
    function nebula(x, y, R, t, e, a) {
      if (e <= 0 || a <= 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalCompositeOperation = "lighter";
      GAS.forEach(([q, col, tilt], i) => {
        const r = R * q * e;
        ctx.save();
        ctx.rotate(tilt + t * 0.0015 * (i % 2 ? -1 : 1));
        ctx.scale(1, 0.56);
        ctx.fillStyle = g.rad(0, 0, r * 0.62, r * 1.12, [`rgba(${col},0)`, `rgba(${col},${0.5 * a})`, `rgba(${col},${0.18 * a})`, `rgba(${col},0)`]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
        ctx.fill();
        // knots of brighter gas along the ring
        for (let k = 0; k < 7; k++) {
          const b = seeded(i * 11 + k) * Math.PI * 2 + t * 0.002;
          g.circle(Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9, r * 0.16, g.rad(Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9, 0, r * 0.16, [`rgba(${col},${0.22 * a})`, `rgba(${col},0)`]));
        }
        ctx.restore();
      });
      // the pulsar: a white-blue core with a turning cross of light
      const p = 0.75 + 0.25 * Math.sin(t * 0.21);
      const s = Math.max(4, R * 0.05) * e;
      g.circle(0, 0, s * 4, g.rad(0, 0, 0, s * 4, [`rgba(200,235,255,${0.5 * a * p})`, "rgba(120,180,255,0)"]));
      ctx.rotate(t * 0.01);
      for (const [l, w] of [[s * 7 * p, s * 0.32], [s * 4 * p, s * 0.22]]) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = `rgba(235,248,255,${0.8 * a})`;
        ctx.beginPath();
        ctx.moveTo(-l, 0);
        ctx.lineTo(0, -w);
        ctx.lineTo(l, 0);
        ctx.lineTo(0, w);
        ctx.moveTo(0, -l);
        ctx.lineTo(w, 0);
        ctx.lineTo(0, l);
        ctx.lineTo(-w, 0);
        ctx.fill();
      }
      g.circle(0, 0, s, "#ffffff");
      ctx.restore();
    }

    // A planet, lit from the top left: 0 a ringed gas giant, 1 an ocean world
    // with continents and clouds, 2 a cratered red moon
    function planetSprite(kind, r) {
      const R = Math.round(r);
      const w = kind === 0 ? R * 2.8 : R * 2.5, h = R * 2.5;
      return g.cached(`enj-planet${kind}@${R}`, w, h, (c) => {
        const cx = w / 2, cy = h / 2;
        const ring = (front) => {
          c.save();
          c.translate(cx, cy);
          c.rotate(-0.32);
          c.scale(1, 0.26);
          c.beginPath();
          if (front) c.rect(-R * 1.4, 0, R * 2.8, R * 1.4);
          else c.rect(-R * 1.4, -R * 1.4, R * 2.8, R * 1.4);
          c.clip();
          for (const [rr, lw, col] of [[R * 1.32, R * 0.12, "rgba(150,110,70,0.75)"], [R * 1.18, R * 0.14, "rgba(240,210,160,0.85)"], [R * 1.05, R * 0.05, "rgba(200,160,110,0.6)"]]) {
            c.strokeStyle = col;
            c.lineWidth = lw;
            c.beginPath();
            c.arc(0, 0, rr, 0, Math.PI * 2);
            c.stroke();
          }
          c.restore();
        };
        if (kind === 0) ring(false);
        const BODY = [
          ["#fff0d0", "#e8a85a", "#8a4a22", "#3a1a0a"],
          ["#e8fbff", "#4ab0e8", "#1a4aa0", "#0a1440"],
          ["#ffe0d0", "#d06a4a", "#7a2a1a", "#2a0a08"],
        ][kind];
        const EDGE = ["#5a2a10", "#0a2060", "#4a1408"][kind];
        c.save();
        c.beginPath();
        c.arc(cx, cy, R, 0, Math.PI * 2);
        c.clip();
        c.fillStyle = g.rad(cx - R * 0.4, cy - R * 0.45, R * 0.1, R * 1.6, BODY, c);
        c.fillRect(0, 0, w, h);
        if (kind === 0) {
          // storm bands and a great red spot
          for (let i = 0; i < 7; i++) {
            const y = cy - R + (i + 0.5) * (R * 2 / 7) + Math.sin(i * 2.1) * 2;
            c.strokeStyle = i % 2 ? "rgba(120,60,20,0.35)" : "rgba(255,230,190,0.3)";
            c.lineWidth = R * (0.1 + (i % 3) * 0.05);
            c.beginPath();
            c.moveTo(cx - R, y);
            c.bezierCurveTo(cx - R * 0.3, y - R * 0.08, cx + R * 0.3, y + R * 0.08, cx + R, y);
            c.stroke();
          }
          g.ellipse(cx + R * 0.28, cy + R * 0.3, R * 0.2, R * 0.1, "rgba(190,70,40,0.75)", c);
          g.ellipse(cx + R * 0.25, cy + R * 0.28, R * 0.1, R * 0.045, "rgba(255,170,120,0.6)", c);
        } else if (kind === 1) {
          // continents with green lowlands and sandy coasts, then clouds
          for (let i = 0; i < 5; i++) {
            const x = cx + (seeded(300 + i) - 0.5) * R * 1.6, y = cy + (seeded(320 + i) - 0.5) * R * 1.5, s = R * (0.25 + seeded(340 + i) * 0.3);
            c.fillStyle = "#d8c27a";
            // a smooth coast through jittered points (curves between midpoints)
            const pts = [];
            for (let k = 0; k < 12; k++) {
              const a = (k / 12) * Math.PI * 2, rr = s * (0.65 + seeded(360 + i * 12 + k) * 0.6);
              pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8]);
            }
            c.beginPath();
            pts.forEach((p, k) => {
              const n = pts[(k + 1) % 12], mx = (p[0] + n[0]) / 2, my = (p[1] + n[1]) / 2;
              k ? c.quadraticCurveTo(p[0], p[1], mx, my) : c.moveTo(mx, my);
            });
            c.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
            c.closePath();
            c.fill();
            c.save();
            c.translate(x, y);
            c.scale(0.8, 0.8);
            c.translate(-x, -y);
            c.fillStyle = g.lin(x, y - s, x, y + s, ["#7ad06a", "#2a8a3a", "#1a5a2a"], c);
            c.fill();
            c.restore();
          }
          c.strokeStyle = "rgba(255,255,255,0.7)";
          c.lineCap = "round";
          for (let i = 0; i < 6; i++) {
            const y = cy - R * 0.8 + i * R * 0.32, x = cx + (seeded(400 + i) - 0.5) * R;
            c.lineWidth = R * 0.07;
            c.beginPath();
            c.moveTo(x - R * 0.4, y);
            c.quadraticCurveTo(x, y - R * 0.12, x + R * 0.45, y + R * 0.02);
            c.stroke();
          }
        } else {
          // craters: a dark bowl with a lit lower rim
          for (let i = 0; i < 7; i++) {
            const x = cx + (seeded(500 + i) - 0.5) * R * 1.5, y = cy + (seeded(520 + i) - 0.5) * R * 1.5, s = R * (0.1 + seeded(540 + i) * 0.16);
            g.circle(x, y, s, "rgba(80,20,10,0.55)", null, 0, c);
            c.strokeStyle = "rgba(255,190,160,0.45)";
            c.lineWidth = s * 0.3;
            c.beginPath();
            c.arc(x, y, s, 0.2, Math.PI - 0.2);
            c.stroke();
          }
        }
        // the night side, then the rim light of the nebula
        c.fillStyle = g.rad(cx - R * 0.55, cy - R * 0.6, R * 0.9, R * 2.1, ["rgba(0,0,10,0)", "rgba(4,4,20,0.55)", "rgba(4,4,20,0.9)"], c);
        c.fillRect(0, 0, w, h);
        c.restore();
        c.strokeStyle = "rgba(255,150,230,0.55)";
        c.lineWidth = R * 0.06;
        c.beginPath();
        c.arc(cx, cy, R - R * 0.03, 0.2, 1.9);
        c.stroke();
        g.circle(cx, cy, R, null, EDGE, Math.max(1, R * 0.04), c);
        // an atmosphere on the lit side and a soft gleam
        if (kind === 1) g.circle(cx, cy, R * 1.12, g.rad(cx, cy, R * 0.95, R * 1.12, ["rgba(140,220,255,0.55)", "rgba(140,220,255,0)"], c), null, 0, c);
        c.save();
        c.translate(cx - R * 0.42, cy - R * 0.5);
        c.rotate(-0.7);
        g.ellipse(0, 0, R * 0.3, R * 0.12, "rgba(255,255,255,0.35)", c);
        c.restore();
        if (kind === 0) ring(true);
      });
    }

    // The won game's full screen (the engine's ending, part 1): the Elder One
    // cracks with light and bursts into a supernova; the flash and the shock
    // wave light the stars and the planets back up and send the small horrors
    // fleeing into stardust, the gas stays on as a nebula, the ship flies in
    // through the wave on a rainbow trail and rolls, and a squadron of allies
    // crosses waving its wings. t: the engine's clock (frames)
    const V = { boom: 56, wave: 11, shipIn: 62, shipAt: 126, squad: 128 };
    const FULL = { double: true, laser: true, homing: true, rapid: true };
    const RAINBOW = ["#ff4a6a", "#ffa03a", "#ffe14a", "#6aff8a", "#6ad8ff", "#b07aff"];
    let elder = null;
    function victory(t, lay) {
      const W = lay.W, u = t - V.boom;
      const cx = W / 2, cy = H * 0.27, bs = U.clamp(W / 820, 0.62, 0.85);
      const reach = u > 0 ? u * V.wave : -1; // how far the shock wave went
      const hitAt = (d) => V.boom + d / V.wave; // when it reaches a distance
      const after = (d) => t - hitAt(d);
      const shake = u < 0 ? Math.pow(Math.max(0, t - 10) / (V.boom - 10), 2) * 3 : Math.max(0, 1 - u / 40) * 9;
      ctx.save();
      if (shake > 0.2) ctx.translate(Math.sin(t * 1.7) * shake, Math.cos(t * 2.3) * shake * 0.7);
      paintSky(4, W, t);
      // the dead galaxy: darker until the light comes back
      const gl = U.clamp(u / 70, 0, 1);
      g.rect(-20, 0, W + 40, H, `rgba(2,2,10,${0.62 * (1 - gl)})`);
      // the stars switch on as the wave reaches them
      for (let i = 0; i < 80; i++) {
        const x = seeded(700 + i) * W, y = seeded(800 + i) * H, a = after(Math.hypot(x - cx, y - cy));
        const big = i % 9 === 0;
        if (a < 0) {
          g.circle(x, y, 0.8, "rgba(200,210,255,0.18)");
          continue;
        }
        const pop = Math.max(0, 1 - a / 14);
        const tw = 0.55 + 0.45 * Math.sin(t * 0.08 + i * 1.7);
        g.circle(x, y, (big ? 1.6 : 1) + pop * 2.5, `rgba(255,255,255,${Math.min(1, tw + pop)})`);
        if (big || pop > 0) {
          const l = (big ? 6 : 3) * tw + pop * 8;
          ctx.fillStyle = `rgba(220,235,255,${0.6 * tw + pop * 0.4})`;
          ctx.fillRect(x - l, y - 0.5, l * 2, 1);
          ctx.fillRect(x - 0.5, y - l, 1, l * 2);
        }
      }
      // the nebula the explosion leaves
      if (u > 0) nebula(cx, cy, Math.max(W, H * 1.6) * 0.42, t, 1 - Math.pow(1 - Math.min(1, u / 100), 3), 1 - 0.35 * Math.min(1, u / 140));
      // the planets light up again, each with a ring of light as it does
      const PL = [[0, W * 0.11, H * 0.36, 30], [1, W * 0.89, H * 0.6, 36], [2, W * 0.8, H * 0.13, 13]];
      for (const [kind, x, y, r] of PL) {
        const a = after(Math.hypot(x - cx, y - cy)), lit = U.clamp(a / 36, 0, 1);
        const img = planetSprite(kind, r);
        g.sprite(img, x, y + Math.sin(t * 0.01 + kind) * 3);
        if (lit < 1) g.circle(x, y + Math.sin(t * 0.01 + kind) * 3, r + 1, `rgba(4,4,16,${0.88 * (1 - lit)})`);
        if (a > 0 && a < 40) g.circle(x, y, r + a * 1.2, null, `rgba(255,240,200,${0.6 * (1 - a / 40)})`, 3);
      }
      // the small horrors: they cower, then flee from the wave and fall apart
      // into stardust
      const fr = (t >> 3) % 2;
      for (let i = 0; i < 8; i++) {
        const type = 1 + (i % 3), ang = seeded(900 + i) * Math.PI * 2;
        const d0 = W * (0.2 + seeded(920 + i) * 0.22);
        const dirx = Math.cos(ang), diry = Math.sin(ang) * 0.6;
        const a = after(d0), col = TYPES[type].body;
        const pos = (q) => {
          const d = d0 + (q > 0 ? q * 2.4 + q * q * 0.04 : 0);
          return [cx + dirx * d, cy + diry * d + (q > 0 ? -q * 0.3 : 0)];
        };
        if (a < 46) {
          const [x, y] = pos(a);
          const q = Math.max(0, a) / 46;
          const tremble = a < 0 ? Math.sin(t * 0.9 + i) * 1.2 : 0;
          g.sprite(bugSprite(type, fr), x + tremble, y, { alpha: 1 - q, sx: (1 - q * 0.6) * 0.8, sy: (1 - q * 0.6) * 0.8, rot: (dirx < 0 ? -1 : 1) * q * 2 });
        }
        // the stardust: a cloud of twinkling sparks of its colour, left
        // along the way and spreading as it dims
        if (a > 0)
          for (let j = 0; j < 12; j++) {
            const q = a - j * 3.5;
            if (q < 0 || q > 70) continue;
            const [x, y] = pos(a - j * 3.5);
            const al = 1 - q / 70, sp = 6 + q * 0.5;
            const dx = (seeded(i * 31 + j) - 0.5) * sp, dy = (seeded(i * 37 + j) - 0.5) * sp - q * 0.25;
            const tw = 0.5 + 0.5 * Math.sin(t * 0.4 + j * 2.3 + i);
            const l = (1.5 + 3 * tw) * al;
            ctx.fillStyle = j % 3 ? `${col}${Math.round(al * 220).toString(16).padStart(2, "0")}` : `rgba(255,255,255,${al})`;
            ctx.fillRect(x + dx - l, y + dy - 0.6, l * 2, 1.2);
            ctx.fillRect(x + dx - 0.6, y + dy - l, 1.2, l * 2);
          }
        ctx.globalAlpha = 1;
      }
      // the Elder One cracking with light, until it bursts
      if (u < 0) {
        const e = U.clamp((t - 6) / (V.boom - 6), 0, 1);
        if (!elder) {
          const D = BOSSES.primigenio;
          elder = { kind: "primigenio", x: 0, y: 0, alpha: 1, dying: 0, open: 0, atk: null, hurt: 0, body: D.body, core: { ox: 0, oy: 0, r: 18 },
            weak: D.weak.map(([ox, oy, r, w]) => ({ ox, oy, r, hp: w, max: w, alive: true, flash: 0 })) };
        }
        for (const w of elder.weak) w.hp = w.max * (1 - e * 0.9);
        const keep = [st.boss, st.t];
        st.boss = elder;
        st.t = t;
        ctx.save();
        ctx.translate(cx, cy + Math.sin(t * 0.05) * 3);
        ctx.scale(bs, bs);
        drawBoss();
        // the cracks of light spread from the eye
        ctx.globalCompositeOperation = "lighter";
        g.circle(0, 0, 60 + e * 50, g.rad(0, 0, 0, 60 + e * 50, [`rgba(255,250,220,${0.7 * e * e})`, `rgba(255,200,120,${0.3 * e})`, "rgba(255,160,80,0)"]));
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 0; i < 10; i++) {
          const ci = U.clamp((e - i * 0.05) / 0.55, 0, 1);
          if (ci <= 0) continue;
          const a0 = (i / 10) * Math.PI * 2 + seeded(1000 + i);
          const pts = [[0, 0]];
          for (let k = 1; k <= 6; k++) {
            const rr = k * 16 * ci, a = a0 + (seeded(1010 + i * 7 + k) - 0.5) * 0.7;
            pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
          }
          for (const [lw, col] of [[7, `rgba(255,200,120,${0.35 * ci})`], [2.2, `rgba(255,255,240,${0.6 + 0.4 * ci})`]]) {
            ctx.strokeStyle = col;
            ctx.lineWidth = lw;
            ctx.beginPath();
            pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.stroke();
          }
        }
        if (e > 0.75) g.circle(0, 0, 110, `rgba(255,255,255,${(e - 0.75) * 2})`);
        ctx.restore();
        [st.boss, st.t] = keep;
      } else {
        // chunks of its flesh flying out, burning, on trails of fire
        ctx.save();
        ctx.translate(cx, cy);
        const dist = (sp, q) => sp * 40 * (1 - Math.exp(-q / 40));
        for (let i = 0; i < 18; i++) {
          const al = 1 - u / 80;
          if (al <= 0) break;
          const a = seeded(1100 + i) * Math.PI * 2, sp = 3 + seeded(1120 + i) * 6, d = dist(sp, u), d0 = dist(sp, Math.max(0, u - 8));
          const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8, s = (5 + seeded(1140 + i) * 8) * bs;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = al;
          ctx.strokeStyle = g.lin(Math.cos(a) * d0, Math.sin(a) * d0 * 0.8, x, y, ["rgba(255,90,30,0)", "rgba(255,200,90,0.85)"]);
          ctx.lineWidth = s * 0.9;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0 * 0.8);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.restore();
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(u * (seeded(1160 + i) - 0.5) * 0.3);
          ctx.globalAlpha = al;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const b = (k / 6) * Math.PI * 2, rr = s * (0.6 + seeded(1180 + i * 6 + k) * 0.5);
            k ? ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr) : ctx.moveTo(Math.cos(b) * rr, Math.sin(b) * rr);
          }
          ctx.closePath();
          ctx.fillStyle = g.rad(-s * 0.3, -s * 0.35, 0, s * 1.2, i % 3 ? ["#b4ffc8", "#3a9a5a", "#0e3a22"] : ["#fff2a0", "#ffb01a", "#7a2a00"]);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,170,80,${0.9 * al})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
        // the blast's heart and the shock wave
        ctx.globalCompositeOperation = "lighter";
        const ha = Math.max(0, 1 - u / 70);
        if (ha > 0) g.circle(0, 0, 60 + u * 4, g.rad(0, 0, 0, 60 + u * 4, [`rgba(255,255,255,${ha})`, `rgba(255,220,150,${0.6 * ha})`, `rgba(255,106,216,${0.25 * ha})`, "rgba(0,0,0,0)"]));
        const far = Math.hypot(W, H);
        if (reach < far) {
          const wa = 1 - reach / far;
          g.circle(0, 0, reach, null, `rgba(170,230,255,${0.35 * wa})`, 18);
          g.circle(0, 0, reach, null, `rgba(255,255,255,${0.8 * wa})`, 3);
          g.circle(0, 0, reach * 0.94, null, `rgba(255,150,230,${0.3 * wa})`, 6);
        }
        ctx.restore();
      }
      // the allied squadron crosses in a V, waving its wings
      const sq = (t - V.squad) % 330;
      if (t >= V.squad && sq < 260) {
        const x0 = -80 + (sq / 230) * (W + 160), y0 = H * 0.13;
        const ally = shipSprite({ double: true });
        for (const [dx, dy] of [[0, 0], [-30, -16], [-30, 16], [-60, -32], [-60, 32]]) {
          const x = x0 + dx, y = y0 + dy + Math.sin(t * 0.06 + dx) * 2;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          g.ellipse(x - 17, y, 6, 2.2, "rgba(150,220,255,0.55)");
          g.circle(x - 14, y, 2, "rgba(255,255,255,0.8)");
          ctx.restore();
          g.sprite(ally, x, y, { rot: Math.PI / 2, sx: 0.7 * Math.cos(Math.sin(sq * 0.12 + dx * 0.05) * 0.9), sy: 0.7 });
        }
      }
      // the ship flies in through the wave, then rolls on a rainbow trail
      if (t > V.shipIn) {
        const k = Math.round(U.clamp(W / 300, 2, 2.5) * 2) / 2;
        const at = (q) => {
          const hx = cx + Math.sin(q * 0.017) * W * 0.2, hy = H * 0.76 + Math.sin(q * 0.034) * 8;
          const e = U.clamp((q - V.shipIn) / (V.shipAt - V.shipIn), 0, 1), f = 1 - Math.pow(1 - e, 3);
          return [U.lerp(W * 0.2, hx, f), U.lerp(H + 120, hy, f), 0.5 + 0.5 * f];
        };
        const [x, y, sc] = at(t), [px] = at(t - 2);
        // the trail: six stripes streaming down from the engine
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        const pts = [];
        for (let j = 0; j < 16; j++) {
          const [qx, qy, qs] = at(t - j * 2);
          pts.push([qx, qy + (19 + j * 4.5) * k * qs]);
        }
        RAINBOW.forEach((col, i) => {
          const off = (i - 2.5) * 2.3 * k * sc;
          ctx.strokeStyle = g.lin(0, pts[0][1], 0, pts[15][1], [col, col + "00"]);
          ctx.lineWidth = 2.6 * k * sc;
          ctx.beginPath();
          pts.forEach(([qx, qy], j) => (j ? ctx.lineTo(qx + off * (1 + j * 0.05), qy) : ctx.moveTo(qx + off, qy)));
          ctx.stroke();
        });
        g.circle(x, y + 19 * k * sc, 9 * k * sc, g.rad(x, y + 19 * k * sc, 0, 9 * k * sc, ["rgba(255,255,255,0.9)", "rgba(200,180,255,0)"]));
        ctx.restore();
        const r = t - V.shipAt - 20, roll = r >= 0 && r % 220 < 44 ? Math.cos(Math.PI * 2 * (1 - Math.pow(1 - (r % 220) / 44, 2))) : 1;
        g.sprite(shipSprite(FULL, k), x, y, { rot: U.clamp((x - px) * 0.05, -0.45, 0.45), sx: sc * roll, sy: sc });
        // glints twinkling round it
        for (let i = 0; i < 4; i++) {
          const b = t * 0.03 + i * 1.57, gl2 = Math.max(0, Math.sin(t * 0.09 + i * 2));
          const gx = x + Math.cos(b) * 34 * k * sc * 0.5, gy = y + Math.sin(b) * 26 * k * sc * 0.5, l = 6 * gl2;
          if (l < 0.5) continue;
          ctx.fillStyle = `rgba(255,250,220,${gl2})`;
          ctx.fillRect(gx - l, gy - 0.6, l * 2, 1.2);
          ctx.fillRect(gx - 0.6, gy - l, 1.2, l * 2);
        }
      }
      ctx.restore();
      // the flash that fills the screen
      if (u >= 0 && u < 36) g.rect(0, 0, W, H, `rgba(255,255,255,${Math.pow(1 - u / 36, 2)})`);
    }

    // How to play: the ship, the four horrors, the power-ups and the music credit
    function drawIntro() {
      const W = Retro.W;
      const DW = 580, DH = 366;
      // the controls are hidden meanwhile: the whole screen is the panel's
      const k = Math.min(1.25, (W - 16) / DW, (H - 6) / DH);
      g.rect(0, 0, W, H, "rgba(4,6,20,0.6)");
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 20, fill: "rgba(14,12,40,0.94)" });
      g.text("SUPERNOVA", DW / 2, 34, {
        size: 36, align: "center",
        color: g.lin(0, 16, 0, 52, ["#fff6c0", "#ffd23f", "#ff6ad8"]),
        stroke: "#1a0f38", strokeWidth: 8,
      });
      // the ship and the controls
      g.sprite(shipSprite(), 70, 82);
      g.text("TU NAVE", 104, 72, { size: 12, color: "#9fb4ff", shadow: false });
      g.text("◀ ▶ mover   ·   A disparar   ·   B láser (cuando tenés la carga)", 104, 92, { size: 14, weight: 600, color: "#e8ecff", shadow: false });
      // the horrors
      g.text("ENEMIGOS", 24, 124, { size: 12, color: "#9fb4ff", shadow: false });
      g.text("en picada valen el doble", DW - 24, 124, { size: 11, weight: 600, align: "right", color: "#ffd84a", shadow: false });
      const fr = (st.t >> 3) % 2;
      TYPES.forEach((T, i) => {
        const x = 24 + 66 + i * 133;
        g.sprite(bugSprite(i, fr), x, 154);
        g.text(T.name, x, 182, { size: 13, align: "center", color: T.body, shadow: false });
        g.text(T.pts + " pts", x, 197, { size: 11, weight: 600, align: "center", color: "#c8d0ff", shadow: false });
      });
      // the power-ups
      g.text("MEJORAS (las sueltan algunos enemigos)", 24, 222, { size: 12, color: "#9fb4ff", shadow: false });
      const info = [
        ["shield", "Escudo", "aguanta un golpe"],
        ["rapid", "Ráfaga", "varios tiros, 10 s"],
        ["double", "Doble", "dos balas por tiro"],
        ["homing", "Misil", "sale solo cada 3 s"],
        ["laser", "Láser", "botón B, una columna"],
      ];
      info.forEach(([kind, name, desc], i) => {
        const x = DW / 2 + (i - 2) * 112;
        g.sprite(capsuleSprite(kind), x, 246);
        g.text(name, x, 268, { size: 13, align: "center", color: POWERS[kind].col, shadow: false });
        g.text(desc, x, 282, { size: 10, weight: 600, align: "center", color: "#c8d0ff", shadow: false });
      });
      g.text("Disparás de a uno: la próxima bala sale cuando la anterior pega o se va de la pantalla (con Ráfaga, varias)", DW / 2, 300, { size: 10.5, weight: 600, align: "center", color: "#ffd84a", shadow: false });
      g.text("Cada 5 oleadas, un JEFE: rompé sus puntos débiles para abrir su núcleo y bajarle la vida", DW / 2, 316, { size: 10.5, weight: 600, align: "center", color: "#ff9ad5", shadow: false });
      if ((st.t >> 4) % 2 === 0) g.text("Tocá la pantalla para empezar", DW / 2, 336, { size: 16, align: "center", color: "#7dff9a" });
      g.text("Music by inono777 from Pixabay", DW / 2, 354, { size: 11, weight: 500, align: "center", color: "rgba(200,208,255,0.7)", shadow: false });
      ctx.restore();
    }

    // test hook: lets automated tests look at the state
    return { update, draw, ending, victory, intro: () => !!st.intro, _peek: () => ({ st }) };
  }

  Retro.register({
    id: "supernova",
    title: "SUPERNOVA",
    // the end of a run: titles for losing (sad: no record; record) and for
    // winning; the engine draws the screen, the game's ending() its scene
    ending: { color: "#c8b0ff", sad: ["LA GALAXIA CAYÓ", "Los horrores cósmicos ganaron esta vez"], record: ["¡CAÍSTE COMO LEYENDA!", "La galaxia cayó, pero tu nombre brilla"], win: "Derrotaste al Primigenio Mayor y salvaste la galaxia" },
    art: "supernova",
    // unlocked by beating wave 20 (or with the cheat); its run is saved per wave
    hardcore: {
      unlocked: () => Retro.full() && (Retro.store.get("supernova.hardcore", false) || Retro.cheat()),
      save: () => Retro.store.get("supernova.hcsave", null),
    },
    // the power-ups add up from level to level: the level picker can start it all over
    resettable: true,
    desc: "Defendé la galaxia de los horrores cósmicos",
    color: "#7a5cff",
    // the loading screen: the ship flying along the bar, its engine lit
    runner(x, y, t) {
      const cy = y - 28 + Math.sin(t * 0.12) * 2.5, fl = 1 + Math.sin(t * 0.9) * 0.15 + ((t * 7) % 5) * 0.03;
      const ex = x - 32;
      g.ellipse(ex - 8 * fl, cy, 20 * fl, 8, g.rad(ex - 2, cy, 0, 22 * fl, ["rgba(255,255,255,0.95)", "rgba(120,200,255,0.8)", "rgba(122,92,255,0.35)", "rgba(122,92,255,0)"]));
      g.ellipse(ex - 2, cy, 7 * fl, 3.4, "rgba(255,255,255,0.9)");
      g.sprite(shipSprite({}, 1.4), x - 6, cy, { rot: Math.PI / 2 });
    },
    music,
    levels: WAVES.length,
    create,
    // the menu card: the game's cover art (tools/portadas.js), the
    // code-drawn one below while it isn't loaded
    iconArt: "supernova-icono",
    icon(c, w, h) {
      const ill = g.asset("supernova-icono/icono", 160, 64);
      if (ill) {
        const k = Math.max(w / 160, h / 64);
        c.drawImage(ill, (w - 160 * k) / 2, (h - 64 * k) / 2, 160 * k, 64 * k);
        return;
      }
      c.fillStyle = g.lin(0, 0, 0, h, ["#0a0d2c", "#2a1258"], c);
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) g.circle((i * 37) % w, (i * 53) % h, (i % 3) * 0.5 + 0.5, "rgba(255,255,255,0.7)", null, 0, c);
      const s = (img, x, y, k) => c.drawImage(img, x - (img.lw * k) / 2, y - (img.lh * k) / 2, img.lw * k, img.lh * k);
      s(bugSprite(0, 0), w * 0.5, h * 0.27, 1.4);
      s(bugSprite(1, 1), w * 0.2, h * 0.42, 1.35);
      s(bugSprite(3, 0), w * 0.8, h * 0.42, 1.35);
      g.rrect(w * 0.5 - 1.5, h * 0.58, 3, 10, 1.5, "#e8fdff", null, 0, c);
      s(shipSprite(), w * 0.5, h * 0.86, 1.25);
    },
  });
})();
