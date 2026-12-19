// Video 2 timeline (voice assistant). Times and audio envelopes come from content.js (window.V),
// which build_v2.py writes together with the matching soundtrack, so picture and sound line up.
(function () {
  const { clamp, lerp, E, prog, $, $$, css, splitWords } = K;
  const V = window.V;
  window.DURATION = V.duration;
  const S = V.scenes;

  // ---------- waveform ----------
  const N = 56, BW = 12, GAPW = 10, X0 = (1920 - (N * BW + (N - 1) * GAPW)) / 2;
  const bars = Array.from({ length: N }, (_, i) => {
    const d = document.createElement("div"); d.className = "bar"; d.style.left = X0 + i * (BW + GAPW) + "px";
    $("#wave").appendChild(d); return d;
  });
  const envAt = (env, x) => { // x in seconds from the start of the clip, 30 values per second
    const f = x * 30, i = Math.floor(f);
    if (i < 0 || i >= env.length) return 0;
    const a = env[i], b = env[Math.min(env.length - 1, i + 1)];
    const p = lerp(a, b, f - i), q = Math.max(env[Math.max(0, i - 1)], a, b);
    return Math.sqrt(0.6 * p + 0.4 * q);
  };
  const drawWave = (amp, t, color, idle) => {
    bars.forEach((d, i) => {
      const c = (i - (N - 1) / 2) / (N * 0.3);
      const shape = 0.3 + 0.7 * Math.exp(-c * c);
      const jit = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + t * 8.5 + Math.sin(i * 0.37 + t * 1.3) * 3));
      const h = 14 + Math.min(1, amp * 1.35) * 240 * shape * jit;
      css(d, { height: h + "px", marginTop: -h / 2 + "px", background: color, opacity: idle ? 0.35 + 0.25 * Math.sin(t * 2.4 + i * 0.2) : 1 });
    });
  };

  // ---------- captions (pre-built, shown one at a time) ----------
  const cap = $("#cap"), capen = $("#capen");
  const block = (text, mm) => { const d = document.createElement("div"); d.className = mm ? "mm" : ""; d.textContent = text;
    d.style.position = "absolute"; d.style.left = d.style.right = "0"; d.style.visibility = "hidden"; return d; };
  V.ex.forEach(ex => {
    ex._tr = block(ex.transcript, true); cap.appendChild(ex._tr);
    ex._trw = splitWords(ex._tr);
    ex._s = ex.sentences.map(s => { const d = block(s, true); cap.appendChild(d); const w = splitWords(d);
      let acc = 0; const tot = w.reduce((a, x) => a + x.textContent.length, 0);
      w.forEach(x => { x._a = acc / tot; acc += x.textContent.length; x._b = acc / tot; }); return { d, w }; });
    ex._tren = block(ex.transcript_en, false); capen.appendChild(ex._tren);
    ex._sen = ex.sentences_en.map(s => { const d = block(s, false); capen.appendChild(d); return d; });
  });
  const hideAll = () => $$("#cap > div, #capen > div").forEach(d => (d.style.visibility = "hidden"));
  const showBlock = (d, op = 1) => css(d, { visibility: op > 0.001 ? "visible" : "hidden", opacity: op });

  // ---------- end mark ----------
  const marks = Array.from({ length: 5 }, () => { const i = document.createElement("i"); $("#endmark").appendChild(i); return i; });
  $("#fine").textContent = V.fine;

  const inR = (r, t) => t >= r[0] && t < r[1];
  const amber = "#F0B44C", white = "#F4F1EA";

  window.renderAt = function (t) {
    const talking = V.ex.find(ex => t >= ex.start && t < ex.end);
    hideAll(); // caption blocks carry their own visibility, so clear them on every frame
    css($("#talk"), { visibility: talking ? "visible" : "hidden" });
    for (const k of ["i1", "pipe", "off", "end"]) css($("#" + k), { visibility: inR(S[k], t) ? "visible" : "hidden" });

    if (talking) {
      const ex = talking;
      const fadeIn = prog(t, ex.start, ex.start + 0.5), fadeOut = 1 - prog(t, ex.end - 0.5, ex.end, E.inOutCubic);
      css($("#talk"), { opacity: Math.min(fadeIn, fadeOut) });
      css($("#tag"), { opacity: 1 });
      let who = "", whoCol = white, amp = 0, col = white, idle = false, dots = 0;
      if (t < ex.qa) { idle = true; }
      else if (t < ex.qb) { who = "You"; amp = envAt(ex.env_q, t - ex.qa); }
      else if (t < ex.th) { who = "You"; idle = true; }
      else if (t < ex.aa) { who = "MeiteiLon"; whoCol = amber; dots = 1; }
      else if (t < ex.ab) { who = "MeiteiLon"; whoCol = amber; col = amber; amp = envAt(ex.env_a, t - ex.aa); }
      else { who = "MeiteiLon"; whoCol = amber; col = amber; idle = true; }
      $("#who").textContent = who; css($("#who"), { color: whoCol, opacity: who ? 1 : 0 });
      css($("#wave"), { opacity: dots ? 0 : 1 });
      drawWave(amp, t, col, idle);
      css($("#dots"), { opacity: dots });
      $$("#dots i").forEach((d, i) => css(d, { transform: `translateY(${-10 * Math.max(0, Math.sin(t * 6 - i * 0.7))}px)`, opacity: 0.45 + 0.55 * Math.max(0, Math.sin(t * 6 - i * 0.7)) }));

      if (t >= ex.qb && t < ex.aa) {
        // transcript appears once the person has finished speaking
        const p = prog(t, ex.qb, ex.qb + 0.7, E.linear);
        showBlock(ex._tr, 1 - 0.5 * prog(t, ex.th, ex.th + 0.4));
        ex._trw.forEach((w, i) => { const q = clamp((p * ex._trw.length - i) / 1.5); css(w, { color: `rgba(244,241,234,${0.12 + 0.88 * q})` }); });
        showBlock(ex._tren, prog(t, ex.qb + 0.5, ex.qb + 1.0) * (1 - 0.5 * prog(t, ex.th, ex.th + 0.4)));
      }
      if (t >= ex.aa) {
        const rel = t - ex.aa;
        let k = ex.timing.findIndex(([a, b], j) => rel < (ex.timing[j + 1] ? ex.timing[j + 1][0] : Infinity));
        if (k < 0) k = ex.timing.length - 1;
        const [a, b] = ex.timing[k], p = clamp((rel - a) / (b - a));
        const s = ex._s[k];
        const swap = k > 0 ? prog(rel, a - 0.12, a + 0.2) : prog(t, ex.aa - 0.1, ex.aa + 0.25);
        showBlock(s.d, swap); css(s.d, { transform: `translateY(${(1 - swap) * 16}px)` });
        s.w.forEach(w => { const q = clamp((p - w._a) / Math.max(0.02, w._b - w._a)); css(w, { color: `rgba(244,241,234,${0.22 + 0.78 * q})` }); });
        showBlock(ex._sen[k], swap);
      }
    }

    // ---- interlude ----
    if (inR(S.i1, t)) {
      const [a, b] = S.i1, out = prog(t, b - 0.45, b, E.inOutCubic);
      css($("#i1a .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.1, a + 0.75, E.outExpo)) * 110 - out * 110}%)` });
      css($("#i1b .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.6, a + 1.25, E.outExpo)) * 110 - out * 110}%)` });
    }

    // ---- pipeline ----
    if (inR(S.pipe, t)) {
      const [a, b] = S.pipe, out = prog(t, b - 0.5, b, E.inOutCubic);
      css($("#pipe"), { opacity: 1 - out });
      css($("#pipeh"), { opacity: prog(t, a, a + 0.6), transform: `translateY(${(1 - prog(t, a, a + 0.6)) * 20}px)` });
      css($("#track"), { opacity: prog(t, a + 0.6, a + 1.0) });
      ["#n0", "#n1", "#n2"].forEach((n, i) => {
        const p = prog(t, a + 0.3 + i * 0.25, a + 1.1 + i * 0.25, E.outExpo);
        css($(n), { opacity: p, transform: `translateY(${(1 - p) * 30}px)` });
      });
      // a pulse runs along the line twice; each node lights as it passes
      const cyc = 2.6, r = t - (a + 1.6), k = Math.floor(r / cyc), u = r - k * cyc;
      const x = r >= 0 && k < 2 ? clamp(u / 2.0) : (r < 0 ? 0 : 1);
      css($("#pulse"), { left: x * 830 - 8 + "px", opacity: r >= 0 && k < 2 && u < 2.2 ? 1 : 0 });
      ["#n0", "#n1", "#n2"].forEach((n, i) => {
        const near = r >= 0 && k < 2 ? Math.max(0, 1 - Math.abs(x - i / 2) * 5) : 0;
        css($(n + " .ring"), { borderColor: near > 0.05 ? `rgba(240,180,76,${0.3 + 0.7 * near})` : "#2A2926",
          boxShadow: near > 0.05 ? `0 0 ${40 * near}px rgba(240,180,76,${0.35 * near})` : "none" });
      });
      css($("#pipel"), { opacity: prog(t, a + 2.4, a + 3.0) });
      css($("#pipel2"), { opacity: prog(t, a + 2.9, a + 3.5) });
    }

    // ---- offline ----
    if (inR(S.off, t)) {
      const [a, b] = S.off, out = prog(t, b - 0.45, b, E.inOutCubic);
      css($("#off"), { opacity: 1 - out });
      css($("#off svg"), { opacity: prog(t, a, a + 0.5), transform: `scale(${0.9 + 0.1 * prog(t, a, a + 0.6, E.outBack)})` });
      css($("#lock"), { opacity: prog(t, a + 0.5, a + 0.9) });
      css($("#offa .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.3, a + 0.95, E.outExpo)) * 110}%)` });
      css($("#offb .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.8, a + 1.45, E.outExpo)) * 110}%)` });
    }

    // ---- end card ----
    if (inR(S.end, t)) {
      const [a] = S.end;
      marks.forEach((m, i) => { const h = 14 + 46 * Math.abs(Math.sin(t * 3 + i * 0.9)) * prog(t, a, a + 0.8); css(m, { height: h + "px", opacity: prog(t, a, a + 0.4) }); });
      css($("#endt"), { opacity: prog(t, a + 0.3, a + 1.0), transform: `translateY(${(1 - prog(t, a + 0.3, a + 1.1, E.outExpo)) * 30}px)` });
      css($("#ends"), { opacity: prog(t, a + 1.0, a + 1.5) });
      css($("#endp"), { opacity: prog(t, a + 1.5, a + 2.0) });
      css($("#endu"), { opacity: prog(t, a + 1.8, a + 2.3) });
      css($("#fine"), { opacity: prog(t, a + 2.3, a + 2.9) });
    }
  };
  renderAt(0);
})();
