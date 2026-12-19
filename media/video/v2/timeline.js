// Video 2 timeline (voice assistant). Times and audio envelopes come from content.js (window.V),
// which build_v2.py writes together with the matching soundtrack, so picture and sound line up.
(function () {
  const { clamp, lerp, E, prog, $, css, splitWords } = K;
  const V = window.V;
  window.DURATION = V.duration;
  const S = V.scenes;
  const amber = "#F0B44C", white = "#F4F1EA";

  // ---------- control-bar waveform ----------
  const N = 44;
  const bars = Array.from({ length: N }, (_, i) => {
    const d = document.createElement("div"); d.className = "wb"; d.style.left = i * 14 + "px";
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
      const c = (i - (N - 1) / 2) / (N * 0.32);
      const shape = 0.35 + 0.65 * Math.exp(-c * c);
      const jit = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + t * 8.5 + Math.sin(i * 0.37 + t * 1.3) * 3));
      const h = idle ? 8 : 8 + Math.min(1, amp * 1.3) * 88 * shape * jit;
      css(d, { height: h + "px", marginTop: -h / 2 + "px", background: color, opacity: idle ? 0.28 : 1 });
    });
  };

  // ---------- the conversation thread ----------
  const el = (tag, cls, html) => { const d = document.createElement(tag); if (cls) d.className = cls; if (html) d.innerHTML = html; return d; };
  const MIC = '<svg width="26" height="26" viewBox="0 0 48 48" fill="none" stroke="#F0B44C" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><rect x="17" y="6" width="14" height="24" rx="7"/><path d="M10 23c0 7.7 6.3 14 14 14s14-6.3 14-14M24 37v6"/></svg>';
  V.ex.forEach(ex => {
    const x = el("div", "xch");
    const ub = el("div", "ub"), bub = el("div", "bub");
    const vn = el("div", "vn", MIC + '<div class="mini"></div><div class="tm"></div>');
    ex._mini = Array.from({ length: 30 }, (_, i) => { const b = el("i"); b.style.left = i * 7.8 + "px"; vn.querySelector(".mini").appendChild(b); return b; });
    ex._tm = vn.querySelector(".tm");
    const ut = el("div", "ut mm"); ut.textContent = ex.transcript;
    bub.append(vn, ut); ub.append(bub);
    const ug = el("div", "ug"); ug.textContent = ex.transcript_en; ub.append(ug);
    const ab = el("div", "ab");
    const ah = el("div", "ah", '<span class="av">ꯃ</span><span>MeiteiLon</span><span class="dots"><i></i><i></i><i></i></span><span class="sped">sped up</span><span class="spk"><i></i><i></i><i></i><i></i></span>');
    const at = el("div", "at mm");
    const ag = el("div", "ag");
    ag.textContent = [...new Set(ex.sentences_en)].join(" ");
    ab.append(ah, at, ag);
    x.append(ub, ab);
    $("#thread").appendChild(x);
    // the reply's words, each with the moment it is spoken (by its share of characters within its line)
    ex._words = [];
    ex.sentences.forEach((line, j) => {
      const span = el("span"); span.textContent = line; at.appendChild(span); at.appendChild(document.createTextNode(" "));
      const ws = splitWords(span); const tot = ws.reduce((a, w) => a + w.textContent.length, 0);
      const [a, b] = ex.timing[j]; let acc = 0;
      ws.forEach(w => { w._t = ex.aa + a + (b - a) * acc / tot; acc += w.textContent.length; w._e = ex.aa + a + (b - a) * acc / tot; ex._words.push(w); });
    });
    Object.assign(ex, { _x: x, _ub: ub, _ut: ut, _utw: splitWords(ut), _ug: ug, _ab: ab, _ah: ah, _at: at, _ag: ag });
  });
  let scrollTo = null, extra = [0, 0];   // measured on first use, once the fonts are in
  const measure = () => {
    V.ex.forEach(x => [x._ut, x._ab, x._at].forEach(d => css(d, { display: "block" })));
    const viewH = $("#view").clientHeight;
    scrollTo = V.ex[1]._x.offsetTop;
    extra = V.ex.map((x, i) => Math.max(0, x._x.offsetTop + x._x.offsetHeight - (i ? scrollTo : 0) - viewH + 70));
  };

  // ---------- end mark ----------
  const marks = Array.from({ length: 5 }, () => { const i = document.createElement("i"); $("#endmark").appendChild(i); return i; });
  $("#fine").textContent = V.fine + " The models are downloaded once; after that it needs no internet.";

  const inR = (r, t) => t >= r[0] && t < r[1];
  const fadeUp = (d, p, dist = 24) => css(d, { opacity: p, transform: `translateY(${(1 - p) * dist}px)` });
  const steps = ["#st0", "#st1", "#st2"].map(s => $(s));
  const setStep = (k, done) => steps.forEach((s, i) => {
    const on = i === k, past = done.includes(i);
    css(s.querySelector(".k"), { color: on ? white : past ? "#8E8A83" : "#4a4844" });
    css(s.querySelector(".d"), { color: on ? "#B9B4AA" : "#4a4844" });
    css(s.querySelector(".num"), { background: on ? amber : "transparent", color: on ? "#141413" : past ? "#8E8A83" : "#5d5a54",
      borderColor: on ? amber : past ? "#5d5a54" : "#3a3833" });
    const chip = s.querySelector(".chip"); if (chip) css(chip, { opacity: on ? 1 : 0 });
  });

  window.renderAt = function (t) {
    const e0 = V.ex[0], e1 = V.ex[V.ex.length - 1];
    const appOn = t >= e0.start && t < e1.end;
    css($("#talk"), { display: appOn ? "block" : "none", visibility: "visible" });
    for (const k of ["i1", "pipe", "off", "end"]) css($("#" + k), { visibility: inR(S[k], t) ? "visible" : "hidden" });

    if (appOn) {
      css($("#talk"), { opacity: Math.min(prog(t, e0.start, e0.start + 0.6), 1 - prog(t, e1.end - 0.6, e1.end, E.inOutCubic)) });
      fadeUp($("#win"), prog(t, e0.start, e0.start + 0.9, E.outExpo), 40);
      css($("#steps"), { opacity: prog(t, 0.3, 1.0) });
      // the thread scrolls up for the second question, behind the interlude
      if (scrollTo === null) measure();
      const pe = x => prog(t, x.aa + 1.2, x.aa + 3.2, E.inOutCubic);
      const y = lerp(extra[0] * pe(e0), scrollTo + extra[1] * pe(e1), prog(t, S.i1[0] + 0.5, S.i1[1] - 0.3, E.inOutCubic));
      css($("#thread"), { transform: `translateY(${-y}px)` });

      const ex = t < V.ex[1].start ? V.ex[0] : V.ex[1];
      let step = -1, done = [], amp = 0, col = white, idle = true, status = "Tap to talk";
      if (t >= ex.qa && t < ex.qb) { step = 0; amp = envAt(ex.env_q, t - ex.qa); idle = false; status = "Listening…"; }
      else if (t >= ex.qb && t < ex.th) { step = 0; status = "Writing it down…"; }
      else if (t >= ex.th && t < ex.aa) { step = 1; done = [0]; status = "Thinking…"; }
      else if (t >= ex.aa && t < ex.ab) { step = 2; done = [0, 1]; amp = envAt(ex.env_a, t - ex.aa); col = amber; idle = false; status = "Speaking…"; }
      else if (t >= ex.ab) { done = [0, 1, 2]; }
      setStep(step, done);
      drawWave(amp, t, col, idle);
      $("#status").textContent = status;
      const listening = step === 0 && t < ex.qb;
      css($("#mic"), { background: listening ? amber : "transparent", borderColor: listening ? amber : "#3a3833" });
      css($("#mic svg"), { stroke: listening ? "#141413" : white });
      ["#rg0", "#rg1"].forEach((r, i) => {
        const ph = (t * 0.9 + i * 0.5) % 1;
        css($(r), { opacity: listening ? (1 - ph) * 0.6 : 0, transform: `scale(${1 + ph * 0.7})` });
      });

      V.ex.forEach(x => {
        // your voice note, then its transcript
        css(x._x, { visibility: t >= x.qa - 0.05 ? "visible" : "hidden" });
        fadeUp(x._ub, prog(t, x.qa - 0.05, x.qa + 0.3, E.outExpo), 20);
        const rec = Math.max(0, Math.min(t, x.qb) - x.qa);
        x._tm.textContent = `0:${String(Math.floor(rec)).padStart(2, "0")}`;
        x._mini.forEach((b, i) => {
          const tt = (i / 30) * (x.qb - x.qa);
          const a = tt <= rec ? envAt(x.env_q, tt) : 0;
          const h = 4 + Math.min(1, a * 1.3) * 30;
          css(b, { height: h + "px", marginTop: -h / 2 + "px", opacity: tt <= rec ? 1 : 0.25 });
        });
        const st = prog(t, x.qb + 0.15, x.qb + 0.6, E.linear);
        css(x._ut, { display: t >= x.qb + 0.1 ? "block" : "none" });
        x._utw.forEach((w, i) => css(w, { opacity: clamp(st * x._utw.length - i + 1) }));
        css(x._ug, { opacity: prog(t, x.qb + 0.7, x.qb + 1.1) });
        // MeiteiLon: thinking, then the answer lights up as it is spoken
        css(x._ab, { display: t >= x.th ? "block" : "none" });
        fadeUp(x._ab, prog(t, x.th, x.th + 0.3), 12);
        const thinking = t >= x.th && t < x.aa;
        css(x._ah.querySelector(".dots"), { display: thinking ? "flex" : "none" });
        css(x._ah.querySelector(".sped"), { display: thinking ? "inline" : "none" });
        x._ah.querySelectorAll(".dots i").forEach((d, i) => css(d, { transform: `translateY(${-7 * Math.max(0, Math.sin(t * 7 - i * 0.8))}px)` }));
        const speaking = t >= x.aa && t < x.ab;
        css(x._ah.querySelector(".spk"), { display: speaking ? "flex" : "none" });
        x._ah.querySelectorAll(".spk i").forEach((d, i) => css(d, { height: 6 + 16 * Math.abs(Math.sin(t * 9 + i * 1.3)) * envAt(x.env_a, t - x.aa) + "px" }));
        css(x._at, { display: t >= x.aa - 0.05 ? "block" : "none", opacity: prog(t, x.aa - 0.05, x.aa + 0.3) });
        x._words.forEach(w => { const q = clamp((t - w._t) / Math.max(0.05, w._e - w._t)); css(w, { color: `rgba(244,241,234,${0.24 + 0.76 * q})` }); });
        css(x._ag, { opacity: prog(t, x.aa + 1.0, x.aa + 1.6) });
      });
    }

    // ---- interlude: the first ----
    if (inR(S.i1, t)) {
      const [a, b] = S.i1, out = prog(t, b - 0.45, b, E.inOutCubic);
      css($("#i1"), { opacity: Math.min(prog(t, a, a + 0.3), 1 - out) });
      css($("#i1a .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.15, a + 0.8, E.outExpo)) * 110}%)` });
      css($("#i1b .mask > span"), { transform: `translateY(${(1 - prog(t, a + 0.5, a + 1.15, E.outExpo)) * 110}%)` });
      css($("#i1c"), { opacity: prog(t, a + 1.2, a + 1.6) });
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
      css($("#pulse"), { [window.VERT ? "top" : "left"]: x * (window.VERT ? 600 : 830) - 8 + "px", opacity: r >= 0 && k < 2 && u < 2.2 ? 1 : 0 });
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
