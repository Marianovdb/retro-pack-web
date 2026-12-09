// Retro Pack engine: screen scaling, drawing helpers, input, chiptune audio,
// scenes and the shared game runner (pause / game over / high scores).
(function () {
  "use strict";

  const VH = 360; // logical height; logical width follows the screen aspect
  const MIN_W = 480;
  const Retro = (window.Retro = { VH, H: VH, W: 640, scale: 1, games: [], frame: 0 });

  // ---------------------------------------------------------------- utils
  const U = (Retro.U = {
    rnd: (a, b) => a + Math.random() * (b - a),
    irnd: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    chance: (p) => Math.random() < p,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
    overlap: (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y,
    pad: (n, len) => String(Math.max(0, Math.floor(n))).padStart(len, "0"),
  });

  // ---------------------------------------------------------------- screen
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  Retro.ctx = ctx;
  let offsetY = 0;

  let sized = "";
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    // the app is locked in landscape, but Android turns the page upright for
    // a moment on its way to and back from the background: that size is let
    // be (making every sprite again for it, twice, stalled the game)
    if (window.AndroidStore && ch > cw && sized) return;
    // the same size again: nothing to make again
    const key = cw + "x" + ch + "@" + dpr;
    if (key === sized) return;
    sized = key;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + "px";
    canvas.style.height = ch + "px";
    let scale = canvas.height / VH;
    if (canvas.width / scale < MIN_W) scale = canvas.width / MIN_W;
    Retro.scale = scale;
    Retro.W = canvas.width / scale;
    offsetY = (canvas.height - VH * scale) / 2;
    cache.clear();
    if (scene && scene.resize) scene.resize();
  }
  window.addEventListener("resize", resize);

  // Screen pixel -> logical coordinates
  Retro.toLogical = (clientX, clientY) => {
    const k = canvas.width / window.innerWidth;
    return { x: (clientX * k) / Retro.scale, y: (clientY * k - offsetY) / Retro.scale };
  };

  // Where the on-screen D-pad and A/B buttons are, in logical units: l and r
  // bound the band between them (a centred play field that fits in it never
  // goes under them), padTop and abTop are the top edges of the D-pad and of
  // the A/B pair. Null while they're hidden. Measured again only when the
  // window, the size picked in Options or their visibility change.
  let ctlKey = "", ctlBox = null;
  function controlsBox() {
    const el = document.getElementById("controls");
    if (!el) return null;
    const key = `${window.innerWidth}x${window.innerHeight}:${el.className}:${el.style.getPropertyValue("--k")}`;
    if (key === ctlKey) return ctlBox;
    ctlKey = key;
    ctlBox = null;
    if (el.classList.contains("hidden")) return null;
    const box = (id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      const a = Retro.toLogical(r.left, r.top), b = Retro.toLogical(r.right, r.bottom);
      return { l: a.x, t: a.y, r: b.x, b: b.y };
    };
    const pad = box("dpad"), A = box("btnA"), B = box("btnB");
    if (pad.r <= pad.l) return null;
    ctlBox = { l: pad.r + 6, r: Math.min(A.l, B.l) - 6, padTop: pad.t, abTop: Math.min(A.t, B.t) };
    return ctlBox;
  }
  Retro.controlsBox = controlsBox;

  // Free horizontal span (logical units) between the top-left and top-right
  // on-screen buttons.
  function safeTop() {
    const W = Retro.W;
    const k = canvas.width / window.innerWidth / Retro.scale;
    const tl = document.getElementById("tl").getBoundingClientRect();
    const tr = document.getElementById("tr").getBoundingClientRect();
    const l = tl.width ? tl.right * k + 8 : 8;
    const r = tr.width ? tr.left * k - 8 : W - 8;
    return r - l > 120 ? [l, r] : [8, W - 8];
  }

  // ---------------------------------------------------------------- drawing
  // Pre-rendered shapes, drawn once at device resolution and reused.
  const cache = new Map();
  // sprites made since the last frame (see g.cached and loop)
  const made = [];
  // g.text's drawing, on any canvas (str already translated)
  function textOn(c, str, x, y, o) {
    const size = o.size || 16;
    c.font = `${o.weight || 700} ${size}px ${font}, system-ui, sans-serif`;
    c.textAlign = o.align || "left";
    c.textBaseline = o.baseline || "middle";
    if (o.shadow !== false) {
      c.fillStyle = o.shadowColor || "rgba(0,0,0,0.45)";
      c.fillText(str, x, y + Math.max(1.5, size * 0.08), o.max);
    }
    if (o.stroke && o.ring) {
      // the outline as the text filled around it (two rings of copies): a
      // thick stroke of big letters is slow to paint the first time (the
      // level's banner, a stall as the level starts), filled letters aren't
      const r = (o.strokeWidth || size * 0.18) / 2;
      c.fillStyle = o.stroke;
      for (const [k, n] of [[1, 16], [0.5, 8]])
        for (let i = 0; i < n; i++) {
          const a = ((i + k) / n) * Math.PI * 2;
          c.fillText(str, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, o.max);
        }
    } else if (o.stroke) {
      c.lineJoin = "round";
      c.lineWidth = o.strokeWidth || size * 0.18;
      c.strokeStyle = o.stroke;
      c.strokeText(str, x, y, o.max);
    }
    c.fillStyle = o.color || "#fff";
    c.fillText(str, x, y, o.max);
  }
  // the last banners, drawn once (a big outlined text growing in is costly to
  // draw again every frame: a stall as a level starts on the phone)
  const banners = new Map();
  // text widths measured (forgotten when a font arrives: they change)
  const widths = new Map();
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", () => widths.clear());
  // the banner on screen: when it was last drawn, and whether a key took it off
  let bannerAt = -99, bannerId = "", bannerOff = false, bannerWait = "";
  const g = (Retro.g = {
    ctx,
    // Draws fn(ctx) into an offscreen canvas of logical size w x h (cached by key).
    cached(key, w, h, fn) {
      let c = cache.get(key);
      if (!c) {
        c = document.createElement("canvas");
        const s = Retro.scale;
        c.width = Math.max(1, Math.ceil(w * s));
        c.height = Math.max(1, Math.ceil(h * s));
        const x = c.getContext("2d");
        x.scale(s, s);
        const t0 = performance.now();
        fn(x, w, h);
        // noted for the diagnostic log: what a slow frame was busy making
        if (made.length < 60) made.push([key, performance.now() - t0]);
        c.lw = w;
        c.lh = h;
        cache.set(key, c);
      }
      return c;
    },
    // Lets go of the cached drawings whose key starts with prefix
    forget(prefix) {
      clearCache(prefix);
    },
    // A sprite standing with its feet at (x, y) on its own shadow (the
    // characters of the endings); same options as sprite
    stand(img, x, y, opt) {
      if (!img) return;
      g.shadow(x, y, img.lw * 0.34, img.lw * 0.08, 0.4);
      g.sprite(img, x, y - img.lh / 2, opt);
    },
    // Draw a cached sprite centred at (x, y), optional rotation / flip / alpha.
    sprite(img, x, y, opt) {
      const w = img.lw, h = img.lh;
      if (!opt) {
        ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
        return;
      }
      ctx.save();
      ctx.translate(x, y);
      if (opt.rot) ctx.rotate(opt.rot);
      if (opt.flip) ctx.scale(-1, 1);
      if (opt.sx || opt.sy) ctx.scale(opt.sx || 1, opt.sy || 1);
      if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    },
    rrPath(c, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    },
    rect(x, y, w, h, fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
    },
    rrect(x, y, w, h, r, fill, stroke, lw, c) {
      c = c || ctx;
      g.rrPath(c, x, y, w, h, r);
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = lw || 1;
        c.stroke();
      }
    },
    circle(x, y, r, fill, stroke, lw, c) {
      c = c || ctx;
      c.beginPath();
      c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = lw || 1;
        c.stroke();
      }
    },
    ellipse(x, y, rx, ry, fill, c) {
      c = c || ctx;
      c.beginPath();
      c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
    },
    lin(x0, y0, x1, y1, stops, c) {
      const gr = (c || ctx).createLinearGradient(x0, y0, x1, y1);
      stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
      return gr;
    },
    rad(x, y, r0, r1, stops, c) {
      const gr = (c || ctx).createRadialGradient(x, y, r0, x, y, r1);
      stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
      return gr;
    },
    // Soft ground shadow under an object
    shadow(x, y, rx, ry, a) {
      g.ellipse(x, y, rx, ry, `rgba(0,0,0,${a === undefined ? 0.25 : a})`);
    },
    // o.max: the widest it may be, squeezed to fit (translations run
    // longer); g.textMax, set by a panel for the rest of the frame, is the
    // default
    text(str, x, y, o) {
      o = o || {};
      if (o.max === undefined && g.textMax) o = Object.assign({}, o, { max: g.textMax });
      textOn(ctx, T(str), x, y, o);
    },
    // (remembered: the HUD measures the same few texts every frame)
    textWidth(str, size, weight) {
      const s = T(str), key = (weight || 700) + "|" + size + "|" + s;
      let w = widths.get(key);
      if (w === undefined) {
        ctx.font = `${weight || 700} ${size}px ${font}, system-ui, sans-serif`;
        w = ctx.measureText(s).width;
        if (widths.size > 400) widths.clear();
        widths.set(key, w);
      }
      return w;
    },
    // Translucent rounded panel
    panel(x, y, w, h, o) {
      o = o || {};
      g.rrect(x, y + 4, w, h, o.r || 18, "rgba(0,0,0,0.3)");
      g.rrect(x, y, w, h, o.r || 18, o.fill || "rgba(20,24,48,0.88)", o.stroke || "rgba(255,255,255,0.18)", 2);
    },
    // HUD chip: label + value
    chip(x, y, label, value, color, align) {
      const lw = g.textWidth(label, 11, 600);
      const vw = g.textWidth(value, 17);
      const w = Math.max(lw, vw) + 24;
      if (align === "right") x -= w;
      else if (align === "center") x -= w / 2;
      g.rrect(x, y, w, 38, 12, "rgba(12,14,38,0.6)");
      g.text(label, x + w / 2, y + 11, { size: 11, weight: 600, align: "center", color: color || "#9fb4ff", shadow: false });
      g.text(value, x + w / 2, y + 26, { size: 17, align: "center", shadow: false });
      return w;
    },
    chipWidth(label, value) {
      return Math.max(g.textWidth(label, 11, 600), g.textWidth(value, 17)) + 24;
    },
    // The illustrated surroundings of a centred play field, full screen and
    // behind it (like SUPERNOVA's skies): an illustration (name: "game/art",
    // w x h its own size) scaled to cover the screen, drifting slowly with t,
    // dimmed by `dim` (0-1) so the field stands out. Returns false while it
    // isn't loaded, so the game can paint its plain background instead.
    backdrop(name, t, o) {
      const img = g.backdropImg(name, o);
      if (!img) return false;
      const W = Retro.W, H = VH, pad = 40;
      ctx.drawImage(img, -pad / 2 + Math.sin(t * 0.002) * (pad / 2), 0, W + pad, H);
      return true;
    },
    // the backdrop's picture, made once for the screen's size
    backdropImg(name, o) {
      o = o || {};
      const src = Retro.assets.get(name, o.pal);
      if (!src) return null;
      const W = Retro.W, H = VH, w = o.w || 480, h = o.h || 360, pad = 40, dim = o.dim ?? 0.35;
      return g.cached(`bd:${name}@${o.pal || ""}-${Math.round(W)}-${dim}`, W + pad, H, (c) => {
        const k = Math.max((W + pad) / w, H / h);
        c.drawImage(src, (W + pad - w * k) / 2, (H - h * k) / 2, w * k, h * k);
        c.fillStyle = `rgba(4,4,12,${dim})`;
        c.fillRect(0, 0, W + pad, H);
        // darker towards the edges of the screen
        const v = c.createRadialGradient((W + pad) / 2, H / 2, H * 0.3, (W + pad) / 2, H / 2, W * 0.7);
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(1, "rgba(0,0,0,0.45)");
        c.fillStyle = v;
        c.fillRect(0, 0, W + pad, H);
      });
    },
    // Little things floating over a backdrop (dust, embers, bubbles, ash):
    // n of them, drifting up (or down with vy < 0) and sideways, each at its
    // own pace; no state of their own, so they cost nothing to keep
    motes(t, n, col, o) {
      o = o || {};
      const W = Retro.W, H = VH, vy = o.vy ?? 0.25, r = o.r || 1.4;
      for (let i = 0; i < n; i++) {
        const sp = 0.5 + ((i * 37) % 10) / 10;
        const x = (((i * 131.7 + Math.sin(t * 0.01 + i) * 14) % W) + W) % W;
        const y = ((((i * 89.3 - t * vy * sp) % (H + 20)) + H + 20) % (H + 20)) - 10;
        ctx.globalAlpha = (o.alpha ?? 0.6) * (0.5 + 0.5 * Math.sin(t * 0.03 + i * 1.7));
        g.circle(x, y, r * (0.6 + sp * 0.5), Array.isArray(col) ? col[i % col.length] : col);
      }
      ctx.globalAlpha = 1;
    },
    // How much a centred play field fw wide (its frame included) has to
    // shrink to fit between the on-screen D-pad and A/B buttons, so nothing
    // of the game goes under them: 1 when it fits or they're hidden.
    fieldK(fw) {
      const c = controlsBox();
      if (!c) return 1;
      const half = Math.min(Retro.W / 2 - c.l, c.r - Retro.W / 2);
      return U.clamp((2 * half) / fw, 0.5, 1);
    },
    // Scales what's drawn next by k around the centre of the screen (the
    // field shrunk by fieldK); the caller saves and restores the context.
    zoom(k) {
      if (k === 1) return;
      ctx.translate(Retro.W / 2, VH / 2);
      ctx.scale(k, k);
      ctx.translate(-Retro.W / 2, -VH / 2);
    },
    // HUD for games with a centred, fixed-size field (fx, fw before zoom(k)):
    // chips stacked in the side columns, above the on-screen controls (in two
    // columns, closer together if need be), or in a row along the top when
    // the sides are too narrow. items: [label, value, color]. Returns the next
    // free spot in the right-hand column, { x, y, w }, or null.
    sideHud(fx, fw, left, right, k) {
      const W = Retro.W;
      if (k && k !== 1) (fx = W / 2 - (W / 2 - fx) * k), (fw *= k);
      if (fx < 92) {
        g.topHud(left.concat(right).filter((it) => it[0] !== "RÉCORD"), 2);
        return null;
      }
      const c = controlsBox();
      const Y0 = 60, CH = 38;
      const column = (items, x0, x1, bottom) => {
        const mid = (x0 + x1) / 2, ws = items.map((it) => g.chipWidth(it[0], it[1]));
        const tall = (n) => (n - 1) * 46 + CH;
        const width = (r) => r.reduce((a, i) => a + ws[i], 0) + 8 * (r.length - 1);
        // one chip under the other; in pairs when that reaches the controls
        // and the pairs fit; shrunk if even so they don't
        let rows = items.map((_, i) => [i]);
        if (Y0 + tall(rows.length) > bottom - 6) {
          const pairs = [];
          for (let i = 0; i < items.length; i += 2) pairs.push(i + 1 < items.length ? [i, i + 1] : [i]);
          if (pairs.every((r) => width(r) <= x1 - x0 - 8)) rows = pairs;
        }
        const s = U.clamp((bottom - 6 - Y0) / tall(rows.length), 0.6, 1);
        rows.forEach((r, j) => {
          let x = mid - (width(r) * s) / 2;
          for (const i of r) {
            ctx.save();
            ctx.translate(x, Y0 + j * 46 * s);
            ctx.scale(s, s);
            g.chip(0, 0, items[i][0], items[i][1], items[i][2]);
            ctx.restore();
            x += (ws[i] + 8) * s;
          }
        });
        return { x: mid, y: Y0 + rows.length * 46 * s, w: x1 - x0 };
      };
      column(left, 0, fx, c ? c.padTop : VH);
      return column(right, fx + fw, W, c ? c.abTop : VH);
    },
    // Row of chips along the top, fitted between the on-screen buttons
    topHud(items, y) {
      const [l, r] = safeTop();
      const gap = 6;
      const ws = items.map((it) => g.chipWidth(it[0], it[1]));
      const total = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
      const k = Math.min(1, (r - l) / total);
      const half = (total * k) / 2;
      const cx = U.clamp(Retro.W / 2, l + half, r - half);
      ctx.save();
      ctx.translate(cx - half, y === undefined ? 6 : y);
      ctx.scale(k, k);
      let x = 0;
      items.forEach((it, i) => {
        g.chip(x, 0, it[0], it[1], it[2]);
        x += ws[i] + gap;
      });
      ctx.restore();
    },
    // Big centred banner text ("OLEADA 2", "¡LISTO!")
    banner(text, sub, t, subColor) {
      // a new banner (none the frame before, or another text) shows again
      const id = text + "|" + sub;
      if (Retro.frame - bannerAt > 6 || id !== bannerId) bannerOff = false;
      bannerAt = Retro.frame;
      bannerId = id;
      if (bannerOff) return;
      const W = Retro.W;
      const k = t === undefined ? 1 : Math.min(1, t / 12);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(W / 2, 170);
      ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
      const main = { size: 38, align: "center", color: "#ffd84a", stroke: "rgba(40,20,60,0.85)", strokeWidth: 8, max: W - 40 };
      const small = sub && { size: 16, weight: 600, align: "center", color: subColor || "#fff", stroke: "rgba(40,20,60,0.85)", strokeWidth: 5, max: W - 40 };
      const a = T(text), b = sub ? T(sub) : "";
      // drawn once, until the font has arrived (or it'd keep the fallback)
      if (document.fonts && document.fonts.status !== "loaded") {
        textOn(ctx, a, 0, 0, main);
        if (small) textOn(ctx, b, 0, 36, small);
      } else {
        const key = [a, b, subColor, W, Retro.scale, font].join("|");
        let img = banners.get(key);
        // a new one is only made from its second frame (the first frame of a
        // level has enough to do already), and shown from its third
        if (!img && bannerWait !== key) {
          bannerWait = key;
          ctx.restore();
          return;
        }
        if (!img) {
          const s = Retro.scale, h = 100;
          img = document.createElement("canvas");
          img.width = Math.ceil(W * s);
          img.height = Math.ceil(h * s);
          const c = img.getContext("2d");
          c.scale(s, s);
          textOn(c, a, W / 2, 40, { ...main, ring: true });
          if (small) textOn(c, b, W / 2, 76, { ...small, ring: true });
          if (banners.size >= 6) banners.delete(banners.keys().next().value);
          banners.set(key, img);
          // painted now (its corner, a clear pixel: the browser only paints
          // a canvas when it is drawn somewhere)
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = 1;
          ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
          ctx.restore();
          ctx.restore();
          return;
        }
        ctx.drawImage(img, -W / 2, -40, W, 100);
      }
      ctx.restore();
    },
    // An SVG illustration from web/assets, rasterised once at device scale
    // into the sprite cache (w x h logical). pal picks one of the palettes the
    // asset was loaded with. Returns null until it has loaded (or if it never
    // does), so callers fall back to their code-drawn sprite.
    asset(name, w, h, pal) {
      const sp = assets.imgs.get(pal ? name + "@" + pal : name);
      if (!sp) return assets.miss(name);
      return g.cached(`svg:${name}@${pal || ""}:${w}x${h}`, w, h, (c) => (sp.page ? c.drawImage(sp.page, sp.x, sp.y, sp.w, sp.h, 0, 0, w, h) : c.drawImage(sp, 0, 0, w, h)));
    },
  });

  // ---------------------------------------------------------------- SVG assets
  // Hand-drawn illustrations live in web/assets/<game>/<name>.svg; each game
  // lists its own in Retro.ASSETS[<game>] (web/assets/<game>.js), names that
  // folder in its def (art: "<game>") and draws them as
  // g.asset("<game>/<name>", w, h). Colours that change with the theme are
  // CSS variables (--c1, --c2…) declared in the SVG's <style>; a palette
  // overrides them before the image is decoded, so one drawing serves every
  // level, wing or sector.
  // The SVGs are the source: tools/art/atlas.js packs them (and their
  // palette variants) into WebP sprite sheets, and the game loads those. A
  // live SVG image is a whole document for the browser, and hundreds of them
  // slow the phone to a crawl; without sheets, every SVG is rasterised once
  // and let go. Only the game being played keeps its art.
  const assets = (Retro.assets = {
    imgs: new Map(),
    // palettes[game][name] = { pal: { c1: "#…", … }, … }
    palettes: {},
    // one promise per game folder, once it started loading
    games: {},
    loaded: {},
    // the games whose art was asked for before it was in: what was drawn
    // instead (with code) is in the cache, and goes when the art arrives
    missed: {},
    miss(name) {
      assets.missed[name.slice(0, name.indexOf("/"))] = true;
      return null;
    },
    // [done, total] of the game loading now, for the loading screen
    progress: [0, 0],
    // a sprite on its own canvas (at the sheet's resolution), for drawing
    // into other cached canvases
    get(name, pal) {
      const key = pal ? name + "@" + pal : name;
      const sp = assets.imgs.get(key);
      if (!sp) return assets.miss(name);
      if (!sp.page) return sp;
      if (!sp.canvas) {
        sp.canvas = document.createElement("canvas");
        sp.canvas.width = sp.w;
        sp.canvas.height = sp.h;
        sp.canvas.getContext("2d").drawImage(sp.page, sp.x, sp.y, sp.w, sp.h, 0, 0, sp.w, sp.h);
      }
      return sp.canvas;
    },
    // Loads every asset of the given games (each game only once); resolves
    // when done or after `wait` ms, whichever comes first (late ones keep
    // loading meanwhile).
    load(ids, wait) {
      const done = Promise.all(ids.map((id) => assets.games[id] || (assets.games[id] = loadGame(id))));
      return wait ? Promise.race([done, new Promise((r) => setTimeout(r, wait))]) : done;
    },
    // Lets go of a game's art (bitmaps and the sprites cut from them).
    unload(id) {
      if (!assets.games[id]) return;
      delete assets.games[id];
      delete assets.loaded[id];
      for (const k of [...assets.imgs.keys()]) if (k.startsWith(id + "/")) assets.imgs.delete(k);
      clearCache("svg:" + id + "/");
      clearCache("bd:" + id + "/");
    },
  });
  function clearCache(prefix) {
    for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
  }
  // what was drawn with code while some art was missing (the illustrations
  // themselves, svg: and bd:, are only ever made from art that is there)
  function clearFallbacks() {
    for (const k of [...cache.keys()]) if (!k.startsWith("svg:") && !k.startsWith("bd:")) cache.delete(k);
  }
  // A few at a time, yielding between batches, so the page keeps drawing.
  function loadGame(id) {
    const entry = (Retro.ASSETS && Retro.ASSETS[id]) || [];
    if (entry.sprites) return loadSheets(id, entry);
    const list = entry;
    const jobs = [];
    for (const name of list) {
      const pals = (assets.palettes[id] || {})[name];
      jobs.push([name, pals]);
    }
    assets.progress = [0, jobs.length];
    let next = 0;
    const one = () => {
      if (next >= jobs.length) return Promise.resolve();
      const [name, pals] = jobs[next++];
      const key = id + "/" + name;
      return fetchText(`assets/${id}/${name}.svg`)
        .then(async (svg) => {
          await raster(key, svg);
          for (const p in pals || {}) await raster(key + "@" + p, recolor(svg, pals[p]));
        }, () => null)
        .then(() => {
          assets.progress[0]++;
          // let a frame through now and then
          return next % 6 === 0 ? new Promise((r) => setTimeout(r, 0)) : null;
        })
        .then(one);
    };
    // sprites drawn with the code fallback are redrawn with the art
    return Promise.all([one(), one(), one()]).then(() => {
      assets.loaded[id] = true;
      // (only then, and only those: wiping it all makes everything be drawn
      // again, a stall)
      if (assets.missed[id]) clearFallbacks(), delete assets.missed[id];
    });
  }
  // the sprite sheets: a few images, then every sprite is a rectangle of one
  function loadSheets(id, m) {
    const base = assets.base || "";
    assets.progress = [0, m.pages];
    const pages = [];
    const jobs = [];
    for (let i = 0; i < m.pages; i++)
      jobs.push(new Promise((ok) => {
        const img = new Image();
        img.onload = () => {
          pages[i] = img;
          // decoded now, off the main thread: otherwise the browser decodes
          // the sheet the first time it's drawn, a stall in the game's first
          // frames
          const decoded = img.decode ? img.decode().catch(() => null) : Promise.resolve();
          decoded.then(() => {
            assets.progress[0]++;
            ok();
          });
        };
        img.onerror = () => {
          if (window.retroLog) retroLog.asset(`assets/${id}/hoja${i + 1}.webp`);
          ok();
        };
        img.src = `${base}assets/${id}/hoja${i + 1}.webp`;
      }));
    return Promise.all(jobs).then(() => {
      // and handed to the GPU once, behind the loading screen (a single pixel
      // of each sheet, painted over by the next frame)
      for (const p of pages) if (p) ctx.drawImage(p, 0, 0, 1, 1, 0, 0, 1, 1);
      for (const key in m.sprites) {
        const [p, x, y, w, h] = m.sprites[key];
        if (pages[p]) assets.imgs.set(id + "/" + key, { page: pages[p], x, y, w, h });
      }
      assets.loaded[id] = true;
      // (only then, and only those: wiping it all makes everything be drawn
      // again, a stall)
      if (assets.missed[id]) clearFallbacks(), delete assets.missed[id];
    });
  }
  // XHR rather than fetch: it also works when the page is opened from disk
  function fetchText(url) {
    const base = assets.base || "";
    return new Promise((ok, fail) => {
      const x = new XMLHttpRequest();
      x.open("GET", base + url);
      x.onload = () => (x.status === 200 || (x.status === 0 && x.responseText) ? ok(x.responseText) : fail());
      x.onerror = () => {
        if (window.retroLog) retroLog.asset(url);
        fail();
      };
      x.send();
    });
  }
  function recolor(svg, pal) {
    const vars = Object.keys(pal).map((k) => `--${k}:${pal[k]}`).join(";");
    return svg.replace(/<\/svg>\s*$/, `<style>svg{${vars}}</style></svg>`);
  }
  // Decodes the SVG, draws it into a canvas at up to twice its own size
  // (enough for the device scale, at most 2048 px a side) and drops the SVG.
  function raster(key, svg) {
    return new Promise((ok) => {
      const img = new Image();
      // a blob URL is cheaper, but pages opened from disk can't load them
      const blob = location.protocol !== "file:";
      const url = blob ? URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })) : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      const done = () => {
        if (blob) URL.revokeObjectURL(url);
        img.onload = img.onerror = null;
        img.src = "";
        ok();
      };
      img.onload = () => {
        const w = img.width || 64, h = img.height || 64;
        const k = Math.min(Retro.assets.rasterScale || Math.max(1, Math.min(2, Retro.scale)), 2048 / w, 2048 / h);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k));
        c.height = Math.max(1, Math.round(h * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        assets.imgs.set(key, c);
        done();
      };
      img.onerror = done;
      img.src = url;
    });
  }

  // ---------------------------------------------------------------- warm-up
  // The first frame of a level draws every sprite at its size for the first
  // time: dozens of new canvases at once, a stall of half a second on the
  // phone. Retro.WARM (web/assets/warm.js, written by tools/warm.js) lists,
  // per game and level, what a level draws in its first seconds: those are
  // made ahead, a few milliseconds per frame — the level about to start while
  // the menu or the loading screen is still up, the next one while you play.
  //   entries: "a|name|w|h|pal" (g.asset), "g|name|pal" (assets.get),
  //            "b|name|pal|w|h|dim" (g.backdrop)
  const warm = { queue: [], then: null };
  // queued, unless it is already made
  function warmAdd(art, e) {
    const [k, n, a, b, c, d] = e.split("|");
    const name = art + "/" + n;
    const made =
      k === "a" ? cache.has(`svg:${name}@${c}:${a}x${b}`)
      : k === "g" ? !!(assets.imgs.get(a ? name + "@" + a : name) || {}).canvas
      : cache.has(`bd:${name}@${a}-${Math.round(Retro.W)}-${d === "" ? 0.35 : +d}`);
    if (!made) warm.queue.push([art, e]);
  }
  Retro.warm = (art, level) => {
    const w = Retro.WARM && Retro.WARM[art];
    const list = w && w.l[level];
    if (list) for (const i of list) warmAdd(art, w.e[i]);
  };
  // every sprite of the game any level draws first (small ones; the
  // backdrops, screen-sized, only for their level): levels pick some of
  // their tiles at random, and the list can't know which
  Retro.warmAll = (art) => {
    const w = Retro.WARM && Retro.WARM[art];
    if (w) for (const e of w.e) if (e[0] === "a") warmAdd(art, e);
  };
  function warmOne(art, e) {
    if (!assets.loaded[art]) return;
    const [k, n, a, b, c, d] = e.split("|");
    const name = art + "/" + n;
    const img =
      k === "a" ? g.asset(name, +a, +b, c || undefined)
      : k === "g" ? assets.get(name, a || undefined)
      : k === "b" ? g.backdropImg(name, { pal: a || undefined, w: +b || undefined, h: +c || undefined, dim: d === "" ? undefined : +d })
      : null;
    // drawn once (a pixel, painted over by the frame): the browser only
    // really paints a canvas the first time it is drawn somewhere, and dozens
    // of those at once are the stall again
    if (img) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
      ctx.restore();
    }
  }
  // makes queued ones for about ms milliseconds (one at least); once they're
  // all made, what waited for them goes on, in a frame of its own
  function warmSome(ms) {
    if (!warm.queue.length) {
      const f = warm.then;
      warm.then = null;
      return f && f();
    }
    const t = performance.now();
    do warmOne(...warm.queue.shift());
    while (warm.queue.length && performance.now() - t < ms);
  }

  // ---------------------------------------------------------------- particles
  class Particles {
    constructor() {
      this.list = [];
    }
    burst(x, y, n, colors, o) {
      o = o || {};
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = U.rnd(o.min || 0.5, o.speed || 3);
        this.list.push({
          x, y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0),
          life: U.rnd(0.6, 1) * (o.life || 40), max: o.life || 40,
          r: U.rnd(o.rmin || 1.5, o.r || 4),
          c: U.pick(colors),
          g: o.gravity || 0,
          drag: o.drag || 0.95,
        });
      }
    }
    update() {
      const l = this.list;
      for (let i = l.length - 1; i >= 0; i--) {
        const p = l[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.g;
        if (--p.life <= 0) l.splice(i, 1);
      }
    }
    draw(ox, oy) {
      ox = ox || 0;
      oy = oy || 0;
      for (const p of this.list) {
        const t = p.life / p.max;
        ctx.globalAlpha = Math.min(1, t * 1.5);
        g.circle(p.x + ox, p.y + oy, p.r * (0.4 + t * 0.6), p.c);
      }
      ctx.globalAlpha = 1;
    }
  }
  Retro.Particles = Particles;

  // Floating score labels
  class Floaters {
    constructor() {
      this.list = [];
    }
    add(x, y, text, color) {
      this.list.push({ x, y, text, color: color || "#fff", life: 50 });
    }
    update() {
      this.list = this.list.filter((f) => (f.y -= 0.6, --f.life > 0));
    }
    draw(ox, oy) {
      for (const f of this.list) {
        ctx.globalAlpha = Math.min(1, f.life / 20);
        g.text(f.text, f.x + (ox || 0), f.y + (oy || 0), { size: 13, align: "center", color: f.color });
      }
      ctx.globalAlpha = 1;
    }
  }
  Retro.Floaters = Floaters;

  // ---------------------------------------------------------------- storage
  // Kept in memory, in localStorage and, inside the Android app, in the
  // app's own preferences (written to disk at once), which survive app
  // updates even if the WebView had not flushed localStorage yet.
  const PREFIX = "retropack.";
  const native = window.AndroidStore;
  const mem = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) mem[k.slice(PREFIX.length)] = localStorage.getItem(k);
    }
  } catch (e) {}
  if (native) {
    try {
      const saved = JSON.parse(native.load() || "{}");
      for (const k in saved) mem[k] = saved[k];
      // copy over what only localStorage had (progress from older versions)
      for (const k in mem) if (!(k in saved)) native.save(k, mem[k]);
    } catch (e) {}
  }
  const store = (Retro.store = {
    get(k, d) {
      if (!(k in mem)) return d;
      try {
        return JSON.parse(mem[k]);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      const s = JSON.stringify(v);
      if (window.retroLog && mem[k] !== s) retroLog.store(k, s);
      mem[k] = s;
      try {
        localStorage.setItem(PREFIX + k, s);
      } catch (e) {}
      if (native) {
        try {
          native.save(k, s);
        } catch (e) {}
      }
    },
    keys: () => Object.keys(mem),
  });
  // the games used to have other ids: carry their records, levels reached
  // and hardcore saves over to the new ones (the old keys are left unused)
  const OLD_IDS = { dinamita: "darkcave", encastre: "building", enjambre: "supernova", gloton: "slime", ladrillos: "castles", tanques: "wars" };
  for (const k of store.keys()) {
    const m = /^(hi\.|lvl\.)?([a-z]+)(\..*)?$/.exec(k);
    if (!m || !OLD_IDS[m[2]] || !(m[1] || m[3])) continue;
    const nk = (m[1] || "") + OLD_IDS[m[2]] + (m[3] || "");
    if (!(nk in mem)) store.set(nk, store.get(k, null));
  }
  Retro.hiscore = (id) => store.get("hi." + id, 0);

  // ---------------------------------------------------------------- languages
  // Every text is written in Spanish and looked up, by that same text, in the
  // dictionary of the language in use (web/lang/<code>.js fills
  // Retro.LANG[code]); what isn't there stays in Spanish. {name} marks are
  // filled from vals. g.text, g.chip and g.banner translate what they draw,
  // so a fixed text needs nothing; one built with numbers or names goes
  // through T with its marks: T("OLEADA {n}", { n: st.wave }).
  const LANGS = { es: "Español", en: "English", pt: "Português", fr: "Français", it: "Italiano", de: "Deutsch", nl: "Nederlands", pl: "Polski", tr: "Türkçe", id: "Indonesia", ro: "Română", sv: "Svenska" };
  Retro.LANGS = LANGS;
  Retro.LANG = Retro.LANG || {};
  // the phone's first language among ours (the Android WebView reports the system's)
  function phoneLang() {
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (const l of list) {
      const c = String(l).slice(0, 2).toLowerCase();
      if (LANGS[c]) return c;
    }
    return null;
  }
  // the one picked in Options, else the phone's; none: asked on the first start
  let lang = store.get("lang", null) || phoneLang();
  const T = (Retro.T = (s, vals) => {
    if (typeof s !== "string") return s;
    const d = lang && lang !== "es" && Retro.LANG[lang];
    let t = (d && d[s]) || s;
    if (vals) t = t.replace(/\{(\w+)\}/g, (m, k) => (k in vals ? vals[k] : m));
    return t;
  });
  Retro.lang = () => lang;
  // the game's font, Fredoka, lacks the letters of these: Baloo 2 instead (web/index.html)
  const OWN_FONT = { pl: 1, tr: 1, ro: 1 };
  let font = "Fredoka";
  const setFont = () => {
    font = lang && OWN_FONT[lang] ? '"Baloo 2"' : "Fredoka";
    document.body.style.fontFamily = font + ", system-ui, sans-serif";
  };

  // ---------------------------------------------------------------- audio
  // Chiptune synth: pulse waves (12.5/25/50% duty), triangle and noise,
  // like the NES 2A03. Songs are step sequences scheduled ahead of time.
  const Sound = (Retro.sound = {
    ac: null,
    // music and sound effects have their own switch and volume (0..1); an old
    // "sound off" setting from before they were split mutes both
    musicOn: store.get("music.on", store.get("sound", true)),
    sfxOn: store.get("sfx.on", store.get("sound", true)),
    musicVol: store.get("music.vol", 1),
    sfxVol: store.get("sfx.vol", 1),
    song: null,
    init() {
      if (this.ac) {
        if (this.ac.state === "suspended") this.ac.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = (this.ac = new AC());
      this.master = ac.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(ac.destination);
      this.musicBus = ac.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus = ac.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.gain.value = this.musicGain();
      this.sfxBus.gain.value = this.sfxGain();
      this.waves = {};
      for (const [name, duty] of [["p12", 0.125], ["p25", 0.25], ["p50", 0.5]]) {
        const n = 48;
        const re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
        this.waves[name] = ac.createPeriodicWave(re, im);
      }
      // Triangle (NES bass channel)
      {
        const n = 48;
        const re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k += 2) im[k] = (8 / (Math.PI * Math.PI)) * (((k - 1) / 2) % 2 ? -1 : 1) / (k * k);
        this.waves.tri = ac.createPeriodicWave(re, im);
      }
      const len = ac.sampleRate;
      this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      // LFSR-style noise held for a few samples for that crunchy sound
      let v = 0;
      for (let i = 0; i < len; i++) {
        if (i % 4 === 0) v = Math.random() * 2 - 1;
        d[i] = v;
      }
      if (this.pending) {
        const s = this.pending;
        this.pending = null;
        this.music(s);
      }
    },
    musicGain() {
      return this.musicOn ? 0.352 * this.musicVol : 0;
    },
    // the Android app's own player: as loud as the track through the buses
    nativeVol() {
      return 0.32 * this.musicGain();
    },
    sfxGain() {
      return this.sfxOn ? this.sfxVol : 0;
    },
    applyLevels() {
      if (window.AndroidMusic) AndroidMusic.setVolume(this.nativeVol());
      if (!this.ac) return;
      this.musicBus.gain.setTargetAtTime(this.musicGain(), this.ac.currentTime, 0.02);
      this.sfxBus.gain.setTargetAtTime(this.sfxGain(), this.ac.currentTime, 0.02);
    },
    setMusicOn(v) {
      this.musicOn = v;
      store.set("music.on", v);
      this.applyLevels();
    },
    setSfxOn(v) {
      this.sfxOn = v;
      store.set("sfx.on", v);
      this.applyLevels();
    },
    setMusicVol(v) {
      this.musicVol = U.clamp(v, 0, 1);
      store.set("music.vol", this.musicVol);
      this.applyLevels();
    },
    setSfxVol(v) {
      this.sfxVol = U.clamp(v, 0, 1);
      store.set("sfx.vol", this.sfxVol);
      this.applyLevels();
    },
    tone(o, dest) {
      const ac = this.ac;
      if (!ac) return;
      const t = (o.at || ac.currentTime) + (o.t || 0);
      const d = o.d || 0.1;
      const osc = ac.createOscillator();
      osc.setPeriodicWave(this.waves[o.w] || this.waves.p50); // an unknown wave mustn't break the game
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + d);
      if (o.vib) {
        const lfo = ac.createOscillator();
        const lg = ac.createGain();
        lfo.frequency.value = 6;
        lg.gain.value = o.f * 0.012;
        lfo.connect(lg).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + d + 0.05);
      }
      const gn = ac.createGain();
      const v = o.v === undefined ? 0.3 : o.v;
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(v, t + 0.004);
      if (o.sustain) {
        gn.gain.setValueAtTime(v * 0.8, t + d * 0.85);
        gn.gain.linearRampToValueAtTime(0, t + d);
      } else {
        gn.gain.exponentialRampToValueAtTime(0.001, t + d);
      }
      osc.connect(gn).connect(dest || this.sfxBus);
      osc.start(t);
      osc.stop(t + d + 0.02);
    },
    noise(o, dest) {
      const ac = this.ac;
      if (!ac) return;
      const t = (o.at || ac.currentTime) + (o.t || 0);
      const d = o.d || 0.2;
      const src = ac.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.playbackRate.value = o.rate || 1;
      const f = ac.createBiquadFilter();
      f.type = o.hp ? "highpass" : "lowpass";
      f.frequency.setValueAtTime(o.f || 3000, t);
      if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + d);
      const gn = ac.createGain();
      gn.gain.setValueAtTime(o.v === undefined ? 0.3 : o.v, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + d);
      src.connect(f).connect(gn).connect(dest || this.sfxBus);
      src.start(t, Math.random() * 0.5);
      src.stop(t + d + 0.02);
    },
    // vol (0-1, optional) scales the whole sound, e.g. for something far away
    // pitch (optional): the notes higher (>1) or lower, e.g. a count going up
    sfx(name, vol, pitch) {
      if (!this.ac || !this.sfxOn || !this.sfxVol) return;
      const fx = SFX[name];
      if (!fx) return;
      for (let p of fx) {
        if (vol !== undefined) p = { ...p, v: (p.v === undefined ? 0.3 : p.v) * vol };
        if (pitch && !p.n) p = { ...p, f: p.f * pitch, f2: p.f2 && p.f2 * pitch };
        p.n ? this.noise(p) : this.tone(p);
      }
    },
    // song = { bpm, steps per beat (default 2), ch: [{ w, v, notes }] }
    // song = a step sequence, or { file } for a recorded track (looped).
    // resume: carry on a recorded track from where it was last stopped.
    music(song, resume) {
      if (!this.ac) {
        this.pending = song;
        return;
      }
      // already playing it (the level select hands over to level 1): let it go on
      if (song && song === this.playing && (this.song || this.fileTok)) return;
      const last = this.lastFile;
      this.stopMusic();
      this.playing = song;
      if (!song) return;
      if (song.file) return this.playFile(song, resume && last && last.file === song.file ? last.offset : 0);
      if (!song.parsed) song.parsed = song.ch.map((c) => ({ ...c, ev: parseNotes(c.notes) }));
      const stepDur = 60 / song.bpm / (song.spb || 2);
      const len = Math.max(...song.parsed.map((c) => c.len || c.ev.len));
      const s = (this.song = { song, stepDur, len, step: 0, t0: this.ac.currentTime + 0.08 });
      const tick = () => {
        if (this.song !== s) return;
        const ahead = this.ac.currentTime + 0.15;
        while (s.t0 + s.step * stepDur < ahead) {
          const at = s.t0 + s.step * stepDur;
          for (const c of song.parsed) {
            const e = c.ev.at[s.step % c.ev.len];
            if (!e) continue;
            const d = e.len * stepDur * (c.gate || 0.92);
            if (c.w === "noise") this.noise({ at, d: Math.min(d, c.d || 0.08), v: c.v || 0.2, f: e.f * 8 }, this.musicBus);
            else this.tone({ at, f: e.f, d, v: c.v || 0.2, w: c.w, sustain: true, vib: c.vib }, this.musicBus);
          }
          s.step++;
        }
      };
      tick();
      s.timer = setInterval(tick, 40);
    },
    stopMusic() {
      if (this.song) clearInterval(this.song.timer);
      this.song = null;
      this.pending = null;
      this.fileTok = null;
      const f = this.fileSrc;
      if (f && f.native) {
        this.lastFile = { file: f.file, offset: AndroidMusic.stop() };
        this.fileSrc = null;
      } else if (f && f.el) {
        this.lastFile = { file: f.file, offset: f.el.currentTime };
        f.el.pause();
        this.fileSrc = null;
      } else if (f) {
        // remember where it was (from the start of the useful audio), so a
        // pause can pick it up again
        this.lastFile = { file: f.file, offset: this.filePos(f) - f.S };
        try {
          f.src.stop();
        } catch (e) {}
        this.fileSrc = null;
      }
    },
    // position (seconds into the buffer) the looping track is at now
    filePos(f) {
      const run = (f.pos - f.S + Math.max(0, this.ac.currentTime - f.at) * f.rate) % (f.E - f.S);
      return f.S + run;
    },
    // Recorded tracks: fetched and decoded once, then looped on the music bus.
    loadFile(file) {
      this.buffers = this.buffers || {};
      if (!this.buffers[file]) {
        this.buffers[file] = new Promise((ok, fail) => {
          // XHR rather than fetch: it also works when the page is opened from disk
          const x = new XMLHttpRequest();
          x.open("GET", file);
          x.responseType = "arraybuffer";
          x.onload = () => {
            if (!x.response) return fail(new Error("no data"));
            this.ac.decodeAudioData(x.response).then((buf) => {
              // skip the silence at both ends, so the loop doesn't stall
              const d = buf.getChannelData(0), n = d.length, th = 0.003;
              let a = 0, b = n - 1;
              while (a < n && Math.abs(d[a]) < th) a++;
              while (b > a && Math.abs(d[b]) < th) b--;
              buf.trimStart = a / buf.sampleRate;
              buf.trimEnd = (b + 1) / buf.sampleRate;
              ok(buf);
            }, fail);
          };
          x.onerror = () => fail(new Error("can't load " + file));
          x.send();
        });
        this.buffers[file].catch((e) => console.warn("music", e));
      }
      return this.buffers[file];
    },
    // Recorded tracks play streamed, from an <audio> wired into the music bus:
    // decoding a whole track (up to 66 MB of sound) stalls the game for a
    // moment as it ends, and every track played stayed in memory. A page
    // opened from disk can't wire an <audio> into the bus (it'd be silent):
    // there the whole track is decoded, and loops between its first and last
    // sound (the silence at both ends skipped), at the same volume all the
    // way through.
    playFile(song, offset) {
      // in the Android app the music plays natively: the page's <audio> takes
      // the phone's audio focus and pauses Spotify and the like, and can't
      // seek, so a pause started it over
      if (window.AndroidMusic) {
        this.fileTok = {};
        AndroidMusic.setVolume(this.nativeVol());
        AndroidMusic.play(song.file, offset || 0, song.rate || 1);
        this.fileSrc = { file: song.file, native: true };
        return;
      }
      if (location.protocol !== "file:") return this.streamFile(song, offset);
      const tok = (this.fileTok = {});
      this.loadFile(song.file).then(
        (buf) => {
          if (this.fileTok !== tok) return; // stopped or replaced while loading
          const ac = this.ac;
          const S = buf.trimStart || 0, E = buf.trimEnd || buf.duration;
          const rate = song.rate || 1;
          // one source looping on its own, back to back: always the same
          // volume, with no fade at the start or the end
          const src = ac.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.loopStart = S;
          src.loopEnd = E;
          src.playbackRate.value = rate;
          src.connect(this.musicBus);
          const pos = S + ((offset || 0) % (E - S));
          const at = ac.currentTime + 0.02;
          src.start(at, pos);
          this.fileSrc = { file: song.file, S, E, rate, src, at, pos };
        },
        () => {}
      );
    },
    streamFile(song, offset) {
      this.fileTok = {};
      let el = this.musicEl;
      if (!el) {
        el = this.musicEl = new Audio();
        el.loop = true;
        el.preload = "auto";
        this.ac.createMediaElementSource(el).connect(this.musicBus);
      }
      if (el.getAttribute("src") !== song.file) el.src = song.file;
      // a faster track sounds higher, as the decoded one did
      el.preservesPitch = false;
      el.playbackRate = song.rate || 1;
      el.currentTime = offset || 0;
      el.play().catch((e) => console.warn("music", e));
      this.fileSrc = { file: song.file, el };
    },
  });

  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteFreq(tok) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(tok);
    if (!m) return 0;
    let n = NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (+m[3] + 1) * 12;
    return 440 * Math.pow(2, (n - 69) / 12);
  }
  // "C4 - E4 . G4" -> per-step events; "-" holds the previous note, "." rests.
  function parseNotes(str) {
    const toks = str.trim().split(/\s+/);
    const at = [];
    let last = null;
    toks.forEach((tk, i) => {
      if (tk === "-") {
        if (last) last.len++;
      } else if (tk === ".") {
        last = null;
      } else {
        last = { f: noteFreq(tk), len: 1 };
        at[i] = last;
      }
    });
    return { at, len: toks.length };
  }

  const SFX = {
    move: [{ w: "p50", f: 880, d: 0.05, v: 0.18 }],
    select: [{ w: "p25", f: 523, d: 0.08, v: 0.22 }, { w: "p25", f: 1047, d: 0.14, v: 0.22, t: 0.07 }],
    pause: [{ w: "p50", f: 1319, d: 0.07, v: 0.2 }, { w: "p50", f: 988, d: 0.07, v: 0.2, t: 0.08 }, { w: "p50", f: 1319, d: 0.1, v: 0.2, t: 0.16 }],
    shoot: [{ w: "p25", f: 1500, f2: 320, d: 0.12, v: 0.14 }],
    laser: [{ w: "p12", f: 900, f2: 200, d: 0.15, v: 0.16 }],
    boom: [{ n: 1, d: 0.45, v: 0.45, f: 1800, f2: 120 }],
    pop: [{ n: 1, d: 0.14, v: 0.32, f: 5000, f2: 600 }, { w: "p50", f: 300, f2: 80, d: 0.1, v: 0.15 }],
    hit: [{ w: "p50", f: 260, f2: 70, d: 0.18, v: 0.25 }],
    step: [{ w: "tri", f: 330, f2: 160, d: 0.05, v: 0.3 }, { n: 1, d: 0.03, v: 0.05, f: 2500 }],
    step2: [{ w: "tri", f: 290, f2: 140, d: 0.05, v: 0.3 }, { n: 1, d: 0.03, v: 0.05, f: 2500 }],
    tread: [{ n: 1, d: 0.06, v: 0.14, f: 500, f2: 250 }, { w: "p12", f: 70, d: 0.05, v: 0.05 }],
    scatter: [1760, 1568, 1319, 1175, 988].map((f, i) => ({ w: "p25", f, f2: f * 0.8, d: 0.07, v: 0.2, t: i * 0.045 })),
    jump: [{ w: "p25", f: 280, f2: 760, d: 0.16, v: 0.2 }],
    stomp: [{ w: "p50", f: 600, f2: 150, d: 0.1, v: 0.25 }, { n: 1, d: 0.06, v: 0.2, f: 3000 }],
    coin: [{ w: "p25", f: 988, d: 0.07, v: 0.2 }, { w: "p25", f: 1319, d: 0.3, v: 0.2, t: 0.07 }],
    power: [523, 659, 784, 1047, 1319].map((f, i) => ({ w: "p25", f, d: 0.08, v: 0.2, t: i * 0.06 })),
    bump: [{ w: "tri", f: 180, f2: 90, d: 0.12, v: 0.4 }],
    brick: [{ w: "p50", f: 740, d: 0.06, v: 0.18 }, { n: 1, d: 0.08, v: 0.18, f: 6000 }],
    paddle: [{ w: "p50", f: 392, d: 0.05, v: 0.2 }],
    wall: [{ w: "p50", f: 523, d: 0.03, v: 0.12 }],
    steel: [{ w: "p12", f: 1760, d: 0.06, v: 0.15 }],
    place: [{ w: "tri", f: 220, f2: 330, d: 0.08, v: 0.4 }],
    die: [784, 740, 698, 659, 622, 587, 554, 523, 392, 262].map((f, i) => ({ w: "p50", f, d: 0.09, v: 0.22, t: i * 0.07 })),
    crash: [{ n: 1, d: 0.6, v: 0.4, f: 2500, f2: 200 }, { w: "p50", f: 400, f2: 60, d: 0.4, v: 0.18 }],
    skid: [{ n: 1, d: 0.25, v: 0.15, f: 6000, hp: 1 }],
    fuel: [{ w: "p25", f: 660, d: 0.06, v: 0.2 }, { w: "p25", f: 880, d: 0.06, v: 0.2, t: 0.06 }, { w: "p25", f: 1320, d: 0.12, v: 0.2, t: 0.12 }],
    life: [659, 784, 1319, 1047, 1175, 1568].map((f, i) => ({ w: "p25", f, d: 0.09, v: 0.2, t: i * 0.08 })),
    // an achievement earned (the trophy room's celebration): a bright run up
    // to a held major chord, a deep drum under it and bells sparkling on top
    trophy: [[523, 0, 0.07], [659, 0.07, 0.07], [784, 0.14, 0.07], [1047, 0.21, 0.07], [1319, 0.28, 0.07], [1568, 0.35, 0.07], [2093, 0.42, 1.1]]
      .map(([f, t, d]) => ({ w: "p25", f, d, v: 0.2, t }))
      .concat([[1047, 0.42], [1319, 0.42], [1568, 0.42]].map(([f, t]) => ({ w: "p50", f, d: 1.1, v: 0.07, t })))
      .concat([[131, 0, 0.3], [262, 0.42, 1.2]].map(([f, t, d]) => ({ w: "tri", f, d, v: 0.45, t })))
      .concat([{ n: 1, d: 0.5, v: 0.22, f: 400, f2: 60, t: 0.42 }])
      .concat([3136, 4186, 3520, 4699, 3951, 5274].map((f, i) => ({ w: "p12", f, d: 0.1, v: 0.06, t: 0.55 + i * 0.09 }))),
    // the medal set down in its place in the case
    clink: [{ w: "p12", f: 2637, d: 0.18, v: 0.13 }, { w: "p12", f: 3951, d: 0.32, v: 0.09, t: 0.03 }, { w: "tri", f: 196, f2: 98, d: 0.14, v: 0.4 }, { n: 1, d: 0.05, v: 0.16, f: 7000 }],
    // a level won: a quick run up, two short calls and a long bright chord,
    // over a marching bass and a sparkle at the end
    clear: [[392, 0, 0.08], [523, 0.09, 0.08], [659, 0.18, 0.08], [784, 0.27, 0.18], [659, 0.5, 0.1], [784, 0.62, 0.1], [1047, 0.74, 0.8]]
      .map(([f, t, d]) => ({ w: "p25", f, d, v: 0.22, t }))
      .concat([[659, 0.74], [784, 0.74]].map(([f, t]) => ({ w: "p50", f, d: 0.8, v: 0.09, t })))
      .concat([[131, 0, 0.25], [196, 0.27, 0.2], [165, 0.5, 0.1], [196, 0.62, 0.1], [131, 0.74, 0.9]].map(([f, t, d]) => ({ w: "tri", f, d, v: 0.42, t })))
      .concat([2093, 2637, 3136, 4186].map((f, i) => ({ w: "p12", f, d: 0.12, v: 0.07, t: 0.82 + i * 0.07 }))),
    over: [392, 370, 349, 330, 262].map((f, i) => ({ w: "p50", f, d: i === 4 ? 0.6 : 0.22, v: 0.22, t: i * 0.24 }))
      .concat([196, 185, 175, 165, 131].map((f, i) => ({ w: "tri", f, d: i === 4 ? 0.6 : 0.22, v: 0.4, t: i * 0.24 }))),
    // losing without a record: a slow fall in a minor key over a low hum
    sad: [392, 349, 311, 294].map((f, i) => ({ w: "tri", f, d: i === 3 ? 1.1 : 0.42, v: 0.34, t: i * 0.46 }))
      .concat([{ w: "tri", f: 98, f2: 87, d: 2.2, v: 0.22 }]),
    start: [{ w: "p25", f: 659, d: 0.08, v: 0.2 }, { w: "p25", f: 988, d: 0.08, v: 0.2, t: 0.08 }, { w: "p25", f: 1319, d: 0.2, v: 0.2, t: 0.16 }],
    tick: [{ w: "p12", f: 2000, d: 0.02, v: 0.1 }],
    shield: [{ n: 1, d: 0.35, v: 0.3, f: 6000, f2: 400 }, { w: "p25", f: 300, f2: 1400, d: 0.25, v: 0.18 }],
    // laser: a buzzing, wavering ray that lasts as long as the beam (half a second)
    beam: [
      { w: "p25", f: 1320, d: 0.5, v: 0.16, sustain: true, vib: true },
      { w: "p12", f: 660, f2: 640, d: 0.5, v: 0.12, sustain: true, vib: true },
      { w: "p50", f: 110, d: 0.5, v: 0.1, sustain: true },
      { n: 1, d: 0.5, v: 0.08, f: 7000, hp: 1 },
    ],
    // a boss roaring in pain when its core is exposed: two detuned growls
    // that rise and then sag, over a rumbling, gravelly noise
    coreRoar: [
      { w: "p50", f: 140, f2: 60, d: 1.2, v: 0.22, vib: true },
      { w: "p25", f: 147, f2: 63, d: 1.2, v: 0.14, vib: true },
      { w: "p50", f: 95, f2: 220, d: 0.25, v: 0.16 },
      { w: "tri", f: 110, f2: 45, d: 1.25, v: 0.4 },
      { n: 1, d: 1.1, v: 0.3, f: 1600, f2: 180 },
      { n: 1, d: 0.5, v: 0.15, f: 4000, f2: 900, t: 0.05 },
    ],
    // a boss winding up an attack: a rising hum
    alarm: [880, 660, 880, 660].map((f, i) => ({ w: "p25", f, d: 0.11, v: 0.13, t: i * 0.12 })),
    splat: [{ n: 1, d: 0.25, v: 0.3, f: 1200, f2: 200 }, { w: "tri", f: 300, f2: 60, d: 0.3, v: 0.35 }],
    split: [{ w: "tri", f: 200, f2: 700, d: 0.14, v: 0.35 }, { n: 1, d: 0.08, v: 0.15, f: 3000, t: 0.05 }],
    boo: [{ w: "tri", f: 330, f2: 150, d: 0.4, v: 0.4, vib: true }, { w: "p25", f: 660, f2: 300, d: 0.35, v: 0.1, vib: true }],
    spring: [{ w: "p25", f: 180, f2: 900, d: 0.22, v: 0.2 }, { w: "tri", f: 120, f2: 500, d: 0.2, v: 0.3 }],
    warp: [392, 523, 659, 784, 1047].map((f, i) => ({ w: "p12", f, f2: f * 1.5, d: 0.12, v: 0.14, t: i * 0.04, vib: true })),
    chest: [{ w: "tri", f: 140, f2: 90, d: 0.12, v: 0.4 }, { w: "p25", f: 784, d: 0.08, v: 0.18, t: 0.08 }, { w: "p25", f: 1175, d: 0.2, v: 0.18, t: 0.15 }],
    charge: [{ w: "p12", f: 180, f2: 720, d: 0.85, v: 0.12, vib: true }, { w: "tri", f: 90, f2: 360, d: 0.85, v: 0.2 }],
    // bosses: a deep roar, the core cracking open, a hit on the core
    roar: [{ w: "p50", f: 90, f2: 55, d: 0.9, v: 0.25, vib: true }, { n: 1, d: 0.8, v: 0.25, f: 800, f2: 200 }, { w: "tri", f: 70, f2: 45, d: 0.9, v: 0.4 }],
    open: [330, 440, 554, 659, 880].map((f, i) => ({ w: "p25", f, d: 0.09, v: 0.2, t: i * 0.05 })).concat([{ n: 1, d: 0.3, v: 0.15, f: 5000, f2: 1500, t: 0.25 }]),
    hurt: [{ w: "p50", f: 520, f2: 180, d: 0.09, v: 0.2 }, { n: 1, d: 0.06, v: 0.18, f: 4000 }],
    // double shot: the normal shot twice, quickly
    shoot2: [{ w: "p25", f: 1500, f2: 320, d: 0.1, v: 0.13 }, { w: "p25", f: 1650, f2: 360, d: 0.1, v: 0.13, t: 0.07 }],
    // rocket launch: a rising whoosh over a low rumble
    rocket: [{ n: 1, d: 0.5, v: 0.22, f: 400, f2: 3500 }, { w: "p12", f: 90, f2: 160, d: 0.45, v: 0.1 }],
    // rocket hit: a short, deep explosion
    blast: [{ n: 1, d: 0.4, v: 0.4, f: 2200, f2: 90 }, { w: "p50", f: 160, f2: 40, d: 0.3, v: 0.2 }],
    // a monster diving: a falling whistle
    dive: [{ w: "p12", f: 1400, f2: 300, d: 0.9, v: 0.07, vib: true }, { w: "tri", f: 700, f2: 150, d: 0.9, v: 0.12 }],
    dig: [{ n: 1, d: 0.12, v: 0.22, f: 1400, f2: 300 }, { w: "p50", f: 160, f2: 90, d: 0.08, v: 0.15 }, { n: 1, d: 0.1, v: 0.15, f: 900, f2: 200, t: 0.1 }],
    chomp: [{ w: "tri", f: 520, f2: 260, d: 0.07, v: 0.32 }],
    chomp2: [{ w: "tri", f: 260, f2: 520, d: 0.07, v: 0.32 }],
    eat: [{ w: "p25", f: 200, f2: 1600, d: 0.22, v: 0.2 }, { w: "p12", f: 400, f2: 2400, d: 0.18, v: 0.1, t: 0.05 }],
  };
  // the game won: a fanfare of about six seconds, a run up and three bright
  // calls over a marching bass and a snare, and a long last chord that sparkles
  const fan = (w, v, list) => list.map(([n, t, d]) => ({ w, f: noteFreq(n), d, v, t }));
  SFX.victory = [].concat(
    fan("p25", 0.2, [["G4", 0, 0.1], ["C5", 0.1, 0.1], ["E5", 0.2, 0.1], ["G5", 0.3, 0.1], ["C6", 0.4, 0.5], ["G5", 1, 0.14], ["A5", 1.15, 0.14], ["B5", 1.3, 0.14], ["C6", 1.45, 0.5], ["A5", 2, 0.14], ["B5", 2.15, 0.14], ["C6", 2.3, 0.14], ["D6", 2.45, 0.5], ["E6", 3, 0.18], ["D6", 3.2, 0.18], ["C6", 3.4, 0.18], ["D6", 3.6, 0.18], ["E6", 3.8, 0.28], ["G6", 4.1, 1.7]]),
    fan("p50", 0.08, [["E5", 0.4, 0.5], ["E5", 1.45, 0.5], ["F5", 2.45, 0.5], ["C6", 3, 0.5], ["A5", 3.4, 0.4], ["B5", 3.8, 0.28], ["E6", 4.1, 1.7], ["C6", 4.1, 1.7]]),
    fan("tri", 0.38, [["C3", 0, 0.2], ["G2", 0.25, 0.2], ["C3", 0.5, 0.2], ["G2", 0.75, 0.2], ["F2", 1, 0.2], ["C3", 1.25, 0.2], ["F2", 1.5, 0.2], ["C3", 1.75, 0.2], ["G2", 2, 0.2], ["D3", 2.25, 0.2], ["G2", 2.5, 0.2], ["D3", 2.75, 0.2], ["A2", 3, 0.2], ["E3", 3.25, 0.2], ["F2", 3.5, 0.2], ["G2", 3.75, 0.3], ["C3", 4.1, 1.8]]),
    [1.25, 1.75, 2.25, 2.75, 3.25, 3.75, 3.85, 3.95].map((t) => ({ n: 1, d: 0.08, v: 0.16, f: 5000, t })),
    [2093, 2637, 3136, 4186, 3136, 4186].map((f, i) => ({ w: "p12", f, d: 0.14, v: 0.06, t: 4.25 + i * 0.08 }))
  );
  // the HARDCORE card slamming down: a low, ominous growl
  SFX.doom = [
    { w: "tri", f: 110, f2: 55, d: 1.3, v: 0.45 },
    { w: "p50", f: 110, d: 1, v: 0.1, vib: true },
    { w: "p50", f: 156, d: 1, v: 0.08, vib: true },
    { n: 1, d: 0.9, v: 0.2, f: 900, f2: 120 },
  ];
  // a letter landing; the count reaching its total
  SFX.stamp = [{ w: "tri", f: 300, f2: 120, d: 0.09, v: 0.35 }, { n: 1, d: 0.05, v: 0.12, f: 4000 }];
  SFX.tally = [{ w: "p25", f: 1047, d: 0.06, v: 0.2 }, { w: "p25", f: 1568, d: 0.25, v: 0.2, t: 0.06 }];
  Retro.SFX = SFX;

  // ---------------------------------------------------------------- input
  const BUTTONS = ["up", "down", "left", "right", "a", "b", "start", "select"];
  const input = (Retro.input = { held: {}, pressed: {} });
  const touchHeld = {}, keyHeld = {}, padHeld = {};

  const KEYMAP = {
    // WASD moves; the right hand rests on the arrows: ← is A and → is B
    KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "a", ArrowRight: "b",
    KeyX: "a", KeyK: "a", Space: "a", KeyZ: "b", KeyJ: "b",
    Enter: "start", ShiftLeft: "select", ShiftRight: "select", Tab: "select",
  };
  window.addEventListener("keydown", (e) => {
    Sound.init();
    if (e.code === "Escape") {
      Retro.back();
      return;
    }
    const b = KEYMAP[e.code];
    if (b) {
      keyHeld[b] = true;
      e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => {
    const b = KEYMAP[e.code];
    if (b) keyHeld[b] = false;
  });

  // controllers are only asked about once one has shown up (the browser
  // announces it at its first button press): asking every frame with none
  // there took time on the phone for nothing
  let pads = 0;
  window.addEventListener("gamepadconnected", () => pads++);
  window.addEventListener("gamepaddisconnected", () => (pads = Math.max(0, pads - 1)));
  function pollGamepads() {
    for (const k of BUTTONS) padHeld[k] = false;
    if (!pads || !navigator.getGamepads) return;
    const list = navigator.getGamepads();
    for (const p of list) {
      if (!p) continue;
      const bt = (i) => p.buttons[i] && p.buttons[i].pressed;
      const ax = p.axes || [];
      padHeld.up ||= bt(12) || ax[1] < -0.5;
      padHeld.down ||= bt(13) || ax[1] > 0.5;
      padHeld.left ||= bt(14) || ax[0] < -0.5;
      padHeld.right ||= bt(15) || ax[0] > 0.5;
      padHeld.a ||= bt(0) || bt(3);
      padHeld.b ||= bt(1) || bt(2);
      padHeld.select ||= bt(8);
      padHeld.start ||= bt(9);
    }
  }

  function pollInput() {
    pollGamepads();
    for (const k of BUTTONS) {
      const h = !!(touchHeld[k] || keyHeld[k] || padHeld[k] || testHeld[k]);
      input.pressed[k] = h && !input.held[k];
      input.held[k] = h;
    }
  }

  // Touch controls. Each finger belongs to the control it started on until it
  // is lifted: one that starts on (or near) the D-pad only ever steers, however
  // far the thumb drifts, and one that starts on the A/B side only presses A
  // and/or B. A finger counts only on (or just around) a control, so the
  // reach grows and shrinks with the size the player picks for them.
  const controlsEl = document.getElementById("controls");
  const dpad = document.getElementById("dpad");
  const btnA = document.getElementById("btnA"), btnB = document.getElementById("btnB");
  const pointers = new Map();
  const touchOpts = { size: store.get("touch.size", 1) };
  const center = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, r };
  };

  // which control a new finger at (x, y) belongs to
  function ownerAt(x, y, target) {
    const exact = target.closest && target.closest("[data-b]");
    if (exact && !exact.classList.contains("round")) return "exact";
    if (!scene || !scene.isGame) return exact ? "ab" : null;
    const p = center(dpad), a = center(btnA), b = center(btnB);
    if (Math.hypot(x - p.x, y - p.y) < p.w * 0.6) return "pad";
    if (Math.hypot(x - a.x, y - a.y) < a.w * 0.6 || Math.hypot(x - b.x, y - b.y) < b.w * 0.6) return "ab";
    return null;
  }

  const DIRS = ["right", "down", "left", "up"];
  // the D-pad: the direction by angle around its centre, with a small dead zone
  // and hysteresis both at the hub and at the 45° borders, so a trembling thumb
  // neither flickers between up and right nor drops out of a direction
  function padButtons(x, y, prev) {
    const p = center(dpad);
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    const cur = prev && prev.length ? prev[0] : null;
    if (d < p.w * (cur ? 0.07 : 0.12)) return [];
    const ang = Math.atan2(dy, dx);
    if (cur) {
      const ca = (DIRS.indexOf(cur) * Math.PI) / 2;
      let diff = Math.abs(ang - ca) % (2 * Math.PI);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < (Math.PI / 180) * (45 + 18)) return [cur];
    }
    return [DIRS[((Math.round(ang / (Math.PI / 2)) % 4) + 4) % 4]];
  }

  // A/B: the nearest button, or both on a narrow strip between them
  function abButtons(x, y) {
    const a = center(btnA), b = center(btnB);
    const da = Math.hypot(x - a.x, y - a.y), db = Math.hypot(x - b.x, y - b.y);
    if (Math.min(da, db) > a.w * 0.75) return [];
    if (Math.abs(da - db) < a.w * 0.16) return ["a", "b"];
    return [da < db ? "a" : "b"];
  }

  function buttonsOf(p, x, y) {
    if (p.kind === "pad") return padButtons(x, y, p.b);
    if (p.kind === "ab") return abButtons(x, y);
    const el = document.elementFromPoint(x, y);
    const b = el && el.closest && el.closest("[data-b]");
    return b && !b.classList.contains("round") ? [b.dataset.b] : [];
  }

  function refreshTouch() {
    const want = new Set();
    for (const p of pointers.values()) for (const b of p.b) want.add(b);
    for (const k of BUTTONS) touchHeld[k] = want.has(k);
    document.querySelectorAll("[data-b]").forEach((el) => el.classList.toggle("on", want.has(el.dataset.b)));
    dpad.querySelectorAll("[data-d]").forEach((el) => el.classList.toggle("on", want.has(el.dataset.d.toLowerCase())));
  }

  function onPointer(e) {
    Sound.init();
    const t = e.target;
    if (t.closest && (t.closest("[data-act]") || t.closest("#opts") || t.closest("#langs"))) return;
    let p = pointers.get(e.pointerId);
    if (e.type === "pointerdown") {
      const kind = controlsEl.classList.contains("hidden") || inIntro || inOver || document.body.classList.contains("cheer") ? null : ownerAt(e.clientX, e.clientY, t);
      if (!kind) {
        // Taps on the game area (used by menus)
        const on = Retro.overlay || scene;
        if (t === canvas && on && on.tap) {
          const q = Retro.toLogical(e.clientX, e.clientY);
          on.tap(q.x, q.y);
        }
        return;
      }
      p = { kind, b: [] };
    }
    if (!p) return;
    e.preventDefault();
    if (e.type === "pointerup" || e.type === "pointercancel") {
      pointers.delete(e.pointerId);
    } else {
      const b = buttonsOf(p, e.clientX, e.clientY);
      // a firmer buzz when the finger enters a button, none when it lets go
      if (b.some((k) => !p.b.includes(k))) buzz(18);
      p.b = b;
      pointers.set(e.pointerId, p);
    }
    refreshTouch();
  }
  // tests drive the touch logic with synthetic positions
  Retro._touch = { ownerAt: (x, y) => ownerAt(x, y, document.elementFromPoint(x, y) || document.body), padButtons, abButtons, opts: touchOpts };
  for (const t of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
    document.addEventListener(t, onPointer, { passive: false });
  }

  // The D-pad and A/B only on touch devices (or after the first touch); with a
  // mouse (the web demo on a computer) only the top buttons, to click on
  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  function showControls(touch) {
    controlsEl.classList.remove("hidden");
    controlsEl.classList.toggle("mouse", !touch);
  }
  showControls(isTouch);
  window.addEventListener("touchstart", () => showControls(true), { once: true });

  // the buzz of a touch button: through the Android app while it keeps Do Not
  // Disturb on (which silences navigator.vibrate), else the page's own
  function buzz(ms) {
    try {
      if (window.AndroidDnd && window.AndroidDnd.vibrate(ms)) return;
    } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  // Top bar: sound effects, music and options buttons
  const ICON = {
    sfxOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    sfxOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    musicOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="17.5" cy="16" r="2.8" fill="currentColor"/></svg>',
    musicOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="17.5" cy="16" r="2.8" fill="currentColor"/><path d="M3 3l18 18" stroke-width="2.6"/></svg>',
  };
  const soundBtn = document.getElementById("btnSound");
  const musicBtn = document.getElementById("btnMusic");
  const opts = document.getElementById("opts");
  const optEl = (id) => document.getElementById(id);
  function paintSoundBtn() {
    soundBtn.innerHTML = Sound.sfxOn ? ICON.sfxOn : ICON.sfxOff;
    musicBtn.innerHTML = Sound.musicOn ? ICON.musicOn : ICON.musicOff;
    soundBtn.classList.toggle("off", !Sound.sfxOn);
    musicBtn.classList.toggle("off", !Sound.musicOn);
    // keep the options panel in step
    optEl("optMusicOn").classList.toggle("off", !Sound.musicOn);
    optEl("optSfxOn").classList.toggle("off", !Sound.sfxOn);
    optEl("optMusicOn").innerHTML = Sound.musicOn ? ICON.musicOn : ICON.musicOff;
    optEl("optSfxOn").innerHTML = Sound.sfxOn ? ICON.sfxOn : ICON.sfxOff;
    optEl("optMusicVol").value = Math.round(Sound.musicVol * 100);
    optEl("optSfxVol").value = Math.round(Sound.sfxVol * 100);
    optEl("optMusicPct").textContent = Math.round(Sound.musicVol * 100) + "%";
    optEl("optSfxPct").textContent = Math.round(Sound.sfxVol * 100) + "%";
    document.querySelectorAll("#optSize div").forEach((el) => el.classList.toggle("sel", +el.dataset.v === touchOpts.size));
    // Do Not Disturb while the app is open (see DoNotDisturb.java): 0 off,
    // 1 on, 2 on but the phone's permission not granted yet
    if (window.AndroidDnd) {
      let dnd = 0;
      try {
        dnd = window.AndroidDnd.state();
      } catch (e) {}
      optEl("optDndRow").classList.remove("hidden");
      document.querySelectorAll("#optDnd div").forEach((el) => el.classList.toggle("sel", +el.dataset.v === (dnd ? 1 : 0)));
      const note = optEl("optDndNote");
      note.textContent = T(dnd === 2 ? "Falta darle a Retro Pack el permiso de No molestar" : "Mientras jugás no aparecen las notificaciones de otras apps");
      note.classList.toggle("warn", dnd === 2);
      note.style.visibility = dnd ? "visible" : "hidden";
    }
    // the daily challenge's notice (DailyReminder.java): 0 off, 1 on, 2 on
    // but the phone doesn't let the app notify
    if (window.AndroidDaily) {
      let on = 0;
      try {
        on = window.AndroidDaily.state();
      } catch (e) {}
      optEl("optDailyRow").classList.remove("hidden");
      document.querySelectorAll("#optDaily div").forEach((el) => el.classList.toggle("sel", +el.dataset.v === (on ? 1 : 0)));
      const note = optEl("optDailyNote");
      note.textContent = T(on === 2 ? "Falta permitir las notificaciones de Retro Pack" : "Un aviso por la tarde con el juego del desafío de hoy");
      note.classList.toggle("warn", on === 2);
    }
    optEl("optReport").classList.toggle("hidden", !window.AndroidReport);
    document.getElementById("btnRate").classList.toggle("hidden", !(window.AndroidReport && AndroidReport.rate));
    document.getElementById("btnExit").classList.toggle("hidden", !window.AndroidApp);
    if (controlsEl) controlsEl.style.setProperty("--k", touchOpts.size);
  }
  paintSoundBtn();

  // Do Not Disturb while playing (Android app): what it does and how to give
  // the phone's permission, offered once on the first start (after the
  // language, when that is asked) and before turning it on in Options
  const dndEl = document.getElementById("dndHelp");
  const dndGranted = () => {
    try {
      return window.AndroidDnd.granted();
    } catch (e) {
      return false;
    }
  };
  Retro.dndOpen = () => !dndEl.classList.contains("hidden");
  function openDndHelp() {
    dndEl.classList.toggle("granted", dndGranted());
    dndEl.classList.remove("hidden");
    Sound.sfx("select");
  }
  function closeDndHelp() {
    dndEl.classList.add("hidden");
    paintSoundBtn();
  }
  function offerDnd() {
    if (!window.AndroidDnd || store.get("dnd.offered", false)) return;
    store.set("dnd.offered", true);
    let on = 0;
    try {
      on = window.AndroidDnd.state();
    } catch (e) {}
    if (!on) openDndHelp();
  }

  // back from the phone's settings (the Do Not Disturb permission): repaint
  window.onAndroidResume = () => paintSoundBtn();

  // The full version (one purchase on Google Play, see Billing.java). The
  // state is "free", "pending" (paid in cash, not confirmed yet) or "full".
  // In a browser (development, the bench, tools/*) it's the full version,
  // unless the page is opened with ?gratis.
  // Retro.billing.on(fn) hears of changes: fn("state", s), fn("price", p)
  // and fn("buy", "ok" | "cancel" | "pending" | "error" | "unavailable").
  // levels of each game in the free version
  Retro.FREE = 5;
  // the web demo (tools/demo.sh): only the free levels, and instead of the
  // purchase a way to Google Play, where the app is
  Retro.DEMO = !!window.RETRO_DEMO;
  Retro.PLAY_URL = "https://play.google.com/store/apps/details?id=retro.pack";
  Retro.openPlay = () => {
    if (window.retroLog) retroLog("demo: va a Google Play");
    const w = window.open(Retro.PLAY_URL, "_blank", "noopener");
    if (!w) location.href = Retro.PLAY_URL;
  };
  Retro.full = () => Retro.billing.full();
  Retro.billing = (() => {
    const A = window.AndroidBilling;
    const SELLING = true;
    const ask = (f, d) => {
      try {
        return A ? A[f]() : d;
      } catch (e) {
        return d;
      }
    };
    let state = A ? ask("state", "free") : window.RETRO_DEMO || /[?&]gratis\b/.test(location.search) ? "free" : "full";
    const fns = [];
    const tell = (what, v) => fns.forEach((fn) => fn(what, v));
    window.onAndroidFull = (s) => ((state = s), tell("state", s));
    window.onAndroidPrice = (p) => tell("price", p);
    window.onAndroidBuy = (r) => tell("buy", r);
    return {
      state: () => state,
      // (SELLING false: the phone stays complete, the purchase switched off)
      full: () => !Retro.DEMO && (state === "full" || (!!A && !SELLING)),
      price: () => ask("price", ""),
      // the price without the offer while there's one (the launch sale), or ""
      fullPrice: () => ask("fullPrice", ""),
      // and how much it takes off, in percent
      discount: () => ask("off", 0),
      buy: () => (A ? A.buy() : setTimeout(() => window.onAndroidBuy("unavailable"))),
      restore: () => A && A.restore(),
      on: (fn) => fns.push(fn),
      off: (fn) => fns.includes(fn) && fns.splice(fns.indexOf(fn), 1),
      // tests: pretend the full version was bought (or refunded)
      _set: (s) => window.onAndroidFull(s),
    };
  })();
  Retro.billing.on(() => paintSoundBtn());

  // Options panel: volume of the music and of the sound effects
  Retro.optionsOpen = () => !opts.classList.contains("hidden");
  function openOptions() {
    // a running game waits on its pause screen
    if (scene && scene.isGame && (scene.mode === "play" || scene.mode === "count")) {
      scene.mode = "pause";
      scene.setPaused(true);
      Sound.stopMusic();
      Sound.sfx("pause");
    }
    paintSoundBtn();
    if (window.retroLog) retroLog.options();
    opts.classList.remove("hidden");
  }
  function closeOptions() {
    opts.classList.add("hidden");
    Sound.sfx("select");
  }
  optEl("optMusicVol").addEventListener("input", (e) => {
    Sound.setMusicVol(e.target.value / 100);
    if (Sound.musicVol > 0 && !Sound.musicOn) Sound.setMusicOn(true);
    paintSoundBtn();
  });
  optEl("optSfxVol").addEventListener("input", (e) => {
    Sound.setSfxVol(e.target.value / 100);
    if (Sound.sfxVol > 0 && !Sound.sfxOn) Sound.setSfxOn(true);
    paintSoundBtn();
  });
  // a sample sound when letting go of the effects slider
  optEl("optSfxVol").addEventListener("change", () => Sound.sfx("coin"));
  document.querySelectorAll("[data-act]").forEach((el) =>
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      Sound.init();
      const act = el.dataset.act;
      if (act === "sound") Sound.setSfxOn(!Sound.sfxOn);
      else if (act === "music") Sound.setMusicOn(!Sound.musicOn);
      else if (act === "size") store.set("touch.size", (touchOpts.size = +el.dataset.v));
      else if (act === "dnd" && window.AndroidDnd) {
        // turning it on without the permission yet: first what it is and the steps
        if (el.dataset.v === "1" && !dndGranted()) return openDndHelp();
        window.AndroidDnd.set(el.dataset.v === "1");
      } else if (act === "dnd-yes") {
        closeDndHelp();
        if (window.AndroidDnd) window.AndroidDnd.set(true);
      } else if (act === "dnd-no") {
        closeDndHelp();
        if (window.retroLog) retroLog("no quiere silenciar las notificaciones (ahora no)");
      }
      else if (act === "daily" && window.AndroidDaily) {
        Retro.daily.sync();
        window.AndroidDaily.set(el.dataset.v === "1");
      }
      else if (act === "exit" && window.AndroidApp) AndroidApp.exit();
      else if (act === "rate" && window.AndroidReport && AndroidReport.rate) AndroidReport.rate();
      else if (act === "report" && window.AndroidReport) {
        if (window.retroLog) retroLog("toca reportar un problema");
        // Android's own window (its keyboard works better there than over the game)
        window.AndroidReport.open(JSON.stringify({
          title: T("Reportar un problema"),
          intro: T("Contanos qué pasó. Se manda con el registro del juego, para encontrar el problema."),
          hint: T("¿Qué pasó? ¿En qué juego y nivel?"),
          emailHint: T("Tu mail, si querés que te respondamos (opcional)"),
          send: T("Enviar"), cancel: T("Cancelar"), ok: T("Listo"),
          sending: T("Enviando…"),
          thanks: T("¡Gracias! Lo recibimos y lo vamos a revisar."),
          failed: T("No se pudo enviar. Fijate que tengas internet y probá de nuevo."),
          retry: T("Reintentar"), byMail: T("Por correo"),
        }));
      }
      else if (act === "options") return openOptions();
      else if (act === "trophies") return !Retro.overlay && !Retro.optionsOpen() && Retro.openTrophies();
      else if (act === "close-options") return closeOptions();
      else if (act === "langs") return openLangs(false);
      else if (act === "close-langs") return closeLangs();
      else if (act === "menu") return Retro.back();
      paintSoundBtn();
      if ((act === "sound" && Sound.sfxOn) || act === "size" || act === "dnd" || act === "daily") Sound.sfx("select");
    })
  );

  // The language: Options shows the one in use and opens the grid of them;
  // the HTML's own texts (data-t, data-t-label) are swapped with it, and the
  // pre-rendered sprites dropped, as some carry text
  const langsEl = optEl("langs"), langGrid = optEl("langGrid");
  function translateDom() {
    document.documentElement.lang = lang || "es";
    setFont();
    document.querySelectorAll("[data-t]").forEach((el) => {
      if (!el.dataset.es) el.dataset.es = el.textContent;
      el.textContent = T(el.dataset.es);
    });
    document.querySelectorAll("[data-t-label]").forEach((el) => {
      if (!el.dataset.esLabel) el.dataset.esLabel = el.getAttribute("aria-label");
      el.setAttribute("aria-label", T(el.dataset.esLabel));
    });
    optEl("optLang").textContent = LANGS[lang || "es"];
  }
  Retro.setLang = (c) => {
    lang = c;
    store.set("lang", c);
    cache.clear();
    translateDom();
    if (Retro.daily) Retro.daily.sync();
    // the font may change with it: draw again once it's loaded
    if (document.fonts && document.fonts.load) document.fonts.load(`700 20px ${font}`, "ąşțĂ").then(() => cache.clear(), () => {});
  };
  for (const c in LANGS) {
    const d = document.createElement("div");
    d.textContent = LANGS[c];
    d.dataset.lang = c;
    langGrid.appendChild(d);
  }
  // first: the first start, nothing to go back to (and the title in several languages)
  function openLangs(first) {
    langsEl.classList.toggle("first", first);
    langsEl.querySelector("h2").textContent = first ? "Idioma · Language · Langue · Sprache" : T("Idioma");
    langGrid.querySelectorAll("[data-lang]").forEach((d) => d.classList.toggle("sel", d.dataset.lang === lang));
    langsEl.classList.remove("hidden");
    Sound.sfx("select");
  }
  function closeLangs() {
    const first = langsEl.classList.contains("first");
    langsEl.classList.add("hidden");
    Sound.sfx("select");
    // the first start: then the offer of playing without notifications
    if (first) offerDnd();
  }
  langGrid.addEventListener("pointerdown", (e) => {
    const d = e.target.closest("[data-lang]");
    if (!d) return;
    e.preventDefault();
    Sound.init();
    Retro.setLang(d.dataset.lang);
    closeLangs();
  });
  translateDom();
  Retro._langs = { open: openLangs, phone: phoneLang };

  // ---------------------------------------------------------------- scenes
  let scene = null;
  Retro.setScene = (s) => {
    if (scene && scene.isGame && scene !== s) {
      if (window.retroLog && !s.isGame) retroLog.leave();
      scene.destroyGame();
    }
    if (Retro.overlay) Retro.overlay.close(true);
    scene = s;
    if (window.retroLog && s === Retro.menu) retroLog.menu();
    document.body.classList.toggle("in-menu", !s.isGame);
    if (s.enter) s.enter();
  };
  Retro.scene = () => scene;
  // what's open over the scene (the full version's panel): it gets the
  // keys, the taps and the back button, and is drawn on top
  Retro.overlay = null;
  Retro.register = (def) => Retro.games.push(def);

  // Back (Android back button / Esc / menu button). Returns true if handled.
  Retro.back = () => {
    if (Retro.dndOpen()) {
      closeDndHelp();
      return true;
    }
    if (Retro.optionsOpen()) {
      closeOptions();
      return true;
    }
    if (Retro.overlay) return Retro.overlay.onBack();
    if (scene && scene.onBack) return scene.onBack();
    return false;
  };
  window.onAndroidBack = () => Retro.back();

  // Hardcore: one run from level 1 with only the lives you keep and earn;
  // the points count double from the start and more every lap (x2, x3…). The run is saved
  // at the start of every level (you can leave and carry on) and wiped when
  // you lose; beating the last level of a normal game unlocks the mode.
  // A game opts in with `hardcore: Retro.hardcoreDef(id)` in its definition
  // and `const HC = api.hardcore(st, keys)` once its state exists (before the
  // first level is built); keys: what to carry besides level, score and lives.
  // o.first: the number st.level has on the first level (1, or 0 for a game
  // that counts from 0). The game calls HC.cleared(n) when it finishes level n.
  Retro.hardcoreDef = (id) => ({
    unit: "nivel",
    unlocked: () => Retro.full() && (store.get(id + ".hardcore", false) || Retro.cheat()),
    save: () => store.get(id + ".hcsave", null),
  });
  // A whole object graph as plain JSON data, for the hardcore runs left
  // mid-level: objects reached twice stay one object (and cycles work),
  // Infinity and NaN survive, and what isn't plain data (functions,
  // canvases, class instances) is left out.
  Retro.pack = (root) => {
    const ids = new Map(), out = [];
    const enc = (v) => {
      if (typeof v === "number") return Number.isFinite(v) ? v : { $n: String(v) };
      if (typeof v === "function" || typeof v === "symbol" || v === undefined) return undefined;
      if (v === null || typeof v !== "object") return v;
      if (ids.has(v)) return { $r: ids.get(v) };
      const p = Object.getPrototypeOf(v), arr = Array.isArray(v);
      if (ArrayBuffer.isView(v)) return { $t: v.constructor.name, v: [...v] };
      const map = v instanceof Map, set = v instanceof Set;
      if (!arr && !map && !set && p !== Object.prototype && p !== null) return undefined;
      const id = out.length;
      ids.set(v, id);
      out.push(null);
      const list = (xs) => xs.map((x) => { const e = enc(x); return e === undefined ? null : e; });
      if (map) out[id] = { m: list([...v].map(([k, x]) => [k, x])) };
      else if (set) out[id] = { s: list([...v]) };
      if (map || set) return { $r: id };
      let o;
      if (arr) o = list(v);
      else {
        o = {};
        for (const k in v) {
          const e = enc(v[k]);
          if (e !== undefined) o[k] = e;
        }
      }
      out[id] = arr ? { a: o } : { o };
      return { $r: id };
    };
    return { root: enc(root), out };
  };
  Retro.unpack = (pk) => {
    const objs = pk.out.map((e) => (e.a ? [] : e.m ? new Map() : e.s ? new Set() : {}));
    const dec = (v) => {
      if (v === null || typeof v !== "object") return v;
      if ("$n" in v) return Number(v.$n);
      if ("$t" in v) return window[v.$t].from(v.v);
      return objs[v.$r];
    };
    // arrays and objects first: a map's [key, value] pairs are arrays
    pk.out.forEach((e, i) => {
      if (e.a) for (const x of e.a) objs[i].push(dec(x));
      else if (e.o) for (const k in e.o) objs[i][k] = dec(e.o[k]);
    });
    pk.out.forEach((e, i) => {
      if (e.s) for (const x of e.s) objs[i].add(dec(x));
      else if (e.m) for (const x of e.m) objs[i].set(...dec(x));
    });
    return dec(pk.root);
  };

  class Hardcore {
    constructor(runner, st, keys, o) {
      this.runner = runner;
      this.def = runner.def;
      this.st = st;
      this.keys = ["level", "score", "lives", ...(keys || [])];
      this.first = (o && o.first) ?? 1;
      this.on = !!runner.opts.hardcore;
      this.cel = null;
      if (this.on) {
        const sv = store.get(this.def.id + ".hcsave", null);
        st.level = this.first;
        if (sv) for (const k of this.keys) if (k in sv) st[k] = sv[k];
      }
      this.last = st.score;
    }
    get lap() {
      return Math.floor((this.st.level - this.first) / this.def.levels);
    }
    mult() {
      return this.on ? this.lap + 2 : 1;
    }
    tag() {
      return this.on ? "HARDCORE · " : "";
    }
    // the chip in the side HUD: the multiplier in hardcore, the record otherwise
    hud(hiscore) {
      return this.on ? ["HARDCORE", "x" + this.mult(), "#ff6a7a"] : ["RÉCORD", String(Math.max(hiscore, this.st.score)), "#ffd84a"];
    }
    // a level starts (n as the player sees it): save the run
    reached(n) {
      if (!this.on) return;
      const sv = { shown: n };
      for (const k of this.keys) sv[k] = this.st[k];
      store.set(this.def.id + ".hcsave", sv);
    }
    lost() {
      if (this.on) store.set(this.def.id + ".hcsave", null);
    }
    // every frame: the points earned since the last one, multiplied
    tick() {
      if (!this.on) return;
      const d = this.st.score - this.last;
      if (d > 0) this.st.score += d * (this.mult() - 1);
      this.last = this.st.score;
    }
    // level n finished: at the end of a lap, a hardcore run says the points
    // now count more and goes on; a normal game is won (its ending opens
    // the hardcore mode). Returns true when the game was won: the game
    // doesn't build a next level behind the ending (that stalls a frame and
    // would unlock a level 21)
    cleared(n) {
      // the free version ends at its last level
      if (this.runner.freeStop(n, this.st.score)) return true;
      if (n % this.def.levels !== 0) return false;
      if (this.on) {
        // a whole lap of hardcore in one run: its achievement
        store.set(this.def.id + ".hclap", true);
        Retro.achievements();
        this.cel = { t: 0, lap: Math.floor(n / this.def.levels) + 2 };
        Sound.sfx("life");
        return false;
      }
      this.runner.win(this.st.score);
      return true;
    }
    updateCel(inp) {
      if (++this.cel.t > 60 && (inp.pressed.a || inp.pressed.b || inp.pressed.start)) {
        this.cel = null;
        Sound.sfx("select");
      }
    }
    drawCel() {
      const W = Retro.W, c = this.cel;
      const DW = 540, DH = 200;
      const k = Math.min(1, (W - 16) / DW, (U.clamp(W - 340, Math.min(W, 400), 680) + 40) / DW, (VH - 10) / DH);
      g.rect(0, 0, W, VH, "rgba(6,4,12,0.55)");
      ctx.save();
      ctx.translate(W / 2, VH / 2);
      const pop = Math.min(1, c.t / 20);
      ctx.scale(k * (0.8 + 0.2 * pop), k * (0.8 + 0.2 * pop));
      ctx.translate(-DW / 2, -DH / 2);
      // the texts fit the panel, however long their translation
      g.textMax = DW - 40;
      g.panel(0, 0, DW, DH, { r: 22, fill: "rgba(20,16,30,0.95)", stroke: "rgba(255,216,74,0.6)" });
      g.text("¡VUELTA COMPLETA!", DW / 2, 44, { max: DW - 30, size: 32, align: "center", color: g.lin(0, 24, 0, 62, ["#ffd0d4", "#ff6a7a", "#a01a2a"]), stroke: "#2a0a10", strokeWidth: 8 });
      g.text(T("Pasaste los {n} niveles de {game} en hardcore.", { n: this.def.levels, game: this.def.title }), DW / 2, 90, { max: DW - 30, size: 15, weight: 600, align: "center", color: "#fff2e0", shadow: false });
      g.text(T("Vuelve a empezar y ahora todo vale x{n}.", { n: c.lap }), DW / 2, 114, { max: DW - 30, size: 15, weight: 600, align: "center", color: "#ff8a94", shadow: false });
      if (c.t > 60 && (c.t >> 4) % 2 === 0) g.text("Tocá A para seguir", DW / 2, 166, { size: 16, align: "center", color: "#7dff9a" });
      g.textMax = undefined;
      ctx.restore();
    }
  }

  // the ☠ of the HARDCORE card, drawn once at each size
  const skull = (size, color, stroke) =>
    g.cached(`skull:${size}:${color}`, size * 1.4, size * 1.4, (c, w, h) => {
      c.font = `700 ${size}px ${font}, system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      c.lineWidth = size * 0.11;
      c.strokeStyle = stroke;
      c.strokeText("☠", w / 2, h / 2);
      c.fillStyle = color;
      c.fillText("☠", w / 2, h / 2);
    });

  // the cracks the HARDCORE card gets when it slams down: from its top and
  // bottom edges (sx, sy: which corner), each a line of points inwards
  const CRACKS = [
    [-1, -1, [[6, 8], [4, 15], [12, 21], [10, 30]]],
    [1, -1, [[-4, 7], [3, 14], [0, 24]]],
    [-1, 1, [[5, 6], [2, 14], [10, 19]]],
    [1, 1, [[-6, 8], [-2, 16], [-9, 23], [-6, 31]]],
  ];

  // Runs a game definition with shared pause / game over handling.
  class GameRunner {
    // opts.hardcore: a game's run-until-you-die mode (the game keeps its own save)
    constructor(def, level, opts) {
      this.def = def;
      this.level = level || 1;
      this.opts = opts || {};
      this.isGame = true;
      this.start();
    }
    // a level won (its "clear" fanfare): the achievements it gives come out
    // now, over the celebration, and not over the next level
    cleared() {
      this.won = true;
      const L = this.def.levels, n = this.level, hc = this.hc && this.hc.on;
      if (this.opts.daily || !L) return Retro.achievements();
      Retro.achievements({ id: this.def.id, lvl: hc ? 0 : Math.min(n + 1, L), win: !hc && n >= L, hc: hc && n % L === 0 });
    }
    destroyGame() {
      if (this.game && this.game.destroy) this.game.destroy();
    }
    setPaused(v) {
      if (this.game && this.game.onPause) this.game.onPause(v);
    }
    // out of the pause: a 3, 2, 1 count first (the game stays still), so
    // you aren't caught off guard when it starts moving again
    resume() {
      this.mode = "count";
      this.cnt = 3 * 60;
      Sound.sfx("move");
    }
    // the game's how-to-play screen is up: the touch controls are hidden so
    // they cover none of it, and a tap anywhere (or START) begins
    inIntro() {
      return this.mode === "play" && !!(this.game && this.game.intro && this.game.intro());
    }
    tap(x, y) {
      if (this.inIntro() || this.mode === "over") this.tapped = true;
      if (this.mode === "over") this.tapAt = { x, y };
    }
    start() {
      this.destroyGame();
      if (window.retroLog) retroLog.game(this.def.id, this.level, this.opts.hardcore);
      this.mode = "play";
      this.t = 0;
      const api = {
        gameOver: (score) => this.gameOver(score),
        // the last level cleared (outside hardcore): the game is won
        win: (score) => this.win(score),
        music: (song, resume) => Sound.music(song, resume),
        stopMusic: () => Sound.stopMusic(),
        sfx: (n, v) => {
          // a level won: the music stops (as when you lose) for the fanfare,
          // and comes back when the next level starts
          if (window.retroLog) retroLog.sfx(n);
          if (n === "clear" && this.mode === "play") this.cleared();
          if (n === "clear" && this.started && this.mode === "play") {
            this.hush = true;
            Sound.stopMusic();
          }
          Sound.sfx(n, v);
        },
        hiscore: Retro.hiscore(this.def.id),
        level: this.level,
        opts: this.opts,
        // games call this whenever a level starts: it unlocks the level in the
        // level select, and a retry after game over resumes from it
        reached: (n) => {
          if (window.retroLog) retroLog.level(n);
          this.won = false;
          // a level the free version doesn't have (bought and refunded since
          // it was picked, say): it ends before it's played
          if (this.freeStop(n - 1)) return;
          this.level = n;
          // (the challenge's level doesn't open the levels up to it)
          if (n > Retro.progress(this.def.id) && !this.opts.daily) store.set("lvl." + this.def.id, n);
          Retro.achievements();
          // the next level's sprites, made bit by bit while this one is played
          if (this.def.art) Retro.warm(this.def.art, n + 1);
          if (this.hc) this.hc.reached(n);
          if (this.hush) {
            this.hush = false;
            if (this.def.music) Sound.music(this.game.song || this.def.music);
          }
        },
        // level n cleared: in the free version, past its levels the game
        // ends (true: the game doesn't build the next level)
        freeStop: (n, score) => this.freeStop(n, score),
        hardcore: (st, keys, o) => (this.hc = new Hardcore(this, st, keys, o)),
        // hardcore: how the game saves and restores everything it is in the
        // middle of ({ save: () => data, load: (data) => {} }), so a run left
        // mid-level carries on just as it was
        persist: (p) => (this.persist = p),
      };
      this.hc = null;
      this.persist = null;
      this.hush = false;
      this.won = false;
      this.started = false;
      // a hardcore run left mid-level: read (and wiped, it's used once)
      const snapKey = this.def.id + ".hcsnap";
      const snap = this.opts.hardcore ? store.get(snapKey, null) : null;
      if (snap) store.set(snapKey, null);
      this.game = this.def.create(api);
      if (snap && this.persist) {
        try {
          this.persist.load(Retro.unpack(snap));
          if (this.hc) this.hc.last = this.hc.st.score;
          // it comes back paused, so you can get ready
          this.mode = "pause";
          this.setPaused(true);
        } catch (e) {
          console.error(e);
        }
      }
      this.started = true;
      if (this.def.music) Sound.music(this.game.song || this.def.music);
      Sound.sfx("start");
    }
    // Back / ☰ during a game: first a warning that the run (and the
    // power-ups it carries) will be lost; ☰ again or A leaves, B stays
    onBack() {
      Sound.sfx("select");
      if (this.mode === "confirm" || this.mode === "over") Retro.toMenu();
      else this.askLeave();
      return true;
    }
    askLeave() {
      if (window.retroLog) retroLog.askLeave();
      this.before = this.mode;
      if (this.mode === "play") {
        this.setPaused(true);
        Sound.stopMusic();
      }
      this.mode = "confirm";
    }
    // a hardcore run being left (to the menu, or the app to the background):
    // everything as it is now, to carry on from here next time
    saveSnap() {
      if (!this.opts.hardcore || !this.persist || this.mode === "over") return;
      try {
        store.set(this.def.id + ".hcsnap", Retro.pack(this.persist.save()));
      } catch (e) {
        console.error(e);
      }
    }
    gameOver(score) {
      if (this.mode === "over") return;
      if (this.hc) this.hc.lost();
      if (this.opts.hardcore) store.set(this.def.id + ".hcsnap", null);
      this.end(null, score);
    }
    // the free version's last level cleared: its own ending, which invites
    // to buy the full version (the progress is kept for when it's bought)
    freeStop(n, score) {
      // the daily challenge: its level cleared, the run is over
      if (this.opts.daily) {
        if (n < this.opts.level) return false;
        if (this.mode === "over") return true;
        if (score === undefined) try { score = (this.game._peek && this.game._peek().st.score) || 0; } catch (e) { score = 0; }
        this.daily = Retro.daily.cleared(this.opts.daily, Math.floor(score || 0));
        this.end("daily", score || 0);
        return true;
      }
      if (this.opts.hardcore || Retro.full() || n < Retro.FREE) return false;
      if (this.mode === "over") return true;
      // the next level waits, open, for when the full version is bought
      if (n < this.def.levels && n + 1 > Retro.progress(this.def.id)) store.set("lvl." + this.def.id, n + 1);
      Retro.achievements();
      if (score === undefined) try { score = (this.game._peek && this.game._peek().st.score) || 0; } catch (e) { score = 0; }
      // its medal first (the level 5 one), and the end of the free levels
      // once the trophy room closes
      if (!Retro.cheerFirst(() => this.mode !== "over" && this.end("free", score || 0))) this.end("free", score || 0);
      return true;
    }
    // all the levels cleared: the run ends with the big celebration, which
    // also opens the hardcore mode
    win(score) {
      if (this.mode === "over") return;
      const key = this.def.id + ".hardcore";
      this.first = !store.get(key, false);
      store.set(key, true);
      Retro.achievements();
      this.end("win", score);
    }
    // the end of a run: sad (no record), record, or win
    end(kind, score) {
      if (window.retroLog) retroLog.end(kind || (Math.floor(score) > Retro.hiscore(this.def.id) ? "record" : "sad"), Math.floor(score));
      this.mode = "over";
      this.t = 0;
      this.tapped = false;
      score = Math.floor(score);
      this.score = score;
      const hi = Retro.hiscore(this.def.id);
      this.prevHi = hi;
      this.record = kind !== "daily" && score > hi;
      if (this.record) store.set("hi." + this.def.id, score);
      this.hi = Math.max(hi, score);
      this.kind = kind || (this.record ? "record" : "sad");
      this.fx = new Particles();
      this.conf = [];
      // winning: the final scene first (phase 1); losing: straight to the summary
      this.phase = this.kind === "win" ? 1 : 2;
      this.pt = 0;
      this.word = Array.from(T("¡VICTORIA!"));
      this.pan = null;
      this.shown = 0;
      this.cnt0 = this.cntEnd = this.punch = this.numPunch = -1;
      this.lastTick = -9;
      this.shake = 0;
      this.btns = null;
      Sound.stopMusic();
      Sound.sfx({ sad: "sad", record: "over", win: "victory" }[this.kind] || "over");
      this.setPaused(true);
    }
    update(inp) {
      this.t++;
      if (this.mode === "play") {
        if (this.inIntro() && (this.tapped || inp.pressed.start)) inp = { held: inp.held, pressed: Object.assign({}, inp.pressed, { a: true, start: false }) };
        this.tapped = false;
        if (inp.pressed.start) {
          this.mode = "pause";
          this.keys = [];
          this.cheatT = 0;
          this.setPaused(true);
          Sound.stopMusic();
          Sound.sfx("pause");
          return;
        }
        if (this.hc && this.hc.cel) this.hc.updateCel(inp);
        else {
          this.game.update(inp);
          if (this.hc) this.hc.tick();
        }
      } else if (this.mode === "pause") {
        if (this.cheatT > 0) this.cheatT--;
        for (const d of ["up", "down", "left", "right"]) {
          if (!inp.pressed[d]) continue;
          this.keys = (this.keys || []).concat(d).slice(-CHEAT.length);
          // only in the full version: the free one has no cheat at all
          if (this.keys.join() === CHEAT.join() && Retro.full()) {
            this.keys = [];
            this.cheatOn = Retro.toggleCheat();
            this.cheatT = 180;
            Sound.sfx(this.cheatOn ? "life" : "hit");
          }
        }
        if (inp.pressed.start || inp.pressed.a) {
          this.resume();
        } else if (inp.pressed.select) {
          Sound.sfx("select");
          this.askLeave();
        }
      } else if (this.mode === "confirm") {
        if (inp.pressed.a || inp.pressed.select) {
          Sound.sfx("select");
          Retro.toMenu();
        } else if (inp.pressed.b || inp.pressed.start) {
          Sound.sfx("select");
          this.mode = this.before;
          if (this.mode === "play" || this.mode === "count") this.resume();
        }
      } else if (this.mode === "count") {
        if (inp.pressed.start) {
          // START again: back to the pause
          this.mode = "pause";
          this.keys = [];
          this.cheatT = 0;
          Sound.sfx("pause");
        } else if (--this.cnt <= 0) {
          this.mode = "play";
          this.setPaused(false);
          Sound.sfx("select");
          if (this.def.music && !this.hush) Sound.music(this.game.song || this.def.music, true);
        } else if (this.cnt % 60 === 0) Sound.sfx("move");
      } else if (this.mode === "over") {
        if (this.game.updateOver) this.game.updateOver();
        const go = this.tapped || inp.pressed.start || inp.pressed.a, at = this.tapAt;
        this.tapped = false;
        this.tapAt = null;
        if (this.t > 20 && inp.pressed.select) return Retro.toMenu();
        this.updateEnding(go, inp, at);
      }
    }
    draw() {
      // the ending covers the whole screen once it has faded in: the game
      // under it isn't drawn any more
      if (this.mode !== "over" || this.t < 30) this.game.draw(g);
      if (this.hc && this.hc.cel) this.hc.drawCel();
      const W = Retro.W;
      if (this.mode === "pause") {
        g.rect(0, 0, W, VH, "rgba(5,8,20,0.55)");
        g.panel(W / 2 - 130, 110, 260, 140);
        g.text("PAUSA", W / 2, 150, { size: 34, align: "center", color: "#ffd84a" });
        g.text("START  continuar", W / 2, 192, { size: 14, weight: 600, align: "center", color: "#dfe6ff" });
        g.text("☰  menú", W / 2, 218, { size: 14, weight: 600, align: "center", color: "#dfe6ff" });
        if (this.cheatT > 0) {
          ctx.globalAlpha = Math.min(1, this.cheatT / 30);
          g.text(this.cheatOn ? "TRUCO ACTIVADO: todos los niveles abiertos" : "TRUCO DESACTIVADO: niveles bloqueados", W / 2, 278, { size: 15, align: "center", color: this.cheatOn ? "#7dff9a" : "#ff9aa8", stroke: "rgba(20,10,40,0.85)", strokeWidth: 5 });
          ctx.globalAlpha = 1;
        }
      } else if (this.mode === "count") {
        // the number pops in big and shrinks into its second
        const n = Math.ceil(this.cnt / 60), f = 1 - (this.cnt % 60 || 60) / 60;
        g.rect(0, 0, W, VH, "rgba(5,8,20," + (0.18 + 0.1 * n) + ")");
        ctx.save();
        ctx.translate(W / 2, VH / 2);
        const k = 1.6 - 0.6 * Math.min(1, f * 4);
        ctx.scale(k, k);
        ctx.globalAlpha = f > 0.8 ? (1 - f) * 5 : 1;
        g.text(String(n), 0, 22, { size: 64, align: "center", color: g.lin(0, -30, 0, 30, ["#fff6c0", "#ffd84a", "#e08a10"]), stroke: "#2a1400", strokeWidth: 8 });
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (this.mode === "confirm") {
        const PW = Math.min(420, W - 24);
        g.rect(0, 0, W, VH, "rgba(5,8,20,0.62)");
        g.panel(W / 2 - PW / 2, 92, PW, 176, { stroke: "rgba(255,107,129,0.7)" });
        g.textMax = PW - 28;
        g.text("¿SALIR AL MENÚ?", W / 2, 128, { size: 26, align: "center", color: "#ff6b81" });
        if (this.opts.hardcore) {
          // a hardcore run is kept just as it is (what you killed, broke and lost)
          g.text("La partida hardcore queda guardada tal como está:", W / 2, 162, { size: 13, weight: 600, align: "center", color: "#dfe6ff" });
          g.text("cuando vuelvas, seguís desde acá.", W / 2, 180, { size: 13, weight: 600, align: "center", color: "#ff9aa8" });
        } else {
          g.text("Se va a cerrar la partida: vas a perder", W / 2, 162, { size: 13, weight: 600, align: "center", color: "#dfe6ff" });
          g.text("el progreso y las mejoras que tengas.", W / 2, 180, { size: 13, weight: 600, align: "center", color: "#dfe6ff" });
        }
        g.text("A / ☰  salir", W / 2 - PW / 4, 238, { max: PW / 2 - 14, size: 15, align: "center", color: "#ff9aa8" });
        g.text("B / START  seguir", W / 2 + PW / 4, 238, { max: PW / 2 - 14, size: 15, align: "center", color: "#7dff9a" });
        g.textMax = undefined;
      } else if (this.mode === "over") this.drawEnding();
    }
    // The end of a run, frame by frame. Losing (sad or with a record) is the
    // summary: the score card falls in and bounces, then the points count up
    // (and a new record lands with a punch). Winning is three parts: the
    // final scene full screen (phase 1), the same summary (2) and the
    // HARDCORE card (3). go: a tap / A / START this frame; at: where the tap was.
    updateEnding(go, inp, at) {
      const W = Retro.W, t = this.t, fx = this.fx, win = this.kind === "win";
      this.pt++;
      if (this.shake > 0) this.shake--;
      // the mood: golden sparks with a record, fireworks and confetti when won
      if ((this.kind === "record" || this.kind === "free" || this.kind === "daily") && t > 20 && t % 9 === 0)
        fx.burst(U.rnd(40, W - 40), U.rnd(20, 120), 14, ["#fff6c0", "#ffd23f", "#ffb03a", "#ffffff"], { speed: 2.6, life: 60, gravity: 0.04, rmin: 1, r: 2.6 });
      if (win && this.phase < 3) {
        const big = this.phase === 1, every = big ? 10 : 16;
        if (t > 6 && t % every === 0) {
          const cols = U.pick([["#ffffff", "#ffd23f", "#ff8a3d"], ["#ffffff", "#7dff9a", "#36d1dc"], ["#ffffff", "#ff6ad8", "#c49aff"], ["#ffffff", "#ff6b81", "#ffd23f"]]);
          fx.burst(U.rnd(40, W - 40), U.rnd(30, big ? 200 : 150), big ? 44 : 30, cols, { speed: big ? 5.2 : 4, min: 2.5, life: big ? 80 : 66, gravity: 0.05, drag: 0.96, rmin: 1, r: big ? 3.2 : 2.8 });
          if (t % (every * 3) === 0) Sound.sfx("pop", 0.5);
        }
        // confetti from the top, flipping as it falls
        if (this.conf.length < 120 && t % 2 === 0)
          this.conf.push({ x: U.rnd(0, W), y: -8, vx: U.rnd(-0.6, 0.6), vy: U.rnd(0.8, 1.6), rot: U.rnd(0, 6), vr: U.rnd(-0.12, 0.12), ph: U.rnd(0, 6), w: U.rnd(4, 7), h: U.rnd(2.5, 4), c: U.pick(["#ffd23f", "#ff6ad8", "#7dff9a", "#36d1dc", "#ff6b81", "#c49aff", "#ffffff"]) });
      }
      for (let i = this.conf.length - 1; i >= 0; i--) {
        const c = this.conf[i];
        c.x += c.vx + Math.sin(t * 0.05 + c.ph) * 0.4;
        c.y += c.vy;
        c.rot += c.vr;
        if (c.y > VH + 10) this.conf.splice(i, 1);
      }
      if (this.phase === 1) this.updateFinale(go);
      else if (this.phase === 2) this.updateSummary(go);
      else this.updateCard(inp, at);
      fx.update();
    }
    phaseTo(n) {
      this.phase = n;
      this.pt = 0;
    }
    // phase 1: "¡VICTORIA!" drops in letter by letter over the final scene;
    // a tap (after a second, so it isn't skipped by accident) moves on
    updateFinale(go) {
      const pt = this.pt, n = this.word.length;
      for (let i = 0; i < n; i++) if (pt === 14 + i * 5 && this.word[i].trim()) Sound.sfx("stamp", 0.8, 1 + i * 0.07);
      if (pt === 14 + n * 5 + 6) this.shake = 8;
      if (pt >= 270 || (go && pt > 60)) this.phaseTo(2);
    }
    // phase 2 (and all of losing): the card bounces in, the points count up
    updateSummary(go) {
      // pt: frames into this phase (the card's fall); t: the clock of the count
      const pt = this.pt, t = this.t, kind = this.kind, p = this.pan;
      if (!p && pt >= (kind === "win" ? 20 : 24)) this.pan = { y: -this.panelH() - 140, vy: 0, hits: 0, sq: 0, done: false };
      else if (p) {
        p.sq *= 0.8;
        if (!p.done) {
          p.vy += 0.9;
          p.y += p.vy;
          if (p.y >= 0) {
            const v = p.vy;
            p.y = 0;
            p.hits++;
            p.sq = Math.min(1, v / 20);
            if (p.hits === 1) {
              Sound.sfx("bump", 0.9);
              this.dust();
            } else Sound.sfx("bump", 0.35);
            p.vy = -v * (kind === "sad" ? 0.24 : 0.42);
            if (Math.abs(p.vy) < 2.4) {
              p.vy = 0;
              p.done = true;
              this.cnt0 = t;
            }
          }
        }
      }
      // the count: ease-out, longer for bigger scores; a tick every few frames
      if (this.cnt0 >= 0 && this.cntEnd < 0) {
        const u = this.countDur() ? Math.min(1, (t - this.cnt0) / this.countDur()) : 1;
        const v = Math.round(this.score * (1 - Math.pow(1 - u, 3)));
        if (v !== this.shown && t - this.lastTick >= 3) {
          Sound.sfx("tick", 0.9, 1 + u * 0.8);
          this.lastTick = t;
        }
        this.shown = v;
        if (this.record && this.punch < 0 && this.prevHi > 0 && v > this.prevHi) this.recordPunch();
        if (u >= 1) this.countDone();
      }
      if (!go) return;
      if (this.cntEnd < 0) {
        // a tap while it counts: straight to the total
        if (p) (p.y = 0), (p.vy = 0), (p.done = true);
        else this.pan = { y: 0, vy: 0, hits: 1, sq: 0, done: true };
        this.shown = this.score;
        this.countDone();
      } else if (this.ready()) {
        Sound.sfx("select");
        if (kind === "win") this.phaseTo(3);
        // the free levels are over: the full version (once bought, on to the next level)
        else if (kind === "free") Retro.full() ? Retro.play(this.def, Retro.FREE + 1) : Retro.openShop();
        else if (kind === "daily") Retro.toMenu();
        else this.start();
      }
    }
    countDur() {
      return this.score > 0 ? U.clamp(60 + 14 * Math.log10(this.score + 1), 72, 120) : 0;
    }
    countDone() {
      this.cntEnd = this.t;
      this.numPunch = this.t;
      Sound.sfx("tally");
      if (this.record && this.punch < 0) this.recordPunch();
    }
    ready() {
      return this.cntEnd >= 0 && this.t >= this.cntEnd + 14;
    }
    // the new record lands: big, bouncing down to size, with a jolt and sparks
    recordPunch() {
      this.punch = this.t;
      this.shake = 14;
      Sound.sfx("life");
      const W = Retro.W, PW = Math.min(330, W - 24), y = 112 + 90;
      const gold = ["#fff6c0", "#ffd23f", "#ffb03a", "#ffffff"];
      for (let i = 0; i < 6; i++) this.fx.burst(W / 2 + (i - 2.5) * (PW / 6), y + (i % 2 ? -10 : 10), 14, gold, { speed: 4, min: 1.5, life: 50, gravity: 0.06, rmin: 1, r: 2.8 });
    }
    // the dust (sparks when it's golden) the card raises where it lands
    dust() {
      const W = Retro.W, PW = Math.min(330, W - 24), y = 112 + this.panelH();
      const cols = { sad: ["#9aaee0", "#c8d4ff", "#6f80b8"], record: ["#ffd23f", "#fff6c0", "#ffb03a"], free: ["#ffd23f", "#fff6c0", "#ffb03a"], daily: ["#ffd23f", "#fff6c0", "#ff8a3d"], win: ["#ffd23f", "#ff6ad8", "#ffffff"] }[this.kind];
      for (let i = 0; i < 9; i++) this.fx.burst(W / 2 - PW / 2 + (i / 8) * PW, y, 3, cols, { speed: 2.4, min: 0.6, up: 1.4, life: 34, gravity: 0.08, drag: 0.92, rmin: 1, r: 2.4 });
    }
    // a game counted in waves (SUPERNOVA) rather than levels
    waves() {
      return ((this.def.hardcore && this.def.hardcore.unit) || "oleada") === "oleada";
    }
    panelH() {
      return this.kind === "win" ? 174 : 152;
    }
    // phase 3: the HARDCORE card slams down; its buttons, or A / B / ☰
    updateCard(inp, at) {
      const pt = this.pt;
      if (pt === 12) {
        this.shake = 18;
        Sound.sfx("boom", 0.7);
        Sound.sfx("doom");
        const W = Retro.W;
        for (let i = 0; i < 8; i++) this.fx.burst(W / 2 + U.rnd(-200, 200), VH / 2 + U.rnd(-110, 110), 10, ["#ff4a5a", "#ff8a94", "#a01a2a", "#ffd0d4"], { speed: 3.4, life: 46, gravity: 0.05, rmin: 1, r: 2.6 });
      }
      if (pt < 36) return;
      let act = null;
      const b = this.btns;
      if (at && b) {
        for (const k in b) if (at.x >= b[k].x && at.x <= b[k].x + b[k].w && at.y >= b[k].y && at.y <= b[k].y + b[k].h) act = k;
      } else if (inp.pressed.a || inp.pressed.start) act = "hc";
      else if (inp.pressed.b) act = "again";
      if (!act) return;
      Sound.sfx("select");
      if (act === "hc") Retro.play(this.def, 1, { hardcore: true });
      else if (act === "again") {
        this.level = 1;
        this.start();
      } else Retro.toMenu();
    }
    // The end of a run, in the game's own world: the game paints the scene
    // (game.ending: its backdrop and its characters in the side columns; a
    // won game, game.victory full screen if it has one), and over it go the
    // mood (a cold veil and falling tears when there's no record, golden
    // sparks with one, fireworks and confetti when the game is won), the
    // title and the score card.
    drawEnding() {
      const W = Retro.W, H = VH, t = this.t, pt = this.pt, kind = this.kind, E = this.def.ending || {}, win = kind === "win";
      const PW = Math.min(330, W - 24), side = Math.max(0, (W - PW) / 2);
      const lay = { W, H, side, lx: side / 2, rx: W - side / 2, ground: H - 14 };
      const fade = Math.min(1, t / 30);
      ctx.save();
      if (this.shake) ctx.translate(U.rnd(-1, 1) * this.shake * 0.4, U.rnd(-1, 1) * this.shake * 0.4);
      // the scene: the final one full screen first, then the usual one,
      // cross-faded as the summary comes in
      ctx.save();
      ctx.globalAlpha = fade;
      const full = win && this.game.victory ? (this.phase === 1 ? 1 : this.phase === 2 ? 1 - Math.min(1, pt / 24) : 0) : 0;
      if (full > 0) this.game.victory(t, { W, H, ground: H - 14 });
      if (full < 1) {
        ctx.globalAlpha = fade * (1 - full);
        // (the free version's end: the games' happy scene, as with a record)
        if (this.game.ending) this.game.ending(kind === "free" || kind === "daily" ? "record" : kind, t, lay);
        else g.rect(0, 0, W, H, "#0a0c20");
      }
      ctx.restore();
      // the mood
      if (kind === "sad") {
        g.rect(0, 0, W, H, `rgba(10,16,40,${0.5 * fade})`);
        g.motes(t, 46, E.tears || ["rgba(160,190,255,0.8)", "rgba(120,150,220,0.7)"], { vy: -1.6, r: 1.1, alpha: 0.7 });
      } else g.rect(0, 0, W, H, `rgba(8,6,20,${(win ? 0.12 : 0.22) * fade})`);
      if (win && this.phase < 3) this.drawGlory();
      this.fx.draw();
      this.drawConfetti();
      // the title: it drops and sways when sad, pops and beats with a record,
      // and when won it comes in letter by letter, then moves up
      if (win) this.drawWord(E);
      else {
        const T1 = kind === "free" ? "¡NIVELES GRATIS SUPERADOS!" : kind === "daily" ? "¡DESAFÍO SUPERADO!" : (E[kind] || [])[0] || "FIN DEL JUEGO";
        const sub = kind === "free" ? "Los demás niveles están en la versión completa" : kind === "daily" ? "Mañana hay otro desafío, en otro juego" : (E[kind] || [])[1];
        const cols = kind === "sad" ? ["#eef2ff", "#9aaee0", "#4e5e94"] : ["#fff6c0", "#ffd23f", "#ff8a3d"];
        ctx.save();
        if (kind === "sad") {
          const e = Math.min(1, t / 45);
          ctx.translate(W / 2, 66 - 50 * Math.pow(1 - e, 3));
          ctx.rotate(Math.sin(t * 0.03) * 0.02 * e);
        } else {
          const pop = Math.min(1, t / 18);
          const k = (0.6 + 0.4 * (1 - Math.pow(1 - pop, 3)) + (pop === 1 ? Math.sin(t * 0.12) * 0.025 : 0)) * 0.96;
          ctx.translate(W / 2, 66);
          ctx.scale(k, k);
        }
        ctx.globalAlpha = fade;
        g.text(T1, 0, 0, { max: W - 24, size: 32, align: "center", color: g.lin(0, -18, 0, 16, cols), stroke: kind === "sad" ? "#0c1230" : "#2a140a", strokeWidth: 8 });
        ctx.restore();
        ctx.globalAlpha = fade;
        if (sub) g.text(sub, W / 2, 96, { max: W - 24, size: 14, weight: 600, align: "center", color: kind === "sad" ? "#c8d4ff" : E.color || "#fff2e0", stroke: "rgba(8,8,24,0.85)", strokeWidth: 5 });
        ctx.globalAlpha = 1;
      }
      if (this.pan) this.drawCard(PW);
      ctx.restore();
      if (this.phase === 3) this.drawHardcore();
    }
    // when won: light rays turning behind the title and a gleam sweeping by
    drawGlory() {
      const W = Retro.W, H = VH, t = this.t;
      const e = this.phase === 1 ? 1 : this.phase === 2 ? 1 - Math.min(1, this.pt / 24) : 0;
      const cy = H * 0.42 + (62 - H * 0.42) * (1 - e);
      const a = Math.min(1, t / 40) * (0.35 + 0.65 * e);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(W / 2, cy);
      ctx.rotate(t * 0.004);
      const R = W * 0.8;
      ctx.fillStyle = g.rad(0, 0, 10, R, [`rgba(255,230,150,${0.13 * a})`, `rgba(255,150,220,${0.05 * a})`, "rgba(0,0,0,0)"]);
      for (let i = 0; i < 14; i++) {
        const b = (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, b, b + 0.17);
        ctx.fill();
      }
      ctx.restore();
      // the gleam: a slanted band of light crossing the screen now and then
      const s = (t % 200) / 70;
      if (s < 1) {
        const x = -120 + s * (W + 240);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = g.lin(x - 60, 0, x + 60, 0, ["rgba(255,255,255,0)", `rgba(255,250,220,${0.14 * a})`, "rgba(255,255,255,0)"]);
        ctx.beginPath();
        ctx.moveTo(x - 60, 0);
        ctx.lineTo(x + 60, 0);
        ctx.lineTo(x + 60 - 90, H);
        ctx.lineTo(x - 60 - 90, H);
        ctx.fill();
        ctx.restore();
      }
    }
    drawConfetti() {
      for (const c of this.conf) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(Math.cos(this.t * 0.15 + c.ph), 1);
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
    }
    // "¡VICTORIA!": each letter drops in big and lands with a thud; the word
    // beats, and with the summary it moves up and shrinks to the title's place
    drawWord(E) {
      const W = Retro.W, H = VH, pt = this.pt, word = this.word, n = word.length;
      const e = this.phase === 1 ? 0 : this.phase === 2 ? 1 - Math.pow(1 - Math.min(1, pt / 24), 3) : 1;
      const size = 58;
      let tw = 0;
      const ws = word.map((c) => g.textWidth(c, size) + 1);
      for (const w of ws) tw += w;
      const fit = Math.min(1, (W - 30) / tw);
      const k = fit * (1 + (0.58 - 1) * e), cy = H * 0.4 + (64 - H * 0.4) * e;
      const landed = this.phase > 1 || pt >= 14 + n * 5 + 6;
      const beat = landed ? 1 + Math.sin(this.t * 0.1) * 0.025 : 1;
      ctx.save();
      ctx.translate(W / 2, cy);
      ctx.scale(k * beat, k * beat);
      let x = -tw / 2;
      word.forEach((c, i) => {
        const a0 = 14 + i * 5, u = this.phase > 1 ? 1 : U.clamp((pt - a0) / 9, 0, 1);
        const cx = x + ws[i] / 2;
        x += ws[i];
        if (u <= 0) return;
        const s = 1 + 1.6 * Math.pow(1 - u, 2);
        ctx.save();
        ctx.translate(cx, -(1 - u) * 30);
        ctx.scale(s, s);
        ctx.globalAlpha = u;
        // each letter drawn once (a thick outline of big letters, growing and
        // beating, was painted anew every frame: a slideshow on the phone)
        const lw = ws[i] + 24, lh = size * 1.6;
        const img = g.cached(`vic:${c}:${size}:${font}`, lw, lh, (cc) => {
          const grad = cc.createLinearGradient(0, lh / 2 - 30, 0, lh / 2 + 26);
          ["#ffffff", "#ffe36a", "#ff9a3d", "#ff5ab0"].forEach((col, j) => grad.addColorStop(j / 3, col));
          textOn(cc, c, lw / 2, lh / 2, { size, align: "center", color: grad, stroke: "#2a0c1a", strokeWidth: 10, shadow: false });
        });
        ctx.drawImage(img, -lw / 2, -lh / 2, lw, lh);
        ctx.restore();
      });
      ctx.restore();
      // the game's line under it
      if (E.win) {
        const a = this.phase > 1 ? 1 : U.clamp((pt - (14 + n * 5 + 10)) / 20, 0, 1);
        ctx.globalAlpha = a;
        g.text(E.win, W / 2, cy + 46 * (1 - e) + 32 * e, { max: W - 24, size: 16 - 2 * e, weight: 600, align: "center", color: E.color || "#fff2e0", stroke: "rgba(8,8,24,0.85)", strokeWidth: 5 });
        ctx.globalAlpha = 1;
      }
    }
    // the score card: it falls in, squashes as it lands, and counts the points
    drawCard(PW) {
      const W = Retro.W, pt = this.t, kind = this.kind, p = this.pan, win = kind === "win";
      const PH = this.panelH(), px = W / 2 - PW / 2, py = 112 + p.y;
      ctx.save();
      const fall = !p.done && p.vy > 0 ? Math.min(0.07, p.vy * 0.004) : 0;
      ctx.translate(W / 2, py + PH);
      ctx.scale(1 + p.sq * 0.07 - fall * 0.5, 1 - p.sq * 0.09 + fall);
      ctx.translate(-W / 2, -(py + PH));
      const stroke = kind === "sad" ? "rgba(140,165,255,0.45)" : "rgba(255,216,74,0.75)";
      g.panel(px, py, PW, PH, { r: 18, fill: kind === "sad" ? "rgba(12,16,38,0.9)" : "rgba(20,14,34,0.9)", stroke });
      g.textMax = PW - 24;
      g.text("Puntos", W / 2, py + 20, { size: 12, weight: 600, align: "center", color: "#9fb4ff", shadow: false });
      // the number: a little jump when it gets there; golden from the record on
      const np = this.numPunch >= 0 ? Math.min(1, (pt - this.numPunch) / 14) : 1;
      const nk = 1 + 0.32 * Math.sin(np * Math.PI);
      ctx.save();
      ctx.translate(W / 2, py + 48);
      ctx.scale(nk, nk);
      g.text(String(this.shown), 0, 0, { size: 30, align: "center", color: this.punch >= 0 ? g.lin(0, -14, 0, 14, ["#fff6c0", "#ffd23f", "#ff9a3d"]) : "#ffffff" });
      ctx.restore();
      let y = py + 80;
      // the lines under it, once the count is done
      const la = this.cntEnd >= 0 ? Math.min(1, (pt - this.cntEnd) / 10) : 0;
      const line = (str, o, a) => {
        ctx.globalAlpha = a ?? la;
        g.text(str, W / 2, y, Object.assign({ size: 13, weight: 600, align: "center", shadow: false }, o));
        ctx.globalAlpha = 1;
        y += o && o.size >= 15 ? 22 : 19;
      };
      if (kind === "daily") {
        const d = this.daily || { streak: 1, first: true };
        line(d.streak > 1 ? T("Racha de {n} días seguidos", { n: d.streak }) : "Empezaste una racha: volvé mañana", { size: 15, color: "#ffb03a" });
        line(d.first ? "Desafío de hoy superado" : d.better ? T("Mejoraste tu puntaje de hoy ({n})", { n: d.prev }) : "Ya lo habías superado hoy", { color: "#ffe9a8" });
      } else if (this.record) {
        if (this.punch >= 0) {
          // lands big and bounces down to its size, then beats
          const d = pt - this.punch;
          const s = d < 40 ? 1 + 0.8 * Math.exp(-d / 7) * Math.cos(d * 0.42) : 1 + Math.sin(this.t * 0.14) * 0.05;
          ctx.save();
          ctx.translate(W / 2, y);
          ctx.scale(s, s);
          ctx.globalAlpha = Math.min(1, d / 3);
          g.text("¡NUEVO RÉCORD!", 0, 0, { size: 17, weight: 800, align: "center", color: "#ffd84a", stroke: "#3a1a04", strokeWidth: 4, shadow: false });
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        y += 22;
        line(this.prevHi > 0 ? T("Superaste tu récord de {prev} por {n} puntos", { prev: this.prevHi, n: this.score - this.prevHi }) : T("Tu primer récord en {game}", { game: this.def.title }), { color: "#ffe9a8" });
      } else if (this.hi === 0) {
        line("No sumaste puntos esta vez", { size: 15, color: "#ff9aa8" });
      } else if (this.score === this.hi) {
        line("Igualaste tu récord, pero no lo superaste", { size: 15, color: "#ff9aa8" });
        line(T("Récord  {n}", { n: this.hi }), { color: "#ffd84a" });
      } else {
        line("No superaste tu récord", { size: 15, color: kind === "sad" ? "#ff9aa8" : "#ffd84a" });
        line(T("Te faltaron {n} puntos · récord {hi}", { n: this.hi - this.score, hi: this.hi }), { color: "#c8d4ff" });
      }
      if (kind === "free") line(T(this.waves() ? "Pasaste las {n} oleadas gratis de {game}" : "Pasaste los {n} niveles gratis de {game}", { n: Retro.FREE, game: this.def.title }), { size: 15, color: "#7dff9a" });
      if (win) line(T(this.waves() ? "Pasaste las {n} oleadas de {game}" : "Pasaste los {n} niveles de {game}", { n: this.def.levels, game: this.def.title }), { size: 15, color: "#7dff9a" });
      if (this.ready() && this.phase === 2 && (pt >> 4) % 4 !== 3) {
        const go = win ? "Tocá para seguir" : kind === "daily" ? "Tocá para volver al menú" : this.opts.daily ? "Tocá para intentar de nuevo · ☰ menú" : kind === "free" ? (Retro.full() ? T("Tocá para seguir en el nivel {n} · ☰ menú", { n: Retro.FREE + 1 }) : "Tocá para ver la versión completa · ☰ menú") : this.opts.hardcore ? "Tocá para una nueva partida HARDCORE · ☰ menú" : T("Tocá para seguir en el nivel {n} · ☰ menú", { n: this.level });
        g.text(go, W / 2, py + PH - 16, { size: 12, weight: 600, align: "center", color: kind === "free" && !Retro.full() ? "#ffd84a" : "#7dff9a", shadow: false });
      }
      g.textMax = undefined;
      ctx.restore();
    }
    // The HARDCORE card, the last thing of a won game: it slams down over
    // the dimmed screen, cracks at the edges and glows red; it says the mode
    // is open, where it is and what it is, and offers to play it now.
    drawHardcore() {
      const W = Retro.W, H = VH, pt = this.pt, t = this.t;
      g.rect(0, 0, W, H, `rgba(10,2,6,${0.66 * Math.min(1, pt / 14)})`);
      if (pt < 4) return;
      const CW = Math.min(440, W - 20), CH = 236, cx = W / 2, cy = H / 2 + 10, top = -CH / 2;
      const u = Math.min(1, (pt - 4) / 8);
      const k = pt < 12 ? 1.8 - 0.8 * u * u : 1 + 0.05 * Math.exp(-(pt - 12) / 5) * Math.sin((pt - 12) * 0.9);
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.08);
      ctx.save();
      if (this.shake) ctx.translate(U.rnd(-1, 1) * this.shake * 0.4, U.rnd(-1, 1) * this.shake * 0.4);
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      ctx.globalAlpha = Math.min(1, (pt - 4) / 5);
      // the red glow behind it
      g.circle(0, 0, CW * 0.8, g.rad(0, 0, 20, CW * 0.8, [`rgba(255,40,60,${0.22 + 0.14 * pulse})`, "rgba(255,40,60,0)"]));
      g.rrect(-CW / 2, top + 6, CW, CH, 20, "rgba(0,0,0,0.45)");
      g.rrect(-CW / 2, top, CW, CH, 20, g.lin(0, top, 0, -top, ["#521020", "#2a0712", "#14030a"]), `rgba(255,80,90,${0.55 + 0.4 * pulse})`, 2.5);
      g.rrect(-CW / 2 + 6, top + 6, CW - 12, CH - 12, 15, null, "rgba(255,140,150,0.18)", 1);
      // the cracks the landing left at its corners
      if (pt >= 12) {
        const c = Math.min(1, (pt - 12) / 8);
        ctx.strokeStyle = "rgba(255,150,160,0.5)";
        ctx.lineWidth = 1.2;
        for (const [sx, sy, path] of CRACKS) {
          const x0 = sx * (CW / 2 - 40), y0 = (sy * CH) / 2;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          const m = Math.ceil(path.length * c);
          for (let i = 0; i < m; i++) ctx.lineTo(x0 + path[i][0] * -sx, y0 + path[i][1] * -sy);
          ctx.stroke();
        }
      }
      // the skull badge on its top edge
      g.circle(0, top + 2, 30, g.rad(-8, top - 8, 2, 32, ["#ff6a7a", "#a01a2a", "#3a0610"]), "#ffb0b8", 2);
      g.circle(0, top + 2, 38, g.rad(0, top + 2, 26, 40, [`rgba(255,60,80,${0.4 * pulse})`, "rgba(255,60,80,0)"]));
      g.sprite(skull(36, "#fff0f2", "#3a0610"), 0, top + 3);
      g.textMax = CW - 28;
      g.text(this.first ? "¡DESBLOQUEASTE EL MODO HARDCORE!" : "MODO HARDCORE", 0, top + 54, { size: 24, align: "center", color: g.lin(0, top + 40, 0, top + 68, ["#ffe0e4", "#ff6a7a", "#c0182c"]), stroke: "#1a0006", strokeWidth: 7 });
      g.text(T("Ahora lo encontrás al elegir el nivel de {game}.", { game: this.def.title }), 0, top + 86, { size: 13, weight: 600, align: "center", color: "#ffd0d4", shadow: false });
      g.text(this.waves() ? "Una sola partida desde la oleada 1, hasta morir:" : "Una sola partida desde el nivel 1, hasta morir:", 0, top + 105, { size: 13, weight: 600, align: "center", color: "#ffd0d4", shadow: false });
      g.text("cada vuelta es más difícil y los puntos valen más.", 0, top + 122, { size: 13, weight: 600, align: "center", color: "#ff9aa8", shadow: false });
      // the buttons
      const ba = U.clamp((pt - 24) / 10, 0, 1);
      ctx.globalAlpha *= ba;
      const BW = Math.min(280, CW - 40), bx = -BW / 2, by = top + 140, sw = (BW - 10) / 2;
      const hot = 0.5 + 0.5 * Math.sin(t * 0.12);
      g.rrect(bx, by + 3, BW, 40, 14, "rgba(0,0,0,0.4)");
      g.rrect(bx, by, BW, 40, 14, g.lin(0, by, 0, by + 40, ["#ff5a6a", "#c0182c", "#7a0a18"]), `rgba(255,${200 + 55 * hot},${200 + 55 * hot},0.9)`, 2);
      // the label, with the skull drawn once (an emoji is slow to draw every frame)
      const lab = T("☠ JUGAR HARDCORE").replace("☠", "").trim(), key = isTouch ? "" : "A · ";
      const lw = Math.min(BW - 40, g.textWidth(key + lab, 18)), sk = skull(18, "#ffffff", "#4a0610");
      g.sprite(sk, -lw / 2 - 2, by + 20);
      g.text(key + lab, sk.lw / 2 + 2, by + 20, { max: BW - 40, size: 18, align: "center", color: "#ffffff", stroke: "#4a0610", strokeWidth: 4 });
      for (const [i, label] of [[0, (isTouch ? "" : "B · ") + T("Jugar de nuevo")], [1, (isTouch ? "" : "☰ · ") + T("Menú")]]) {
        const x = bx + i * (sw + 10);
        g.rrect(x, by + 50, sw, 30, 12, "rgba(255,255,255,0.08)", "rgba(255,160,170,0.45)", 1.5);
        g.text(label, x + sw / 2, by + 65, { max: sw - 12, size: 13, weight: 600, align: "center", color: "#ffd0d4", shadow: false });
      }
      g.textMax = undefined;
      ctx.restore();
      ctx.globalAlpha = 1;
      // where the buttons are on the screen, for the taps (once it has landed)
      this.btns = {
        hc: { x: cx + bx, y: cy + by, w: BW, h: 40 },
        again: { x: cx + bx, y: cy + by + 50, w: sw, h: 30 },
        menu: { x: cx + bx + sw + 10, y: cy + by + 50, w: sw, h: 30 },
      };
    }
  }

  // The loading screen, as in the old cartridges: the game's title and its
  // hero running to the right along the progress bar, kicking up dust. The
  // hero comes from the small pack web/assets/carga (tools/art/carga.js),
  // loaded with the menu, or is drawn by the game (def.runner as a function:
  // runner(x, y, t, s), feet at (x, y), t ticks, s the size of the bar).
  // The bar fills in no less than FILL ticks, so the run can be seen.
  const LOAD_FILL = 54;
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function drawRunner(def, x, y, t) {
    const r = def.runner;
    if (!r) return false;
    if (typeof r === "function") return r(x, y, t) !== false;
    const name = r.frames[Math.floor((t * r.fps) / 60) % r.frames.length];
    const img = g.asset("carga/" + name, r.w, r.h);
    if (!img) return false;
    g.sprite(img, x + (r.dx || 0), y - r.h / 2 + (r.dy || 0));
    return true;
  }
  function loadingScene(def, onReady) {
    const col = def.color || "#ffffff";
    let t = 0, shown = 0, done = false, held = 0;
    const dust = [];
    // the bar: as wide as fits, under the middle of the screen
    const bar = () => {
      const BW = Math.min(Retro.W - 80, 380);
      return { BW, BH: 12, bx: Retro.W / 2 - BW / 2, by: VH / 2 + 34 };
    };
    const scene = {
      update() {
        t++;
        const [n, total] = assets.progress;
        // the bar follows the art loading, never faster than LOAD_FILL ticks
        const target = done ? 1 : 0.9 * Math.min(1, n / Math.max(1, total));
        shown = Math.min(target, shown + 1 / LOAD_FILL);
        if (done && shown >= 1 && ++held > 8) onReady();
        for (const d of dust) d.age++;
        // dust kicked up behind the runner's feet
        if (t % 5 === 0 && shown < 1) {
          const { BW, bx, by } = bar();
          dust.push({ x: bx + BW * shown - 10, y: by - 3, age: 0, s: 1.6 + ((t * 7) % 3) * 0.5 });
        }
        while (dust.length && dust[0].age > 18) dust.shift();
      },
      draw() {
        const W = Retro.W, cx = W / 2, cy = VH / 2;
        g.rect(0, 0, W, VH, g.lin(0, 0, 0, VH, ["#05060e", "#0d1024", "#05060e"]));
        g.rect(0, 0, W, VH, g.rad(cx, cy + 40, 10, W * 0.55, [rgba(col, 0.22), rgba(col, 0.06), "rgba(0,0,0,0)"]));
        // the title, lit with the game's colour
        g.text(def.title || "", cx, cy - 64, { size: 34, align: "center", max: W - 40, color: g.lin(0, cy - 82, 0, cy - 46, ["#ffffff", col, rgba(col, 0.75)]), stroke: "#05060e", strokeWidth: 8 });
        // the bar: a dark rounded track, the fill in the game's colour with
        // a shine, a glow at its leading edge
        const { BW, BH, bx, by } = bar();
        const fx = bx + BW * shown;
        g.rrect(bx - 3, by - 3, BW + 6, BH + 6, 9, "rgba(0,0,0,0.55)", rgba(col, 0.55), 1.5);
        if (shown > 0.01) {
          g.rrect(bx, by, Math.max(BH, BW * shown), BH, 6, g.lin(0, by, 0, by + BH, ["#ffffff", col, rgba(col, 0.6)]));
          g.rrect(bx + 3, by + 2, Math.max(0, BW * shown - 6), 3, 1.5, "rgba(255,255,255,0.45)");
          g.ellipse(fx, by + BH / 2, 16, 10, g.rad(fx, by + BH / 2, 0, 16, [rgba(col, 0.7), rgba(col, 0)]));
        }
        // the dust, fading as it rises
        for (const d of dust) {
          const k = d.age / 18;
          g.ellipse(d.x - k * 10, d.y - k * 8, d.s + k * 3, (d.s + k * 3) * 0.75, rgba(col, 0.35 * (1 - k)));
        }
        // the hero running along the top of the bar (a pulsing dot if the
        // game has none or its pack isn't in yet)
        if (!drawRunner(def, fx, by - 2, t)) g.ellipse(fx, by - 8, 5 + Math.sin(t * 0.3), 5 + Math.sin(t * 0.3), col);
        g.text("CARGANDO…", cx, by + BH + 22, { size: 14, align: "center", color: "rgba(255,255,255,0.75)", shadow: false });
      },
      onBack() {
        Retro.toMenu();
        return true;
      },
      ready() {
        done = true;
      },
    };
    return scene;
  }
  // The start-up screen: the menu's covers and the loading screens' heroes
  // load behind it, so the menu shows whole at once (not card by card). On
  // the menu's own background, the pack's title and every game's hero
  // running in a row along the bar; once all is in, the menu is drawn under
  // it (its covers made then, behind the full bar) and it fades into it.
  const BOOT_FILL = 70, BOOT_FADE = 24, BOOT_MAX = 8 * 60;
  function bootScene(onDone) {
    let t = 0, shown = 0, done = false, fade = 0;
    const packs = ["carga", "tienda", ...Retro.games.map((d) => d.iconArt).filter(Boolean)];
    assets.load(packs);
    const scene = {
      booting: true,
      update() {
        t++;
        const n = packs.filter((p) => assets.loaded[p]).length;
        // fonts too: the menu's texts are drawn once the font is in
        const fonts = !document.fonts || document.fonts.status === "loaded";
        if (!done && ((n === packs.length && fonts) || t > BOOT_MAX)) done = true;
        const target = done ? 1 : 0.92 * (n / packs.length);
        shown = Math.min(target, shown + 1 / BOOT_FILL);
        if (done && shown >= 1 && ++fade > BOOT_FADE) onDone();
      },
      draw() {
        const W = Retro.W, cx = W / 2;
        // from the full bar on, the menu underneath (its first frame makes the covers)
        if (fade > 0) Retro.menu.draw();
        const a = fade > 2 ? Math.max(0, 1 - (fade - 2) / (BOOT_FADE - 2)) : 1;
        if (a <= 0) return;
        ctx.save();
        ctx.globalAlpha = a;
        // the menu's background
        g.rect(0, 0, W, VH, g.lin(0, 0, W, VH, ["#151a3a", "#2a1650", "#10224a"]));
        for (let i = 0; i < 6; i++) {
          const x = (W * (i + 0.5)) / 6 + Math.sin(i * 1.7) * 60;
          const y = VH / 2 + Math.cos(i * 2.3) * 140;
          const col = ["#ff5a78", "#7a5cff", "#36d1dc", "#ffd23f", "#52e08a", "#ff8a3d"][i];
          ctx.globalAlpha = 0.16 * a;
          g.circle(x, y, 110, g.rad(x, y, 5, 110, [col, "rgba(0,0,0,0)"]));
        }
        ctx.globalAlpha = a;
        g.text("RETRO PACK", cx, 92 + Math.sin(t * 0.04) * 2, { size: 56, align: "center", color: g.lin(0, 66, 0, 118, ["#fff6c0", "#ffd23f", "#ff8a3d"]), stroke: "#2a1650", strokeWidth: 10, shadowColor: "rgba(0,0,0,0.5)" });
        g.text(T("{n} juegos clásicos · edición moderna", { n: Retro.games.length }), cx, 134, { size: 15, weight: 600, align: "center", color: "#c8d0ff" });
        // the bar
        const BW = Math.min(W - 80, 520), BH = 12, bx = cx - BW / 2, by = 262;
        g.rrect(bx - 3, by - 3, BW + 6, BH + 6, 9, "rgba(0,0,0,0.5)", "rgba(255,216,74,0.5)", 1.5);
        if (shown > 0.01) {
          g.rrect(bx, by, Math.max(BH, BW * shown), BH, 6, g.lin(bx, 0, bx + BW, 0, ["#ff5a78", "#7a5cff", "#36d1dc", "#ffd23f", "#52e08a", "#ff8a3d"]));
          g.rrect(bx + 3, by + 2, Math.max(0, BW * shown - 6), 3, 1.5, "rgba(255,255,255,0.45)");
          const fx = bx + BW * shown;
          g.ellipse(fx, by + BH / 2, 16, 10, g.rad(fx, by + BH / 2, 0, 16, ["rgba(255,255,255,0.7)", "rgba(255,255,255,0)"]));
        }
        // every game's hero, one after the other, running on the bar: each
        // in its own spot, lit in its colour once the bar reaches it
        const defs = Retro.games, step = BW / defs.length;
        defs.forEach((def, i) => {
          const x = bx + step * (i + 0.5);
          const lit = shown * BW >= step * (i + 0.5) - step * 0.4;
          ctx.globalAlpha = a * (lit ? 1 : 0.35);
          g.ellipse(x, by - 2, step * 0.32, 4, "rgba(0,0,0,0.35)");
          if (lit) g.ellipse(x, by - 24, step * 0.42, 30, g.rad(x, by - 24, 0, step * 0.42, [rgba(def.color || "#ffffff", 0.28), rgba(def.color || "#ffffff", 0)]));
          if (!drawRunner(def, x, by - 2, t + i * 7)) g.ellipse(x, by - 10, 5, 5, def.color || "#ffffff");
        });
        ctx.globalAlpha = a;
        g.text("CARGANDO…", cx, by + BH + 24, { size: 14, align: "center", color: "rgba(255,255,255,0.75)", shadow: false });
        ctx.restore();
      },
    };
    return scene;
  }
  Retro.bootScene = bootScene;

  // the small pack of the loading screens stays loaded (it's light)
  Retro.loadRunners = () => assets.games.carga || assets.load(["carga"]);

  // a game starts once its illustrations are in, after its loading screen
  Retro.play = (def, level, opts) => {
    // only this game's art stays in memory (and the loading screens' heroes,
    // and the full version panel's small picture, which opens over a game);
    // the rest goes as the game starts (the menu may still be up until then)
    const unload = () => {
      for (const id in assets.games) if (id !== def.art && id !== "carga" && id !== "tienda") assets.unload(id);
    };
    const start = () => {
      unload();
      Retro.setScene(new GameRunner(def, level, opts));
      if (def.art) Retro.warmAll(def.art);
    };
    // what the level draws first is made ahead (see "warm-up"), the screen
    // that's up (the menu, the loading bar) going on meanwhile
    const warmed = (then) => {
      warm.queue.length = 0;
      Retro.warm(def.art, level || 1);
      if (!warm.queue.length) return then();
      const from = scene;
      warm.then = () => scene === from && then();
    };
    if (!def.art) return start();
    if (assets.loaded[def.art]) return warmed(start);
    const t0 = Date.now();
    const loading = loadingScene(def, () => {
      if (scene === loading) start();
    });
    unload();
    Retro.setScene(loading);
    if (window.retroLog) retroLog.loading(def.art);
    assets.load([def.art]).then(() => {
      if (window.retroLog) retroLog.loaded(def.art, Date.now() - t0);
      warmed(() => loading.ready());
    });
  };

  // levels unlocked by playing; with the cheat on, every level is open
  Retro.progress = (id) => store.get("lvl." + id, 1);
  // (the free version, only its first levels)
  Retro.reached = (id) => (Retro.full() ? (Retro.cheat() ? 999 : Retro.progress(id)) : Math.min(Retro.FREE, Retro.progress(id)));
  // the cheat counts only in the full version (the free one has none)
  Retro.cheat = () => Retro.full() && store.get("cheat", false);
  // the power-ups you had when you cleared a level, to start the next one
  // with them when you pick it (the games where they add up from level to level)
  Retro.upgrades = {
    get: (id, n) => store.get(`${id}.mejoras.${n}`, null),
    set: (id, n, v) => store.set(`${id}.mejoras.${n}`, v),
  };
  // back to level 1: the levels reached and the power-ups kept are wiped (the
  // record and the hardcore mode stay)
  Retro.resetProgress = (id) => {
    store.set("lvl." + id, 1);
    for (const k of store.keys()) if (k.startsWith(id + ".mejoras.")) store.set(k, null);
  };
  // The daily challenge: each day one game and one level, the same for
  // everyone (it comes from the date, no internet needed), among the levels
  // of the free version so everyone can play it. Clearing it keeps a streak
  // of days in a row. Kept in "daily": { last: the last day it was cleared,
  // streak, best: the longest streak, sday/score: the best points of that day }.
  const DAY = 864e5;
  const dayNum = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  const mix = (n) => {
    let x = Math.imul(n ^ 0x9e3779b9, 2654435761) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 2246822519) >>> 0;
    x ^= x >>> 13;
    return x >>> 0;
  };
  // the games, shuffled anew every n days (the first of a round is never
  // the last of the one before: never the same game two days running)
  const dailyPick = (day) => {
    const gs = Retro.games.filter((d) => d.levels), n = gs.length;
    const order = (b) => {
      const a = gs.map((_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = mix(b * 97 + i) % (i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const b = Math.floor(day / n), a = order(b);
    if (n > 1 && a[0] === order(b - 1)[n - 1]) [a[0], a[1]] = [a[1], a[0]];
    // levels 2 to 5 (the first one is the game's tutorial)
    return { day, def: gs[a[day % n]], level: 2 + (mix(day * 31 + 7) % (Retro.FREE - 1)) };
  };
  Retro.daily = {
    today: () => dailyPick(dayNum(new Date())),
    pick: dailyPick,
    dayNum,
    // done: cleared today; streak: days in a row up to today or yesterday
    state() {
      const s = store.get("daily", null) || {}, day = dayNum(new Date());
      return { done: s.last === day, streak: s.last >= day - 1 ? s.streak || 0 : 0, best: s.best || 0, score: s.sday === day ? s.score || 0 : 0, last: s.last || 0 };
    },
    play() {
      const d = Retro.daily.today();
      if (window.retroLog) retroLog(`desafío diario: ${d.def.id} nivel ${d.level}`);
      Retro.play(d.def, d.level, { daily: d.day, level: d.level });
    },
    // the challenge of that day cleared with these points: the streak goes on
    // (once a day), the best points of the day are kept. What's new, back.
    cleared(day, score) {
      const s = store.get("daily", null) || {};
      const first = s.last !== day;
      if (first) {
        s.streak = s.last === day - 1 ? (s.streak || 0) + 1 : 1;
        s.last = day;
        s.best = Math.max(s.best || 0, s.streak);
      }
      const better = s.sday !== day || score > (s.score || 0);
      const prev = s.sday === day ? s.score || 0 : 0;
      if (better) (s.sday = day), (s.score = score);
      store.set("daily", s);
      Retro.daily.sync();
      if (Retro.daily.changed) Retro.daily.changed();
      return { first, streak: s.streak, better: better && !first, prev };
    },
    // the Android app's daily notice (DailyReminder.java): the texts of the
    // next two weeks, in the player's language, and the day last cleared
    sync() {
      if (!window.AndroidDaily) return;
      try {
        const day = dayNum(new Date()), days = {};
        for (let i = 0; i < 14; i++) {
          const d = dailyPick(day + i);
          days[day + i] = T("Hoy el desafío es en {game}, nivel {n}", { game: d.def.title, n: d.level });
        }
        AndroidDaily.plan(JSON.stringify({ title: T("Desafío diario"), channel: T("Desafío diario"), generic: T("Ya está el desafío de hoy"), days, done: Retro.daily.state().last }));
      } catch (e) {}
    },
  };

  // ---------------------------------------------------------------- Play Games
  // The Android app with Google Play Games (Games.java): the achievements,
  // from what the store already says (levels 5, 10 and 15 passed, the game
  // won, a whole hardcore lap), and the progress kept in the player's account.
  // Without Play Games (or on the web) they are only kept on the phone, for
  // the trophy room (web/menu.js); with the cheat on, nothing.
  // Play Games shows each one as a banner at the top of the screen: so it
  // never covers a level being played, they wait while one is (and go out
  // when the level is won, or on the pause, the game over or the menu).
  // hint: what the level just won is about to give (the next level, the
  // game won, a hardcore lap), before the game gets there.
  const playGames = () => window.AndroidGames && AndroidGames.signedIn();
  const sent = {};
  let held = false;
  // the achievements still to be celebrated, and from which frame on
  const cheers = [];
  let cheersAt = 0;
  const playing = () => !!(scene && scene.isGame && scene.mode === "play" && !scene.won && !scene.inIntro());
  // The achievements: n5, n10, n15 (those levels passed), win (the game
  // won), hc (a whole hardcore lap). The ones earned are kept in "logros"
  // ({ "supernova_n5": 1, … }), also on the web, and stay when the progress
  // is reset (Play Games keeps them too: they can't be taken back).
  // the medals waiting to be shown, right now; then "after" (false when
  // there were none)
  Retro.cheerFirst = (after) => {
    if (!cheers.length || Retro.overlay || !Retro.openTrophies) return false;
    Retro.openTrophies({ cheer: cheers.splice(0), after });
    return true;
  };
  Retro.ACHIEVEMENTS = ["n5", "n10", "n15", "win", "hc"];
  Retro.achieved = () => store.get("logros", null) || {};
  Retro.achievements = (hint) => {
    if (Retro.cheat()) return;
    const have = { ...Retro.achieved() }, news = [];
    let fresh = false;
    for (const d of Retro.games) {
      if (!d.levels) continue;
      const h = hint && hint.id === d.id ? hint : {};
      const lvl = Math.max(Retro.progress(d.id), h.lvl || 0), got = [];
      for (const n of [5, 10, 15]) if (lvl > n) got.push("n" + n);
      if (h.win || store.get(d.id + ".hardcore", false)) got.push("win");
      if (h.hc || store.get(d.id + ".hclap", false)) got.push("hc");
      for (const k of got) if (!have[d.id + "_" + k]) (have[d.id + "_" + k] = 1), (fresh = true), news.push(d.id + "_" + k);
    }
    if (fresh) store.set("logros", have);
    // earned while playing: the trophy room opens with them (the game waits
    // under it), once the level's fanfare is over (the ending's, a won game)
    if (news.length && scene && scene.isGame && Retro.openTrophies) {
      cheers.push(...news);
      // its medals and the case's velvet, ready by then
      if (Retro.trophyPrep) Retro.trophyPrep();
      cheersAt = Retro.frame + (hint && (hint.win || hint.hc) ? 300 : 110);
    }
    if (!playGames()) return;
    if (!hint && playing()) return void (held = true);
    held = false;
    for (const key in have) {
      if (sent[key]) continue;
      sent[key] = true;
      try {
        AndroidGames.unlock(key);
      } catch (e) {}
    }
  };
  // the progress in the cloud and the one on the phone: the best of each
  // key (the highest level and record, the game won, the longest streak);
  // what the phone doesn't have, from the cloud; the rest, as on the phone
  const better = (k, mine, theirs) => {
    if (mine === undefined) return theirs;
    let a, b;
    try {
      a = JSON.parse(mine);
      b = JSON.parse(theirs);
    } catch (e) {
      return mine;
    }
    if (/^(lvl|hi)\./.test(k)) return typeof a === "number" && typeof b === "number" && b > a ? theirs : mine;
    if (/\.(hardcore|hclap)$/.test(k)) return b === true && a !== true ? theirs : mine;
    if (k === "logros" && b && typeof b === "object") return JSON.stringify({ ...b, ...(a && typeof a === "object" ? a : {}) });
    if (k === "daily" && b && typeof b === "object") {
      const o = !a || typeof a !== "object" || (b.last || 0) > (a.last || 0) ? { ...b } : { ...a };
      o.best = Math.max((a && a.best) || 0, b.best || 0);
      return JSON.stringify(o);
    }
    return mine;
  };
  window.onPlayGamesLoad = () => {
    if (!playGames()) return;
    try {
      const j = AndroidGames.take();
      if (j) {
        const cloud = JSON.parse(j);
        let n = 0;
        for (const k in cloud) {
          if (typeof cloud[k] !== "string") continue;
          const v = better(k, mem[k], cloud[k]);
          if (v !== mem[k]) {
            store.set(k, JSON.parse(v));
            n++;
          }
        }
        if (window.retroLog) retroLog(`play games: progreso de la nube, ${n} datos tomados`);
        AndroidGames.merged();
      }
    } catch (e) {
      console.error(e);
    }
    Retro.achievements();
  };
  // (when Play Games answered before the page was ready)
  window.addEventListener("load", () => window.onPlayGamesLoad());

  // Cheat (typed on the pause screen, full version only): up down up down up left right.
  // Off -> on unlocks every level of every game; on -> off locks them again.
  const CHEAT = ["up", "down", "up", "down", "up", "left", "right"];
  Retro.toggleCheat = () => {
    const on = !store.get("cheat", false);
    store.set("cheat", on);
    if (!on) for (const k of store.keys()) if (k.startsWith("lvl.")) store.set(k, 1);
    return on;
  };
  Retro.toMenu = () => {
    if (scene && scene.isGame) scene.saveSnap();
    Sound.stopMusic();
    Retro.setScene(Retro.menu);
  };

  // ---------------------------------------------------------------- loop
  const STEP = 1000 / 60;
  let acc = 0, last = 0;
  // whether a game's how-to-play screen is up (body.in-intro hides the controls)
  // the how-to-play screen hides all the touch controls, the ending only the
  // game's ones (☰ stays, to go to the menu); a tap anywhere goes on
  let inIntro = false, inOver = false;
  function tick() {
    pollInput();
    // any key while a banner is up (the level's number and name...) takes it
    // off: it mustn't hide the game once you're playing
    if (bannerAt >= Retro.frame - 6 && scene && scene.isGame && !scene.inIntro() && BUTTONS.some((k) => input.pressed[k])) bannerOff = true;
    Retro.frame++;
    if (Retro.optionsOpen() || Retro.dndOpen()) {}
    else if (Retro.overlay) Retro.overlay.update(input);
    else if (scene) scene.update(input);
    if (held && !playing()) Retro.achievements();
    if (cheers.length && Retro.frame >= cheersAt && !Retro.overlay && !Retro.optionsOpen() && !Retro.dndOpen() && !inIntro) Retro.openTrophies({ cheer: cheers.splice(0) });
    const iv = !!(scene && scene.isGame && scene.inIntro()), ov = !!(scene && scene.isGame && scene.mode === "over");
    if (iv !== inIntro) {
      document.body.classList.toggle("in-intro", (inIntro = iv));
      if (window.retroLog) retroLog.intro(iv);
    }
    if (ov !== inOver) document.body.classList.toggle("in-over", (inOver = ov));
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0d1a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(Retro.scale, 0, 0, Retro.scale, 0, offsetY);
    g.textMax = undefined;
    if (scene) scene.draw(g);
    if (Retro.overlay) Retro.overlay.draw(g);
  }
  function loop(t) {
    requestAnimationFrame(loop);
    if (!last) last = t;
    let dt = t - last;
    last = t;
    // the sprites the frame just gone made (its time is this dt)
    const madeThen = made.splice(0);
    if (window.retroLog) retroLog.frame(dt, madeThen);
    if (dt > 100) dt = STEP;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 4) {
      tick();
      acc -= STEP;
      n++;
    }
    if (acc > STEP) acc = 0;
    // sprites made ahead: in a hurry while a level waits for them, a little
    // per frame during play (before the frame, which paints over them)
    if (warm.queue.length || warm.then) warmSome(warm.then ? 12 : 2);
    if (n) draw();
  }

  // Pause music / auto-pause games when the app goes to the background
  document.addEventListener("visibilitychange", () => {
    last = 0;
    if (document.hidden) {
      // the app may be closed while in the background: a hardcore run is saved
      if (scene && scene.isGame) scene.saveSnap();
      if (scene && scene.isGame && (scene.mode === "play" || scene.mode === "count")) {
        scene.mode = "pause";
        scene.setPaused(true);
      }
      Sound.stopMusic();
      if (Sound.ac) Sound.ac.suspend();
    } else if (Sound.ac) {
      Sound.ac.resume();
      if (scene && !scene.isGame && scene.music) Sound.music(scene.music);
    }
  });

  // Test hooks (used by automated tests, harmless otherwise)
  const testHeld = {};
  Retro._test = {
    held: testHeld,
    step(n) {
      for (let i = 0; i < n; i++) tick();
      draw();
    },
    scene: () => scene,
    // the sprites still to be made ahead
    warming: () => warm.queue,
  };

  Retro.boot = () => {
    resize();
    const go = () => {
      // the music starts right away: the Android app lets audio play without
      // a touch first (a browser keeps it waiting for one)
      Sound.init();
      // the dictionaries load after this file: the HTML's texts again, now with them
      translateDom();
      if (window.retroLog) retroLog.start();
      // the start-up screen, then the menu (unless something else, a test,
      // took the screen meanwhile)
      const boot = bootScene(() => {
        if (scene !== boot) return;
        Retro.toMenu();
        // the phone's language isn't one of ours (or can't be read): ask, once
        if (!lang) openLangs(true);
        else offerDnd();
      });
      Retro.setScene(boot);
      requestAnimationFrame(loop);
    };
    if (document.fonts && document.fonts.load) {
      Promise.race([document.fonts.load(`700 20px ${font}`, "ąşțĂaA"), new Promise((r) => setTimeout(r, 1500))]).then(go, go);
    } else go();
  };
})();
