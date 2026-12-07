// Diary for the Android app (see CrashLog.java), kept across sessions in
// Download/RetroPack/retropack-log.txt. It notes as much as is useful to find
// bugs and things to improve: the phone and the screen, JavaScript errors and
// warnings (with the game, level and screen they happened on), every game and
// level played with how long it took, deaths, wins, quits, the how-to-play
// screens, slow frames, failed downloads of art, settings changed and memory.
// Outside the app (browser, tests) it does nothing.
(function () {
  "use strict";
  const native = window.AndroidLog;
  let left = 200; // errors logged per session at most, in case one repeats every frame
  let lines = 6000; // lines per session at most
  const seen = {};
  const log = (window.retroLog = (msg) => {
    if (!native || lines <= 0) return;
    if (--lines === 0) msg = "(demasiadas líneas en esta sesión: no se anota más)";
    try {
      native.log(String(msg));
    } catch (e) {}
  });
  const secs = (ms) => (ms / 1000).toFixed(1) + " s";
  const now = () => performance.now();

  // ------------------------------------------------------------ what's going on
  // the game being played: id, level, when it started, deaths in this level...
  let run = null;
  const where = () => (run ? `${run.id} nivel ${run.level}` : "menú");
  // score and lives the game shows (most games keep them in st)
  const state = () => {
    try {
      const s = window.Retro && Retro._test.scene();
      const k = s && s.game && s.game._peek && s.game._peek();
      const st = k && k.st;
      if (!st) return "";
      const out = [];
      if (st.score != null) out.push("puntos " + Math.floor(st.score));
      if (st.lives != null) out.push("vidas " + st.lives);
      return out.length ? " · " + out.join(" · ") : "";
    } catch (e) {
      return "";
    }
  };

  log.start = () => {
    const s = window.screen || {};
    const n = navigator;
    log(
      `página lista · idioma ${window.Retro && Retro.lang ? Retro.lang() : "?"} · pantalla ${innerWidth}×${innerHeight} (×${devicePixelRatio}) · ` +
        `celular ${s.width}×${s.height} · núcleos ${n.hardwareConcurrency || "?"} · RAM ${n.deviceMemory || "?"} GB · ` +
        `${n.userAgent}`
    );
  };
  log.menu = () => log("menú");
  log.loading = (id) => log(`cargando el arte de ${id}`);
  log.loaded = (id, ms) => log(`arte de ${id} cargado en ${secs(ms)}${ms > 4000 ? " (LENTO)" : ""}`);
  log.game = (id, level, hardcore) => {
    run = { id, level, hardcore, t0: now(), lt0: now(), deaths: 0, total: 0, sfx: {} };
    log(`juega ${id} nivel ${level}${hardcore ? " (hardcore)" : ""}`);
  };
  // a level starts (the first one, or the next after winning one)
  log.level = (n) => {
    // the same level again (a game that rebuilds it after each death) isn't a new one
    if (!run || (n === run.level && run.started)) return;
    run.started = true;
    if (n !== run.level) log(`${run.id}: pasa al nivel ${n} (el ${run.level} le llevó ${secs(now() - run.lt0)}, ${run.deaths} muertes)`);
    run.level = n;
    run.lt0 = now();
    run.deaths = 0;
  };
  // a life lost (every game keeps its lives in st.lives): checked a few times a second
  const lives = () => {
    try {
      const k = Retro._test.scene().game._peek();
      return k && k.st && typeof k.st.lives === "number" ? k.st.lives : null;
    } catch (e) {
      return null;
    }
  };
  let tickN = 0;
  const watch = () => {
    if (!run || run.over || ++tickN % 20) return;
    const n = lives();
    if (n != null && run.lives != null && n < run.lives) {
      run.deaths++;
      run.total++;
      log(`${where()}: MUERE a los ${secs(now() - run.lt0)} del nivel${run.cause ? " (" + run.cause + ")" : ""}${state()}`);
    }
    if (n != null && run.lives != null && n !== run.lives) run.cause = null;
    run.lives = n;
  };
  // what killed you, for games that say it (noted with the next death)
  log.cause = (what) => run && (run.cause = what);
  // the sounds tell what happens in any game
  const EVENTS = { hurt: "recibe un golpe", life: "vida extra", clear: "nivel superado" };
  log.sfx = (name) => {
    if (!run || typeof name !== "string") return;
    run.sfx[name] = (run.sfx[name] || 0) + 1;
    if (!EVENTS[name]) return;
    log(`${where()}: ${EVENTS[name]} a los ${secs(now() - run.lt0)} del nivel${state()}`);
  };
  log.options = () => log(`${where()}: abre las opciones`);
  log.askLeave = () => log(`${where()}: pide salir al menú`);
  // how long the how-to-play screen was up
  let introT = 0;
  log.intro = (on) => {
    if (on) introT = now();
    else if (introT) log(`${where()}: cerró la ayuda después de ${secs(now() - introT)}`), (introT = 0);
  };
  log.end = (kind, score, record) => {
    if (!run) return;
    const what = { win: "GANÓ EL JUEGO", record: "fin de la partida, RÉCORD", sad: "fin de la partida" }[kind] || kind;
    log(`${where()}: ${what} · ${score} puntos · ${secs(now() - run.t0)} de partida · ${run.total} muertes`);
    run.over = true;
  };
  // back to the menu: if the game wasn't over, it was abandoned
  log.leave = () => {
    if (!run) return;
    if (!run.over) log(`${where()}: ABANDONA la partida a los ${secs(now() - run.lt0)} del nivel${state()}`);
    const top = Object.entries(run.sfx).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(", ");
    if (top) log(`${run.id}: sonidos de la partida (lo que más pasó): ${top}`);
    run = null;
  };
  log.asset = (what) => log(`NO CARGÓ ${what} (${where()})`);
  // settings and progress saved, once the value settles (a volume slider
  // saves on every step)
  const saving = {};
  log.store = (k, s) => {
    clearTimeout(saving[k]);
    saving[k] = setTimeout(() => log(`guarda ${k} = ${s && s.length > 120 ? s.slice(0, 120) + "…" : s}`), 1000);
  };

  // ------------------------------------------------------------ speed
  // frames per second in 10-second windows; only the slow ones are noted, and
  // a summary when the level or the game ends
  let fr = 0, frT = 0, worst = 0, slow = 0, lastSlow = 0;
  let stalls = 30; // slow frames explained per session at most
  // The app going to the background or coming back (and the screen turning
  // to portrait and back with it) makes the WebView redo the whole page: a
  // frame or a freeze of half a second that isn't the game's. Those moments
  // are left out of the speed notes.
  const blips = [];
  let calmUntil = 0;
  const blip = () => {
    const t = now();
    blips.push(t);
    if (blips.length > 8) blips.shift();
    calmUntil = Math.max(calmUntil, t + 2500);
    fr = frT = worst = slow = 0;
  };
  // a freeze that started from 1.5 s before one of those moments to 2.5 s after it
  const nearBlip = (t) => blips.some((b) => t > b - 1500 && t < b + 2500);
  log.frame = (dt, made) => {
    if (!native) return;
    watch();
    // a frame that took long while sprites were being made: which ones, to
    // know what to make ahead (see "warm-up" in engine.js)
    const ms = made && made.length ? made.reduce((a, m) => a + m[1], 0) : 0;
    if (dt > 200 && ms > 50 && !document.hidden && stalls > 0) {
      stalls--;
      const top = made.slice().sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)} ms`).join(", ");
      log(`cuadro de ${dt.toFixed(0)} ms en ${where()}: armó ${made.length} sprites en ${ms.toFixed(0)} ms (${top})`);
    }
    const t = now();
    if (t < calmUntil || document.hidden) return;
    if (!frT) frT = t;
    fr++;
    if (dt > worst) worst = dt;
    if (dt > 100) slow++;
    if (t - frT < 10000) return;
    const fps = (fr * 1000) / (t - frT);
    if ((fps < 50 || worst > 250) && !document.hidden && t - lastSlow > 30000) {
      lastSlow = t;
      log(`LENTO en ${where()}: ${fps.toFixed(0)} fps, peor cuadro ${worst.toFixed(0)} ms, ${slow} cuadros de más de 100 ms`);
    }
    fr = 0;
    frT = t;
    worst = 0;
    slow = 0;
  };
  // the browser's own "long task" reports (the page froze for a moment)
  try {
    let longs = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (e.duration > 300 && !document.hidden && !nearBlip(e.startTime) && longs++ < 50) log(`la página se trabó ${e.duration.toFixed(0)} ms en ${where()}`);
    }).observe({ entryTypes: ["longtask"] });
  } catch (e) {}

  // ------------------------------------------------------------ errors
  const error = (msg) => {
    if (seen[msg]) return void seen[msg]++;
    seen[msg] = 1;
    if (left-- > 0) log(`ERROR JS en ${where()}${state()}: ${msg}`);
  };
  window.addEventListener("error", (e) => {
    // an image, sound or script that didn't load
    if (e.target && e.target !== window && (e.target.src || e.target.href)) return log.asset(e.target.src || e.target.href);
    const at = e.filename ? ` (${String(e.filename).split("/").pop()}:${e.lineno}:${e.colno})` : "";
    error((e.message || "error") + at + (e.error && e.error.stack ? "\n" + e.error.stack : ""));
  }, true);
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    error("promesa rechazada: " + (r && (r.stack || r.message) ? r.stack || r.message : String(r)));
  });
  // console.error and console.warn too (the games and the engine use them)
  for (const k of ["error", "warn"]) {
    const orig = console[k];
    console[k] = function () {
      try {
        const msg = [].map.call(arguments, (a) => (a && a.stack ? a.stack : typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ");
        if (k === "error") error("console.error: " + msg);
        else if (!seen["w" + msg] && left-- > 0) (seen["w" + msg] = 1), log(`aviso en ${where()}: ${msg}`);
      } catch (e) {}
      return orig.apply(console, arguments);
    };
  }
  if (!native) return;

  // ------------------------------------------------------------ the phone
  document.addEventListener("visibilitychange", () => {
    log(document.hidden ? `se oculta la página (${where()})` : "la página vuelve a verse");
    // the time spent hidden isn't slowness: the speed window starts over
    blip();
  });
  let rz = 0;
  window.addEventListener("resize", () => {
    blip();
    clearTimeout(rz);
    rz = setTimeout(() => log(`cambia el tamaño de la pantalla: ${innerWidth}×${innerHeight}`), 500);
  });
  window.addEventListener("gamepadconnected", (e) => log("se conectó un control: " + e.gamepad.id));
  window.addEventListener("gamepaddisconnected", () => log("se desconectó el control"));
  // memory of the page, once a minute (Chrome's WebView has performance.memory),
  // only when it changed: the WebView rounds it, and it was the same line
  // every minute
  let memWas = "";
  setInterval(() => {
    const m = performance.memory;
    const mb = m && (m.usedJSHeapSize / 1048576).toFixed(0);
    if (!m || mb === memWas) return;
    memWas = mb;
    log(`memoria JS ${(m.usedJSHeapSize / 1048576).toFixed(0)} MB de ${(m.jsHeapSizeLimit / 1048576).toFixed(0)} MB (${where()})`);
  }, 60000);
})();
