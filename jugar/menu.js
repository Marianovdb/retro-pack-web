// Main menu: grid of game cards.
(function () {
  "use strict";
  const { g } = Retro;
  const ctx = Retro.ctx;
  const H = Retro.VH;

  // "Player One Entrance" (up to 1:51, before its fade-out): a recorded track, looped by the engine
  const music = { file: "music/menu.mp3" };

  // the streak's flame: three tongues of fire, deep red outside to a white-hot
  // core, lit from the top left, with a soft glow
  const flame = () =>
    g.cached("menu-flame", 16, 20, (c) => {
      const tongue = (s, cols) => {
        c.save();
        c.translate(8, 18);
        c.scale(s, s);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-7, -1, -7.5, -8, -3.5, -12);
        c.bezierCurveTo(-3, -9, -1, -8, -0.5, -9);
        c.bezierCurveTo(-1.5, -12, 0, -15, 2.5, -17);
        c.bezierCurveTo(2, -13, 7.5, -10, 6.5, -4.5);
        c.bezierCurveTo(6, -1.5, 3.5, 0, 0, 0);
        const gr = c.createRadialGradient(-1, -4, 0.5, 0, -6, 12);
        cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col));
        c.fillStyle = gr;
        c.shadowColor = "rgba(255,120,30,0.8)";
        c.shadowBlur = s > 0.8 ? 4 : 0;
        c.fill();
        if (s > 0.8) {
          c.shadowBlur = 0;
          c.lineWidth = 0.8;
          c.strokeStyle = "#8a1a08";
          c.stroke();
        }
        c.restore();
      };
      tongue(1, ["#ffd23f", "#ff8a1a", "#d8300c"]);
      tongue(0.62, ["#ffffff", "#fff0a0", "#ffb030"]);
    });
  // the challenge's sign: a calendar page with today's number, a red top with
  // two rings, the paper shaded; with a green tick when it's done
  const dayIcon = (n, done) =>
    g.cached(`menu-day-${n}-${done ? 1 : 0}`, 20, 20, (c) => {
      g.rrPath(c, 2, 3, 16, 16, 3);
      const pg = c.createLinearGradient(0, 3, 0, 19);
      pg.addColorStop(0, "#ffffff");
      pg.addColorStop(1, "#c8cce0");
      c.fillStyle = pg;
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = "#5a5e80";
      c.stroke();
      c.save();
      g.rrPath(c, 2, 3, 16, 16, 3);
      c.clip();
      const top = c.createLinearGradient(0, 3, 0, 8);
      top.addColorStop(0, "#ff6a6a");
      top.addColorStop(1, "#c01a2a");
      c.fillStyle = top;
      c.fillRect(2, 3, 16, 5);
      c.restore();
      for (const rx of [6.5, 13.5]) {
        c.fillStyle = "#3a3e5a";
        c.fillRect(rx - 0.8, 1.5, 1.6, 4);
      }
      c.font = `800 9px Fredoka, system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#2a2e4a";
      c.fillText(String(n), 10, 13.8);
      if (done) {
        c.beginPath();
        c.arc(15.5, 15.5, 4.2, 0, Math.PI * 2);
        c.fillStyle = "#2ec860";
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = "#0e5a26";
        c.stroke();
        c.beginPath();
        c.moveTo(13.4, 15.6);
        c.lineTo(15, 17.1);
        c.lineTo(17.7, 14);
        c.lineWidth = 1.4;
        c.strokeStyle = "#ffffff";
        c.stroke();
      }
    });

  const menu = {
    music,
    sel: Math.min(Retro.store.get("menuSel", 0), Retro.games.length - 1),
    t: 0,
    cards: [],
    enter() {
      this.t = 0;
      Retro.daily.sync();
      // the Android app restarted the page after it died: say so, once
      const gone = Retro.store.get("render.gone", null);
      if (gone) {
        this.gone = gone;
        Retro.store.set("render.gone", null);
      }
      Retro.sound.music(music);
    },
    layout() {
      const W = Retro.W;
      const n = Retro.games.length;
      const cols = n > 8 ? 5 : n > 6 ? 4 : 3, rows = Math.ceil(n / cols);
      const areaW = Math.min(W - 40, 620);
      const gap = 14;
      const top = 104, bottom = 324;
      const cw = (areaW - gap * (cols - 1)) / cols;
      const ch = Math.min((bottom - top - gap * (rows - 1)) / rows, cw * 0.78);
      const x0 = (W - areaW) / 2;
      const y0 = top + (bottom - top - (ch * rows + gap * (rows - 1))) / 2;
      // a last row that isn't full is centred
      const last = n - (rows - 1) * cols;
      this.cards = Retro.games.map((def, i) => ({
        def,
        x: x0 + (i % cols) * (cw + gap) + (Math.floor(i / cols) === rows - 1 ? ((cols - last) * (cw + gap)) / 2 : 0),
        y: y0 + Math.floor(i / cols) * (ch + gap),
        w: cw,
        h: ch,
      }));
      this.cols = cols;
    },
    update(inp) {
      this.t++;
      const n = Retro.games.length;
      let s = this.sel;
      if (inp.pressed.left) s = (s + n - 1) % n;
      if (inp.pressed.right) s = (s + 1) % n;
      // up and down go to the card above or below (the nearest one, as the
      // last row is centred)
      const near = (row) => {
        const c = this.cards[s], cards = this.cards.filter((_, i) => Math.floor(i / this.cols) === row);
        const best = cards.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a));
        return this.cards.indexOf(best);
      };
      const rows = Math.ceil(n / this.cols), row = Math.floor(s / this.cols);
      // -1: the daily challenge, above the cards
      if (s < 0) {
        if (inp.pressed.down || inp.pressed.left || inp.pressed.right) s = Math.max(0, this.cardSel || 0);
      } else if (inp.pressed.up && row === 0) (this.cardSel = s), (s = -1);
      else if (inp.pressed.up && this.cards.length) s = near((row + rows - 1) % rows);
      else if (inp.pressed.down && this.cards.length) s = near((row + 1) % rows);
      if (s !== this.sel) {
        this.sel = s;
        if (s >= 0) Retro.store.set("menuSel", s);
        Retro.sound.sfx("move");
      }
      if (inp.pressed.a || inp.pressed.start) this.sel < 0 ? this.daily() : this.play(this.sel);
    },
    play(i) {
      this.sel = i;
      Retro.store.set("menuSel", i);
      Retro.sound.sfx("select");
      const def = Retro.games[i];
      if (def.levels) Retro.setScene(levelSelect(def));
      else Retro.play(def);
    },
    daily() {
      Retro.sound.sfx("select");
      Retro.daily.play();
    },
    tap(x, y) {
      const p = this.pill;
      if (p && x >= p.x && x <= p.x + p.w && y >= p.y - 4 && y <= p.y + p.h + 4) return this.daily();
      this.cards.forEach((c, i) => {
        if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) this.play(i);
      });
    },
    // The daily challenge, under the title: the game and level of today (or
    // that it's done), and the streak with its flame. A tap plays it.
    drawDaily() {
      const W = Retro.W, d = Retro.daily.today(), st = Retro.daily.state(), t = this.t;
      const label = st.done ? Retro.T("Desafío de hoy superado · {game}", { game: d.def.title }) : Retro.T("Desafío de hoy: {game} · nivel {n}", { game: d.def.title, n: d.level });
      const tw = Math.min(g.textWidth(label, 13), W - 170), badge = st.streak > 0 ? 18 + g.textWidth(String(st.streak), 14) + 14 : 0;
      const h = 26, w = 22 + 16 + tw + 14 + badge, x = W / 2 - w / 2, y = 69;
      this.pill = { x, y, w, h };
      const sel = this.sel < 0, hot = 0.5 + 0.5 * Math.sin(t * 0.09);
      if (sel) {
        ctx.globalAlpha = 0.45;
        g.rrect(x - 5, y - 5, w + 10, h + 10, 18, d.def.color);
        ctx.globalAlpha = 1;
      }
      g.rrect(x, y + 3, w, h, 13, "rgba(0,0,0,0.35)");
      g.rrect(x, y, w, h, 13, g.lin(0, y, 0, y + h, st.done ? ["#1f4a3a", "#12302a"] : ["#3a2a6a", "#22184a"]), st.done ? "rgba(125,255,154,0.6)" : `rgba(255,${200 + 40 * hot},${80 + 60 * hot},${sel ? 1 : 0.55 + 0.4 * hot})`, sel ? 2.5 : 1.5);
      // the calendar sign at the left: a page with the day on it
      g.sprite(dayIcon(new Date().getDate(), st.done), x + 20, y + h / 2);
      g.text(label, x + 36, y + h / 2 + 0.5, { max: tw, size: 13, weight: 700, color: st.done ? "#9dffb4" : "#fff2c8", shadow: false });
      if (badge) {
        const bx = x + w - badge - 6;
        g.rrect(bx, y + 4, badge, h - 8, 9, "rgba(255,140,40,0.18)", "rgba(255,170,80,0.5)", 1);
        g.sprite(flame(), bx + 11, y + h / 2 - 1 + Math.sin(t * 0.2) * 0.6);
        g.text(String(st.streak), bx + 20, y + h / 2 + 0.5, { size: 14, weight: 800, color: "#ffc060", shadow: false });
      }
    },
    draw() {
      const W = Retro.W;
      this.layout();
      // background
      g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#151a3a", "#2a1650", "#10224a"]));
      for (let i = 0; i < 6; i++) {
        const x = (W * (i + 0.5)) / 6 + Math.sin(this.t * 0.006 + i * 1.7) * 60;
        const y = H / 2 + Math.cos(this.t * 0.005 + i * 2.3) * 140;
        const col = ["#ff5a78", "#7a5cff", "#36d1dc", "#ffd23f", "#52e08a", "#ff8a3d"][i];
        ctx.globalAlpha = 0.16;
        g.circle(x, y, 110, g.rad(x, y, 5, 110, [col, "rgba(0,0,0,0)"]));
      }
      ctx.globalAlpha = 1;

      // title
      ctx.save();
      ctx.translate(W / 2, 48 + Math.sin(this.t * 0.04) * 2);
      g.text("RETRO PACK", 0, 0, {
        size: 44,
        align: "center",
        color: g.lin(0, -20, 0, 20, ["#fff6c0", "#ffd23f", "#ff8a3d"]),
        stroke: "#2a1650",
        strokeWidth: 9,
        shadowColor: "rgba(0,0,0,0.5)",
      });
      ctx.restore();
      this.drawDaily();

      // cards
      this.cards.forEach((c, i) => {
        const selected = i === this.sel;
        const k = selected ? 1.05 + Math.sin(this.t * 0.08) * 0.01 : 1;
        ctx.save();
        ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
        ctx.scale(k, k);
        const x = -c.w / 2, y = -c.h / 2;
        if (selected) {
          g.rrect(x - 5, y - 5, c.w + 10, c.h + 10, 20, c.def.color);
          ctx.globalAlpha = 0.35;
          g.rrect(x - 10, y - 10, c.w + 20, c.h + 20, 24, c.def.color);
          ctx.globalAlpha = 1;
        }
        g.rrect(x, y + 4, c.w, c.h, 16, "rgba(0,0,0,0.35)");
        const ih = c.h - 30;
        // a game with an icon illustration of its own: load it, and draw the
        // card again once it's there
        const ia = c.def.iconArt;
        if (ia && !Retro.assets.games[ia]) Retro.assets.load([ia]);
        const ready = ia ? (Retro.assets.loaded[ia] ? 1 : 0) : "";
        // while the illustration loads (well under a second), a plain card:
        // drawing the code version meanwhile cost the phone a stall at start-up
        // for something seen for a moment. If it takes too long, the code one.
        if (ready === 0 && this.t < 120) {
          g.rrect(x, y, c.w, ih + 20, 16, "#1a1e3a");
        } else {
          const icon = g.cached(`icon-${c.def.id}-${Math.round(c.w)}-${Math.round(ih)}${ready}`, c.w, ih, (cc, w, h) => {
            g.rrPath(cc, 0, 0, w, h + 20, 16);
            cc.clip();
            c.def.icon(cc, w, h);
          });
          ctx.drawImage(icon, x, y, c.w, ih);
        }
        g.rrPath(ctx, x, y + ih - 2, c.w, 32, 16);
        ctx.fillStyle = selected ? "#262c56" : "#1a1e3a";
        ctx.fill();
        ctx.fillRect(x, y + ih - 2, c.w, 14);
        // titles shrink to fit narrow cards
        const ts = Math.min(15, (15 * (c.w - 20)) / g.textWidth(c.def.title, 15));
        g.text(c.def.title, x + 10, y + ih + 14, { size: ts, color: selected ? "#fff" : "#dfe4ff", shadow: false });
        const hi = Retro.hiscore(c.def.id);
        // the record is left out when a narrow card has no room for it
        if (hi && g.textWidth(c.def.title, ts) + g.textWidth("★ " + hi, 11, 600) + 30 < c.w) g.text("★ " + hi, x + c.w - 10, y + ih + 14, { size: 11, weight: 600, align: "right", color: "#ffd84a", shadow: false });
        g.rrPath(ctx, x, y, c.w, c.h, 16);
        ctx.strokeStyle = "rgba(255,255,255,0.15)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });

      if (this.gone && this.t < 600) {
        const msg = this.gone === "memoria" ? "El juego se reinició porque el teléfono se quedó sin memoria" : "El juego se reinició por un error";
        g.text(msg, W / 2, 100, { size: 12, weight: 600, align: "center", color: "#ffb4c0" });
      }
      const def = Retro.games[Math.max(0, this.sel)];
      g.text(def.desc, W / 2, 338, { size: 13, weight: 600, align: "center", color: "#e8ecff" });
      if (Retro.VERSION) g.text("v" + Retro.VERSION, W - 12, 354, { size: 11, weight: 600, align: "right", color: "rgba(200,208,255,0.55)", shadow: false });
    },
  };

  // Level picker: levels unlock as they are reached in play.
  function levelSelect(def) {
    const n = def.levels;
    const cols = 5;
    const unlocked = () => Math.min(n, Retro.reached(def.id));
    const hcOn = () => !!(def.hardcore && def.hardcore.unlocked());
    // the free version: the levels after Retro.FREE and the hardcore mode
    // are in the full one (golden padlocks; a tap opens its panel)
    const free = () => !Retro.full();
    const premium = (i) => free() && i >= Retro.FREE;
    const hcBtn = () => hcOn() || !!(def.hardcore && free());
    const ls = {
      sel: Math.min(unlocked(), n) - 1,
      t: 0,
      cells: [],
      // the game's own music starts here, and goes on into the level
      music: def.music || menu.music,
      enter() {
        Retro.sound.music(this.music);
      },
      onBack() {
        if (this.ask) {
          this.answer(false);
          return true;
        }
        Retro.sound.sfx("move");
        Retro.setScene(menu);
        return true;
      },
      layout() {
        const W = Retro.W;
        const rows = Math.ceil(n / cols);
        const size = Math.min(52, (W - 60) / (cols * 1.25));
        const gap = Math.min(12, size * 0.25);
        const gw = cols * size + (cols - 1) * gap;
        // two blocks of 10 side by side when wide enough
        const blocks = W > gw * 2 + 140 ? 2 : 1;
        const perBlock = Math.ceil(rows / blocks);
        const totalW = blocks * gw + (blocks - 1) * 40;
        const x0 = (W - totalW) / 2;
        const gh = perBlock * size + (perBlock - 1) * gap;
        const y0 = 110 + (220 - gh) / 2;
        this.cells = [];
        for (let i = 0; i < n; i++) {
          const row = Math.floor(i / cols);
          const b = Math.floor(row / perBlock);
          const r = row % perBlock;
          this.cells.push({ x: x0 + b * (gw + 40) + (i % cols) * (size + gap), y: y0 + r * (size + gap), s: size });
        }
        this.back = { x: 16, y: 58, w: 96, h: 34 };
        // games with a hardcore mode show its button once it's unlocked
        this.hc = hcBtn() ? { x: W - 16 - 176, y: 58, w: 176, h: 34 } : null;
        // every game: start all over (under the back button, in the room left
        // of the grid), asking first; the record and hardcore mode stay
        this.rs = { x: 16, y: 104, w: y0 > 146 ? 150 : Math.min(150, x0 - 30), h: 30 };
        this.yes = { x: W / 2 - 150, y: 222, w: 140, h: 38 };
        this.no = { x: W / 2 + 10, y: 222, w: 140, h: 38 };
      },
      update(inp) {
        this.t++;
        if (this.ask) {
          // the question: left / right between the two answers
          if (inp.pressed.left || inp.pressed.right) {
            this.yesSel = !this.yesSel;
            Retro.sound.sfx("move");
          }
          if (inp.pressed.a || inp.pressed.start) this.answer(this.yesSel);
          else if (inp.pressed.b || inp.pressed.select) this.answer(false);
          return;
        }
        let s = this.sel;
        if (s === -1) {
          // on the hardcore button (above the grid, right)
          if (inp.pressed.down) s = 0;
          if (inp.pressed.left && this.rs) s = -2;
        } else if (s === -2) {
          // on the reset button (above the grid, left)
          if (inp.pressed.down) s = 0;
          if (inp.pressed.right && hcBtn()) s = -1;
        } else {
          if (inp.pressed.left) s--;
          if (inp.pressed.right) s++;
          // up from the top row: the button on that side
          if (inp.pressed.up) s = s - cols >= 0 ? s - cols : (s % cols) * 2 < cols - 1 && this.rs ? -2 : hcBtn() ? -1 : this.rs ? -2 : s;
          if (inp.pressed.down) s += cols;
          // free: also onto the golden levels, over the grey ones between
          const un = unlocked();
          if (s >= 0 && free() && s >= un) s = s >= Retro.FREE || s > this.sel ? Math.min(n - 1, Math.max(Retro.FREE, s)) : un - 1;
          if (s >= 0 && !free()) s = Math.min(un - 1, s);
          s = s >= 0 ? Math.max(0, s) : s;
        }
        if (s !== this.sel) {
          this.sel = s;
          Retro.sound.sfx("move");
        }
        if (inp.pressed.a || inp.pressed.start) this.go(this.sel);
        else if (inp.pressed.b || inp.pressed.select) this.onBack();
      },
      go(i) {
        if (i === -2) {
          Retro.sound.sfx("select");
          this.ask = true;
          this.yesSel = false;
          return;
        }
        if ((i === -1 && !hcOn()) || premium(i)) {
          if (window.retroLog) retroLog("versión completa: toca " + (i < 0 ? "hardcore" : "el nivel " + (i + 1)));
          return Retro.openShop();
        }
        if (i === -1) {
          Retro.sound.sfx("select");
          Retro.play(def, 1, { hardcore: true });
          return;
        }
        if (i >= unlocked()) {
          Retro.sound.sfx("hit");
          return;
        }
        Retro.sound.sfx("select");
        Retro.play(def, i + 1);
      },
      answer(yes) {
        this.ask = false;
        if (!yes) return Retro.sound.sfx("move");
        Retro.resetProgress(def.id);
        Retro.sound.sfx("hit");
        this.sel = 0;
      },
      tap(x, y) {
        const inside = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
        if (this.ask) {
          if (inside(this.yes)) this.answer(true);
          else if (inside(this.no)) this.answer(false);
          return true;
        }
        if (inside(this.rs)) return this.go(-2);
        const b = this.back;
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return this.onBack();
        const h = this.hc;
        if (h && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return this.go(-1);
        this.cells.forEach((c, i) => {
          if (x >= c.x && x <= c.x + c.s && y >= c.y && y <= c.y + c.s) this.go(i);
        });
      },
      draw() {
        const W = Retro.W;
        this.layout();
        g.rect(0, 0, W, H, g.lin(0, 0, W, H, ["#151a3a", "#2a1650", "#10224a"]));
        ctx.globalAlpha = 0.18;
        g.circle(W / 2, 200, 260, g.rad(W / 2, 200, 10, 260, [def.color, "rgba(0,0,0,0)"]));
        ctx.globalAlpha = 1;
        // back button
        const b = this.back;
        g.rrect(b.x, b.y, b.w, b.h, 17, "rgba(255,255,255,0.12)", "rgba(255,255,255,0.25)", 1.5);
        g.text("‹ Volver", b.x + b.w / 2, b.y + b.h / 2, { max: b.w - 10, size: 14, align: "center", shadow: false });
        const h = this.hc;
        if (h) {
          const on = this.sel === -1;
          const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.1);
          if (on) g.rrect(h.x - 4, h.y - 4, h.w + 8, h.h + 8, 21, "#ff4a5a");
          g.rrect(h.x, h.y, h.w, h.h, 17, g.lin(0, h.y, 0, h.y + h.h, ["#3a0a14", "#1a0408"]), `rgba(255,80,90,${0.5 + pulse * 0.4})`, 2);
          const lockd = !hcOn();
          g.text("☠ MODO HARDCORE", h.x + h.w / 2 + (lockd ? 12 : 0), h.y + h.h / 2, { max: h.w - (lockd ? 36 : 10), size: 14, align: "center", color: "#ff8a94", shadow: false });
          if (lockd) {
            // in the full version: a golden tag under it, a padlock on it
            ctx.drawImage(goldLock(26, false), h.x + 5, h.y + 3, 26, 26);
            g.text("en la versión completa", h.x + h.w / 2, h.y + h.h + 12, { max: h.w + 60, size: 10.5, weight: 700, align: "center", color: "#ffd84a", shadow: false });
            return this.drawGrid();
          }
          const save = def.hardcore.save();
          const unit = def.hardcore.unit || "oleada";
          const wave = unit === "oleada";
          const line = save
            ? Retro.T(wave ? "continuar · oleada {n} · {pts} pts" : "continuar · nivel {n} · {pts} pts", { n: save.wave || save.shown || save.level, pts: save.score })
            : wave ? "desde la oleada 1, hasta morir" : "desde el nivel 1, hasta morir";
          g.text(line, h.x + h.w / 2, h.y + h.h + 12, { max: h.w + 60, size: 10.5, weight: 600, align: "center", color: "#ffb0b8", shadow: false });
        }
        this.drawGrid();
      },
      drawGrid() {
        const W = Retro.W;

        g.text(def.title, W / 2, 46, { size: 36, align: "center", color: def.color, stroke: "#1a1238", strokeWidth: 8 });
        g.text("Elegí el nivel", W / 2, 80, { size: 14, weight: 600, align: "center", color: "#c8d0ff" });
        const un = unlocked();
        this.cells.forEach((c, i) => {
          const open = i < un;
          const sel = i === this.sel;
          const k = sel ? 1.08 + Math.sin(this.t * 0.1) * 0.02 : 1;
          ctx.save();
          ctx.translate(c.x + c.s / 2, c.y + c.s / 2);
          ctx.scale(k, k);
          const x = -c.s / 2, y = -c.s / 2;
          if (sel) g.rrect(x - 4, y - 4, c.s + 8, c.s + 8, 16, def.color);
          g.rrect(x, y + 3, c.s, c.s, 13, "rgba(0,0,0,0.35)");
          const gold = !open && premium(i);
          if (gold) {
            // a level of the full version: dark gold, its number small under the padlock
            g.rrect(x, y, c.s, c.s, 13, g.lin(0, y, 0, y + c.s, ["#4a3412", "#2a1c0a"]), "rgba(255,206,90,0.55)", 1.5);
            ctx.drawImage(goldLock(c.s * 0.62, false), -c.s * 0.31, -c.s * 0.39, c.s * 0.62, c.s * 0.62);
            g.text(String(i + 1), 0, c.s * 0.33, { size: c.s * 0.2, weight: 800, align: "center", color: "#ffe9a8", shadow: false });
          } else g.rrect(x, y, c.s, c.s, 13, open ? g.lin(0, y, 0, y + c.s, ["#3a4380", "#252b5a"]) : "#1c2040", "rgba(255,255,255,0.15)", 1.5);
          if (open) g.text(String(i + 1), 0, 1, { size: c.s * 0.42, align: "center", color: "#fff" });
          else if (!gold) {
            // padlock
            g.rrect(-8, -2, 16, 12, 3, "rgba(255,255,255,0.3)");
            ctx.strokeStyle = "rgba(255,255,255,0.3)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, -3, 5, Math.PI, 0);
            ctx.stroke();
          }
          ctx.restore();
        });
        g.text((Retro.cheat() ? Retro.T("Truco activo · ") : "") + Retro.T("{un} de {n} desbloqueados · Récord {hi}", { un, n, hi: Retro.hiscore(def.id) }), W / 2, 344, { size: 13, weight: 600, align: "center", color: "#e8ecff" });
        const r = this.rs;
        if (r) {
          if (this.sel === -2) g.rrect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 18, def.color);
          g.rrect(r.x, r.y, r.w, r.h, 15, "rgba(255,255,255,0.12)", "rgba(255,255,255,0.25)", 1.5);
          g.text("↺ Reiniciar progreso", r.x + r.w / 2, r.y + r.h / 2, { max: r.w - 12, size: 12, align: "center", shadow: false });
        }
        if (this.ask) {
          // are you sure? over everything, the grid dimmed
          g.rect(0, 0, W, H, "rgba(6,8,24,0.78)");
          const pw = Math.min(440, W - 32), px = (W - pw) / 2;
          g.rrect(px, 96, pw, 184, 20, g.lin(0, 96, 0, 280, ["#2a3070", "#1a1e48"]), "rgba(255,255,255,0.3)", 2);
          g.text("¿Borrar todos los niveles jugados?", W / 2, 136, { max: pw - 30, size: 18, align: "center", color: "#fff" });
          // def.resettable: the games that keep power-ups from level to level
          g.text(def.resettable ? "Volvés a empezar desde el nivel 1, sin las mejoras guardadas." : "Los niveles se bloquean y volvés a empezar desde el nivel 1.", W / 2, 172, { max: pw - 30, size: 12, weight: 600, align: "center", color: "#c8d0ff", shadow: false });
          g.text(hcOn() ? "El récord y el modo hardcore se mantienen." : "El récord se mantiene.", W / 2, 192, { max: pw - 30, size: 12, weight: 600, align: "center", color: "#c8d0ff", shadow: false });
          for (const [bt, label, yes] of [[this.yes, "Sí, borrar", true], [this.no, "Cancelar", false]]) {
            if (this.yesSel === yes) g.rrect(bt.x - 3, bt.y - 3, bt.w + 6, bt.h + 6, 22, yes ? "#ff5a6a" : def.color);
            g.rrect(bt.x, bt.y, bt.w, bt.h, 19, yes ? g.lin(0, bt.y, 0, bt.y + bt.h, ["#c8344a", "#7a1424"]) : "rgba(255,255,255,0.16)", "rgba(255,255,255,0.3)", 1.5);
            g.text(label, bt.x + bt.w / 2, bt.y + bt.h / 2, { max: bt.w - 12, size: 15, align: "center", color: "#fff", shadow: false });
          }
        }
      },
    };
    return ls;
  }


  // A golden padlock (the levels of the full version), drawn once per size:
  // polished gold with the light from the top left, a warm rim light, a
  // shine on the body and a keyhole; open = the shackle lifted and turned.
  function goldLock(s, open) {
    return g.cached(`goldlock-${Math.round(s)}-${open ? 1 : 0}`, s, s, (c, w, h) => {
      // open, the lifted shackle makes it taller: a touch smaller so neither
      // the shackle nor the bottom of the body is cut off
      const k = w / (open ? 41.6 : 40);
      c.translate(w / 2, h / 2 + (open ? 5.7 : 4) * k);
      c.scale(k, k);
      // halo
      c.fillStyle = g.rad(0, -2, 2, 20, ["rgba(255,210,80,0.35)", "rgba(255,180,40,0)"], c);
      c.fillRect(-20, -24, 40, 40);
      // shackle: a dark edge under the polished bar
      c.save();
      if (open) {
        // lifted out of the body and swung on its right leg
        c.translate(7, -8);
        c.rotate(0.38);
        c.translate(-7, 2);
      }
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-7, -2);
      c.lineTo(-7, -8);
      c.arc(0, -8, 7, Math.PI, 0);
      c.lineTo(7, -2);
      c.strokeStyle = "#5a3404";
      c.lineWidth = 5.4;
      c.stroke();
      c.strokeStyle = g.lin(-8, -16, 8, -2, ["#fff4c0", "#e8b22c", "#9a620a"], c);
      c.lineWidth = 3.6;
      c.stroke();
      c.beginPath();
      c.arc(0, -8, 7, Math.PI * 1.1, Math.PI * 1.45);
      c.strokeStyle = "rgba(255,255,240,0.85)";
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
      // body
      g.rrPath(c, -11, -3, 22, 17, 4);
      c.fillStyle = g.rad(-5, -2, 1, 22, ["#fff7d0", "#ffd84a", "#d89a18", "#8a5208"], c);
      c.fill();
      c.strokeStyle = "#6a3c04";
      c.lineWidth = 1.1;
      c.stroke();
      // rim light (bottom right) and a groove across
      c.save();
      g.rrPath(c, -11, -3, 22, 17, 4);
      c.clip();
      c.strokeStyle = "rgba(255,150,60,0.75)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-9, 14.5);
      c.lineTo(10.5, 14.5);
      c.lineTo(10.5, -1);
      c.stroke();
      c.fillStyle = "rgba(110,60,4,0.35)";
      c.fillRect(-11, 1, 22, 1);
      c.fillStyle = "rgba(255,250,220,0.45)";
      c.fillRect(-11, 2, 22, 0.7);
      c.restore();
      // shine
      c.fillStyle = "rgba(255,255,245,0.7)";
      c.beginPath();
      c.ellipse(-5.5, 0.5, 3.4, 1.4, -0.3, 0, Math.PI * 2);
      c.fill();
      // keyhole
      c.fillStyle = g.lin(0, 4, 0, 11, ["#2a1402", "#4a2804"], c);
      c.beginPath();
      c.arc(0, 5.6, 2.2, 0, Math.PI * 2);
      c.moveTo(-1.2, 6.5);
      c.lineTo(1.2, 6.5);
      c.lineTo(1.8, 10.6);
      c.lineTo(-1.8, 10.6);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(255,240,180,0.6)";
      c.lineWidth = 0.6;
      c.beginPath();
      c.arc(0, 5.6, 2.6, 0.2, Math.PI * 0.9);
      c.stroke();
    });
  }
  Retro.goldLock = goldLock;

  // The full version: what it brings, the price Google gives, buy and
  // restore. It opens over whatever is on screen (a premium level, the
  // hardcore button, the end of the free levels, Options) and closes back to it.
  const GOLD = ["#fff6c0", "#ffd23f", "#e08a1a"];
  Retro.openShop = () => {
    const B = Retro.billing;
    if (window.retroLog) retroLog("versión completa: abre el panel");
    // a running game waits on its pause screen
    const sc = Retro.scene();
    if (sc && sc.isGame && (sc.mode === "play" || sc.mode === "count")) {
      sc.mode = "pause";
      sc.setPaused(true);
      Retro.sound.stopMusic();
    }
    Retro.sound.sfx("select");
    // its picture is loaded at start-up; just in case it isn't there
    if (!Retro.assets.games.tienda) Retro.assets.load(["tienda"]);
    const levels = Retro.games.reduce((a, d) => a + (d.levels || 0), 0);
    const perks = [
      [Retro.T("{n} juegos completos", { n: Retro.games.length }), "#7dd8ff"],
      [Retro.T("Los {n} niveles, sin cortes", { n: levels }), "#7dff9a"],
      ["Modo HARDCORE en cada juego", "#ff8a94"],
      ["Sin anuncios, nunca", "#ffd84a"],
      ["Un solo pago, para siempre", "#c8a8ff"],
    ];
    const sh = {
      t: 0,
      sel: 0,
      // "": nothing; "wait": Google Play's screen is up; "look": restoring
      status: B.state() === "pending" ? "pending" : "",
      statusAt: 0,
      done: B.full() ? 0 : -1,
      sparks: [],
      onBack() {
        this.close();
        return true;
      },
      close(quiet) {
        Retro.overlay = null;
        B.off(this.hear);
        if (!quiet) Retro.sound.sfx("move");
      },
      say(st) {
        this.status = st;
        this.statusAt = this.t;
      },
      hear: null,
      buttons() {
        const W = Retro.W, PW = Math.min(600, W - 24), px = (W - PW) / 2;
        const lx = px + 18, lw = Math.min(230, PW * 0.42);
        if (this.done >= 0) return [{ id: "play", x: W / 2 - 100, y: 284, w: 200, h: 44 }];
        // the web demo: the app on Google Play instead of the purchase
        if (Retro.DEMO) return [
          { id: "store", x: lx, y: 214, w: lw, h: 48 },
          { id: "back", x: lx, y: 272, w: lw, h: 32 },
        ];
        return [
          { id: "buy", x: lx, y: 214, w: lw, h: 48 },
          { id: "restore", x: lx, y: 272, w: (lw - 8) / 2, h: 32 },
          { id: "back", x: lx + (lw + 8) / 2, y: 272, w: (lw - 8) / 2, h: 32 },
        ];
      },
      press(id) {
        if (id === "play" || id === "back") return this.close();
        if (id === "store") {
          Retro.sound.sfx("select");
          return Retro.openPlay();
        }
        if (id === "buy") {
          if (this.status === "wait") return;
          Retro.sound.sfx("select");
          if (window.retroLog) retroLog("versión completa: toca comprar");
          this.say("wait");
          B.buy();
        } else if (id === "restore") {
          Retro.sound.sfx("select");
          if (window.retroLog) retroLog("versión completa: toca restaurar");
          this.say("look");
          B.restore();
        }
      },
      update(inp) {
        this.t++;
        // restoring: Google says something only when it finds a purchase
        if (this.status === "look" && this.t - this.statusAt > 240) this.say(B.state() === "pending" ? "pending" : "none");
        if (this.done >= 0) this.done++;
        const n = this.buttons().length;
        let s = Math.min(this.sel, n - 1);
        if (n > 1) {
          if (inp.pressed.down && s === 0) s = 1;
          else if (inp.pressed.up && s > 0) s = 0;
          else if (inp.pressed.right && s === 1) s = 2;
          else if (inp.pressed.left && s === 2) s = 1;
        }
        if (s !== this.sel) {
          this.sel = s;
          Retro.sound.sfx("move");
        }
        if (inp.pressed.a || inp.pressed.start) this.press(this.buttons()[this.sel].id);
        else if (inp.pressed.b || inp.pressed.select) this.close();
        for (const p of this.sparks) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.06;
          p.vx *= 0.99;
          p.life--;
        }
        this.sparks = this.sparks.filter((p) => p.life > 0);
        if (this.done >= 0 && this.done < 140 && this.t % 3 === 0) this.burst(Retro.W / 2 + (Math.random() - 0.5) * 300, 60 + Math.random() * 60, 6);
      },
      burst(x, y, n) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3.5;
          this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 40 + Math.random() * 40, c: ["#fff6c0", "#ffd23f", "#ff9a3d", "#7dff9a", "#7dd8ff"][i % 5], r: 1.5 + Math.random() * 2 });
        }
      },
      bought() {
        if (this.done >= 0) return;
        this.done = 0;
        this.sel = 0;
        this.status = "";
        Retro.sound.sfx("clear");
        this.burst(Retro.W / 2, 150, 60);
      },
      tap(x, y) {
        const b = this.buttons().find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (b) {
          this.sel = this.buttons().indexOf(b);
          this.press(b.id);
        }
        return true;
      },
      draw() {
        const W = Retro.W, H = Retro.VH, t = this.t;
        const PW = Math.min(600, W - 24), PH = 336, px = (W - PW) / 2, py = (H - PH) / 2;
        const a = Math.min(1, t / 10);
        g.rect(0, 0, W, H, `rgba(6,4,18,${0.8 * a})`);
        ctx.save();
        const k = 0.92 + 0.08 * (1 - Math.pow(1 - a, 3));
        ctx.translate(W / 2, H / 2);
        ctx.scale(k, k);
        ctx.translate(-W / 2, -H / 2);
        ctx.globalAlpha = a;
        // the card: deep violet with a gold frame and a warm glow on top
        const card = g.cached(`shop-card-${Math.round(PW)}`, PW + 20, PH + 20, (c, w, h) => {
          c.translate(10, 10);
          c.shadowColor = "rgba(255,190,60,0.35)";
          c.shadowBlur = 18;
          g.rrect(0, 0, PW, PH, 22, g.lin(0, 0, 0, PH, ["#4a2a10", "#2a1440"], c), null, 0, c);
          c.shadowBlur = 0;
          g.rrect(2, 2, PW - 4, PH - 4, 20, g.lin(0, 0, 0, PH, ["#2e1e5a", "#1a1238", "#120c2a"], c), null, 0, c);
          c.save();
          g.rrPath(c, 2, 2, PW - 4, PH - 4, 20);
          c.clip();
          c.fillStyle = g.rad(PW * 0.25, 0, 10, PW * 0.6, ["rgba(255,200,80,0.28)", "rgba(255,160,40,0)"], c);
          c.fillRect(0, 0, PW, PH);
          c.fillStyle = g.rad(PW * 0.85, PH, 10, PW * 0.5, ["rgba(120,90,255,0.22)", "rgba(80,60,200,0)"], c);
          c.fillRect(0, 0, PW, PH);
          // fine diagonal sheen lines
          c.globalAlpha = 0.035;
          c.strokeStyle = "#fff";
          for (let x = -PH; x < PW; x += 14) {
            c.beginPath();
            c.moveTo(x, PH);
            c.lineTo(x + PH, 0);
            c.stroke();
          }
          c.restore();
          g.rrect(1, 1, PW - 2, PH - 2, 21, null, g.lin(0, 0, PW, PH, ["#fff1b0", "#e0a428", "#8a5410", "#e0a428", "#fff1b0"], c), 2.2, c);
          g.rrect(5, 5, PW - 10, PH - 10, 18, null, "rgba(255,220,140,0.18)", 1, c);
        });
        ctx.drawImage(card, px - 10, py - 10, card.lw, card.lh);
        const lx = px + 18, lw = Math.min(230, PW * 0.42), rx = lx + lw + 36, rw = px + PW - 18 - rx;
        // title
        g.text(this.done >= 0 ? "¡GRACIAS!" : "VERSIÓN COMPLETA", W / 2, py + 34, { max: PW - 40, size: 26, align: "center", color: g.lin(0, py + 20, 0, py + 48, GOLD), stroke: "#3a1a04", strokeWidth: 6 });
        g.text(this.done >= 0 ? "Ya tenés la versión completa de Retro Pack" : Retro.DEMO ? "Seguí jugando en tu celular Android" : "Desbloqueá todo Retro Pack", W / 2, py + 60, { max: PW - 40, size: 13, weight: 600, align: "center", color: "#ffe9a8", shadow: false });
        if (this.done >= 0) this.drawThanks(px, py, PW);
        else {
          // the gold cartridge with the six heroes (tools/art/tienda.js), the
          // price and the buttons on the left; the padlock while it loads
          const bob = Math.sin(t * 0.05) * 2;
          const IS = 108, ix = lx - 8, iy = py + 70 + bob;
          const pic = g.asset("tienda/cartucho", IS, IS);
          if (pic) ctx.drawImage(pic, ix, iy, IS, IS);
          else {
            ctx.globalAlpha = a * (0.5 + 0.2 * Math.sin(t * 0.07));
            g.circle(ix + IS / 2, iy + IS / 2, 34, g.rad(ix + IS / 2, iy + IS / 2, 4, 34, ["rgba(255,220,120,0.6)", "rgba(255,180,40,0)"]));
            ctx.globalAlpha = a;
            ctx.drawImage(goldLock(64, false), ix + 22, iy + 18, 64, 64);
          }
          const price = B.price(), tx = lx + 106, tw = lw - 108;
          if (Retro.DEMO) {
            g.text("Gratis en", tx, py + 98, { max: tw, size: 12, weight: 600, color: "#c8b8ff", shadow: false });
            g.text("Google Play", tx, py + 124, { max: tw, size: 22, color: g.lin(0, py + 110, 0, py + 138, GOLD), stroke: "#3a1a04", strokeWidth: 5 });
            g.text("La completa se compra en la app", tx, py + 146, { max: tw, size: 11, weight: 600, color: "#9fb4ff", shadow: false });
          } else {
          g.text(price ? "Pago único" : "Precio", tx, py + 98, { max: tw, size: 12, weight: 600, color: "#c8b8ff", shadow: false });
          g.text(price || "sin conexión", tx, py + 124, { max: tw, size: price ? 28 : 16, color: price ? g.lin(0, py + 110, 0, py + 138, GOLD) : "#ffb0b8", stroke: price ? "#3a1a04" : undefined, strokeWidth: 5 });
          g.text(price ? "Sin suscripción" : "El precio aparece al conectarse", tx, py + 146, { max: tw, size: 11, weight: 600, color: "#9fb4ff", shadow: false });
          }
          this.drawStatus(lx, py + 178, lw);
          for (const [i, b] of this.buttons().entries()) this.drawButton(b, i === this.sel);
          // what it brings on the right, past a thin golden divider
          g.rect(rx - 18, py + 70, 1, PH - 90, g.lin(0, py + 70, 0, py + PH - 20, ["rgba(255,210,120,0)", "rgba(255,210,120,0.3)", "rgba(255,210,120,0)"]));
          g.text("Incluye", rx, py + 92, { size: 12, weight: 700, color: "#c8b8ff", shadow: false });
          perks.forEach(([txt, col], i) => {
            const y = py + 122 + i * 38;
            g.circle(rx + 12, y, 11, g.rad(rx + 8, y - 4, 1, 13, ["#ffffff", col, "rgba(0,0,0,0.4)"]), "rgba(0,0,0,0.35)", 1);
            ctx.strokeStyle = "#1a1238";
            ctx.lineWidth = 2.4;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(rx + 7, y);
            ctx.lineTo(rx + 11, y + 4);
            ctx.lineTo(rx + 17.5, y - 4);
            ctx.stroke();
            g.text(txt, rx + 32, y + 1, { max: rw - 34, size: 15, weight: 700, color: "#f2f0ff", shadow: false });
          });
        }
        ctx.restore();
        for (const p of this.sparks) {
          ctx.globalAlpha = Math.min(1, p.life / 20);
          g.circle(p.x, p.y, p.r, p.c);
        }
        ctx.globalAlpha = 1;
      },
      drawStatus(x, y, w) {
        const st = this.status, t = this.t;
        if (!st) return;
        const dots = ".".repeat(1 + ((t >> 4) % 3));
        const msg = {
          wait: ["Esperando a Google Play", "#c8d0ff"],
          look: ["Buscando tu compra", "#c8d0ff"],
          pending: ["Pago pendiente: se activa cuando Google Play lo confirme", "#ffd84a"],
          cancel: ["Compra cancelada", "#c8d0ff"],
          error: ["No se pudo completar la compra. Probá de nuevo.", "#ffb0b8"],
          unavailable: ["Google Play no responde. Revisá la conexión.", "#ffb0b8"],
          none: ["No hay una compra en esta cuenta de Google", "#ffb0b8"],
        }[st];
        if (!msg) return;
        const busy = st === "wait" || st === "look";
        g.text(busy ? Retro.T(msg[0]) + dots : msg[0], x + w / 2, y + 12, { max: w, size: 11.5, weight: 600, align: "center", color: msg[1], shadow: false });
      },
      drawButton(b, on) {
        const t = this.t;
        const main = b.id === "buy" || b.id === "play" || b.id === "store";
        if (on) g.rrect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, b.h / 2 + 4, main ? "rgba(255,216,74,0.9)" : "rgba(200,208,255,0.7)");
        g.rrect(b.x, b.y + 3, b.w, b.h, b.h / 2, "rgba(0,0,0,0.4)");
        if (main) {
          g.rrect(b.x, b.y, b.w, b.h, b.h / 2, g.lin(0, b.y, 0, b.y + b.h, ["#fff2a8", "#ffc828", "#e08414", "#b05a08"]), "#7a3e04", 1.5);
          // the shine on top and a gleam that sweeps across
          ctx.save();
          g.rrPath(ctx, b.x, b.y, b.w, b.h, b.h / 2);
          ctx.clip();
          g.rrect(b.x + 6, b.y + 3, b.w - 12, b.h * 0.38, b.h * 0.2, "rgba(255,255,240,0.45)");
          const sx = b.x - 60 + ((t * 3) % (b.w + 200));
          ctx.fillStyle = g.lin(sx, 0, sx + 40, 0, ["rgba(255,255,255,0)", "rgba(255,255,255,0.5)", "rgba(255,255,255,0)"]);
          ctx.beginPath();
          ctx.moveTo(sx, b.y + b.h);
          ctx.lineTo(sx + 20, b.y);
          ctx.lineTo(sx + 46, b.y);
          ctx.lineTo(sx + 26, b.y + b.h);
          ctx.fill();
          ctx.restore();
          const label = b.id === "play" ? "¡A jugar!" : b.id === "store" ? "Ir a Google Play" : this.status === "wait" ? "Abriendo…" : "Comprar";
          g.text(label, b.x + b.w / 2, b.y + b.h / 2 + 1, { max: b.w - 20, size: 20, align: "center", color: "#3a1a04", shadow: false });
        } else {
          g.rrect(b.x, b.y, b.w, b.h, b.h / 2, g.lin(0, b.y, 0, b.y + b.h, ["rgba(255,255,255,0.2)", "rgba(255,255,255,0.08)"]), "rgba(255,255,255,0.3)", 1.2);
          g.text(b.id === "restore" ? "Restaurar compra" : "Volver", b.x + b.w / 2, b.y + b.h / 2 + 1, { max: b.w - 12, size: 12, align: "center", color: "#e8ecff", shadow: false });
        }
      },
      // bought: a row of the golden padlocks springing open, one by one
      drawThanks(px, py, PW) {
        const W = Retro.W, d = this.done, n = 6, sz = 52;
        const gap = Math.min(22, (PW - 40 - n * sz) / (n - 1)), x0 = W / 2 - (n * sz + (n - 1) * gap) / 2;
        for (let i = 0; i < n; i++) {
          const at = 14 + i * 9, open = d >= at;
          const kk = open ? 1 + 0.25 * Math.exp(-(d - at) / 6) * Math.cos((d - at) * 0.6) : 1;
          const x = x0 + i * (sz + gap) + sz / 2, y = py + 150;
          if (open && d - at < 2) this.burst(x, y, 10);
          if (open) {
            ctx.globalAlpha = 0.5;
            g.circle(x, y, sz * 0.7, g.rad(x, y, 2, sz * 0.7, ["rgba(255,230,140,0.8)", "rgba(255,190,60,0)"]));
            ctx.globalAlpha = 1;
          }
          const img = goldLock(sz, open);
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(kk, kk);
          ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
          g.text(Retro.games[i] ? Retro.games[i].title : "", x, y + sz / 2 + 14, { max: sz + gap, size: 10.5, weight: 700, align: "center", color: open ? "#ffe9a8" : "#8890c0", shadow: false });
        }
        g.text(Retro.T("Los {n} niveles y el modo HARDCORE ya están abiertos", { n: levels }), W / 2, py + 240, { max: PW - 40, size: 14, weight: 600, align: "center", color: "#7dff9a", shadow: false });
        for (const [i, b] of this.buttons().entries()) this.drawButton(b, i === this.sel);
      },
    };
    sh.hear = (what, v) => {
      if (what === "state") {
        if (v === "full") sh.bought();
        else if (v === "pending") sh.say("pending");
      } else if (what === "buy") {
        if (v === "ok") B.full() ? sh.bought() : sh.say("wait");
        else sh.say(v);
      }
    };
    B.on(sh.hear);
    Retro.overlay = sh;
  };

  Retro.menu = menu;
  Retro.boot();
  // the heroes of the loading screens, ready before a game is picked
  Retro.loadRunners();
})();
