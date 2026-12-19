// Video 1 timeline. Every frame is a pure function of t; content comes from content.js (window.C).
// Each scene runs on its own clock r = t - start, so scenes can be lengthened independently.
(function () {
  const { clamp, lerp, E, prog, graphemes, $, css, splitWords } = K;
  const C = window.C;
  // The same timeline drives the 1920x1080 film and the 1080x1920 vertical cut; only geometry differs.
  const V = !!window.VERT;
  const G = V
    ? { W: 1080, H: 1920, tl: 60, tt: 170, tmax: 900, per: 9, bx: 100, by: 72, bw: 960, rowTop: i => 500 + i * 165, barMax: 720,
        slabPitch: 28.6, PY: [422, 558, 717, 908, 1074], decTop: 846, decSpan: 120 }
    : { W: 1920, H: 1080, tl: 160, tt: 50, tmax: 1500, per: 19, bx: 84, by: 64, bw: 1600, rowTop: i => 350 + i * 82, barMax: 1000,
        slabPitch: 16.4, PX: [255, 570, 905, 1310, 1680] };

  const LEN = { s1: 16.0, s3: 13.3, s4: 7.8, s5: 7.8, s6: 4.0, s7a: 6.0, s7b: 8.6, s8: 8.8, s9: 9.6, s10: 8.2 };
  const S = {}; let acc = 0;
  for (const k in LEN) { S[k] = [acc, acc + LEN[k]]; acc += LEN[k]; }
  window.DURATION = acc;
  S.s10[1] += 0.01;

  // ---------- helpers ----------
  const txt = (sel, s) => { const el = $(sel); el.textContent = s; return el; };
  const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  // irregular times for n units spread over [a, b]: gaps vary, some units arrive almost together (tokens)
  const schedule = (n, a, b, seed, burst = 0.25, weights = null) => {
    const g = [];
    for (let i = 0; i < n; i++) {
      let d = 0.55 + 0.9 * rnd(seed + i * 1.37);
      if (rnd(seed * 3.1 + i) < burst) d *= 0.15;
      if (weights) d *= weights[i];
      g.push(d);
    }
    const tot = g.reduce((x, y) => x + y, 0); let s = 0;
    return g.map(d => { const tt = a + (b - a) * s / tot; s += d; return tt; });
  };
  // typing: one time per grapheme, a little slower after spaces and punctuation
  const typingTimes = (text, a, b, seed) => {
    const gs = graphemes(text);
    return { gs, times: schedule(gs.length, a, b, seed, 0.12, gs.map((c, i) => (i && /[\s?,.]/.test(gs[i - 1]) ? 1.7 : 1))) };
  };
  const typedAt = (tt, r) => tt.gs.slice(0, tt.times.filter(x => r >= x).length).join("");
  // streaming: word spans appear one by one (no reserved space), with a short fade on the newest word
  const stream = (spans, times, r, cur = null, curUntil = Infinity) => {
    let last = null;
    spans.forEach((s, i) => {
      const on = r >= times[i];
      s.style.display = on ? "inline" : "none";
      s.style.opacity = on ? clamp((r - times[i]) / 0.12) : 0;
      s.style.filter = "none";
      if (on) last = s;
    });
    if (cur) {
      const live = last && r < curUntil;
      cur.style.display = live ? "inline-block" : "none";
      if (live && last.nextSibling !== cur) last.after(cur);
    }
  };
  const fadeUp = (el, p, dist = 28) => css(el, { opacity: p, transform: `translateY(${(1 - p) * dist}px)` });
  const shimmer = (el, r) => css(el, { backgroundPosition: `${200 - ((r * 0.8) % 1) * 200}% 0` });
  const inScene = (k, t) => t >= S[k][0] && t < S[k][1];
  const sceneOut = (k, r, d = 0.5) => {
    const len = S[k][1] - S[k][0], q = prog(r, len - d, len, E.inOutCubic), z = r / len;
    css($("#" + k), { opacity: 1 - q, transform: `translateY(${-q * 24}px) scale(${1 + 0.014 * z})` });
  };
  // section heading: opens large in the centre, then settles top-left
  const topicAt = (k, r) => {
    const el = $(`#${k} .topic`), sub = $(`#${k} .tsub`);
    if (!el._w) { el._w = el.offsetWidth; el._h = el.offsetHeight; }
    const s0 = Math.min(2.0, G.tmax / el._w);
    const inP = prog(r, 0.0, 0.5, E.outExpo), m = prog(r, 0.8, 1.35, E.inOutCubic);
    const sc = lerp(s0, 1, m);
    const x = lerp(G.W / 2 - el._w * s0 / 2 - G.tl, 0, m), y = lerp(G.H / 2 - el._h * s0 / 2 - G.tt, 0, m) + (1 - inP) * 50;
    css(el, { opacity: inP, transform: `translate(${x}px, ${y}px) scale(${sc})` });
    const sp = prog(r, 1.15, 1.6);
    css(sub, { opacity: sp, transform: `translateY(${(1 - sp) * 12}px)` });
  };

  const cues = { keys: [], tick: [], whoosh: [] };

  // ---------- s1: chat ----------
  txt("#q1", C.chat.q); txt("#q1g", C.chat.q_en);
  const a1 = splitWords(txt("#a1", C.chat.a)); txt("#a1g", C.chat.a_en);
  const cur1 = document.createElement("span"); cur1.className = "cur";
  const T1 = { type: [0.9, 4.2], send: 4.45, bubble: 4.62, think: [5.0, 6.7] };
  const typ1 = typingTimes(C.chat.q, T1.type[0], T1.type[1], 11);
  const a1t = schedule(a1.length, 6.75, 6.75 + a1.length / 8.0, 5);
  T1.done = a1t[a1t.length - 1] + 0.15;
  cues.keys.push(...typ1.times.map(x => S.s1[0] + x)); cues.tick.push(S.s1[0] + T1.send);

  // ---------- s3: translation ----------
  const layer = (card, lang, text, mm) => {
    const d = document.createElement("div");
    d.style.position = "absolute"; d.style.inset = "46px 50px";
    d.innerHTML = `<div class="lang">${lang}</div><div class="txt ${mm ? "mm" : "en"}"></div>`;
    d.querySelector(".txt").textContent = text;
    $(card).appendChild(d);
    return d;
  };
  $("#tL").innerHTML = ""; $("#tR").innerHTML = "";
  const LA = layer("#tL", "English", "", false), RA = layer("#tR", "Meitei Mayek", C.mt1.hyp, true);
  const LB = layer("#tL", "Meitei Mayek", C.mt2.src, true), RB = layer("#tR", "English", C.mt2.hyp, false);
  const RAw = splitWords(RA.querySelector(".txt")), RBw = splitWords(RB.querySelector(".txt"));
  const shim = document.createElement("div"); shim.className = "shim";
  shim.innerHTML = `<span class="t">Translating…</span><span class="sped">sped up</span>`; $("#tR").appendChild(shim);
  txt("#s3src", C.mt_source);
  const arrow = $("#tArrow path"); const alen = arrow.getTotalLength();
  css(arrow, { strokeDasharray: alen, strokeDashoffset: alen });
  const typ3 = typingTimes(C.mt1.src, 2.0, 4.6, 23);
  const RAt = schedule(RAw.length, 6.0, 6.0 + RAw.length / 4.5, 7);
  const RBt = schedule(RBw.length, 10.05, 10.05 + RBw.length / 8.0, 9);
  cues.keys.push(...typ3.times.map(x => S.s3[0] + x));

  // ---------- s4: maths ----------
  txt("#mqt", C.math.q); txt("#mqg", C.math.q_en);
  const stepLines = C.math.steps.map(() => { const d = document.createElement("div"); $("#steps").appendChild(d); return d; });
  const stepT = C.math.steps.map((s, i) => {               // characters arrive in small chunks, like tokens
    const a = 3.55 + i * 0.95;
    return schedule(Math.ceil(s.length / 3), a, a + 0.8, 31 + i, 0.2);
  });
  txt("#ansv", C.math.answer); txt("#ansl", "= " + C.math.answer_latin);
  cues.tick.push(S.s4[0] + 5.6);

  // ---------- s5: three answers ----------
  const cardW = C.cards.map((c, i) => {
    const el = $("#c" + i);
    el.querySelector(".tag").textContent = c.tag;
    el.querySelector(".q").textContent = c.q;
    el.querySelector(".a").textContent = c.a;
    el.querySelector(".gloss").textContent = c.a_en;
    const w = splitWords(el.querySelector(".a"));
    const a = 1.95 + i * 0.25;
    return { el, w, t: schedule(w.length, a, a + w.length / 9.0, 41 + i) };
  });
  let cardsEven = false;

  // ---------- s6: offline ----------
  const arcs = ["#wf3", "#wf2", "#wf1", "#wslash"].map(s => { const p = $(s); const L = p.getTotalLength(); css(p, { strokeDasharray: L, strokeDashoffset: L }); p._L = L; return p; });

  // ---------- s7a: a general model ----------
  txt("#bwho", C.base.who); txt("#bnote", C.base.note);
  const bwords = [];
  C.base.text.split(/(Tibetan script)/).forEach(part => {
    if (!part) return;
    const el = document.createElement(part === "Tibetan script" ? "em" : "span");
    el.textContent = part;
    $("#btxt").appendChild(el);
    bwords.push(...splitWords(el));
  });
  const bt = schedule(bwords.length, 2.2, 3.9, 51);
  const chips = C.base.guesses.map(g => { const d = document.createElement("span"); d.className = "chip"; d.textContent = g; $("#guess").appendChild(d); return d; });

  // ---------- s7b: letters ----------
  txt("#sent", C.tok.sentence); txt("#sentg", C.tok.gloss);
  const bytes = C.tok.base.map((h, i) => {
    const d = document.createElement("div"); d.className = "byte"; d.textContent = h;
    const per = G.per, col = i % per, row = Math.floor(i / per);
    const rowCount = Math.min(per, C.tok.base.length - row * per);
    const x0 = (G.bw - (rowCount * G.bx - 8)) / 2;
    d.style.left = x0 + col * G.bx + "px"; d.style.top = row * G.by + "px";
    $("#bytes").appendChild(d); return d;
  });
  const toks = C.tok.ours.map(s => { const d = document.createElement("div"); d.className = "tok mm"; d.textContent = s.trim(); $("#toks").appendChild(d); return d; });
  cues.tick.push(S.s7b[0] + 1.2 + 4.1);

  // ---------- s8: results ----------
  const maxV = Math.max(...C.results.rows.map(r => r.v));
  const rows = C.results.rows.map((r, i) => {
    const d = document.createElement("div"); d.className = "row" + (r.ours ? " ours" : "");
    d.style.top = G.rowTop(i) + "px";
    d.innerHTML = `<div class="nm"></div><div class="barw"><div class="bar"></div><div class="val"></div></div>`;
    d.querySelector(".nm").textContent = r.name;
    $("#rows").appendChild(d); d._r = r; return d;
  });
  $("#topicline").innerHTML = C.results.topic;
  txt("#s8note", C.results.note);

  // ---------- s9: architecture ----------
  const matRows = Array.from({ length: 9 }, (_, i) => { const d = document.createElement("i"); if (i >= 6) d.className = "new"; $("#mat").appendChild(d); return d; });
  const slabs = Array.from({ length: 24 }, (_, i) => {
    const d = document.createElement("div"); d.className = "slab" + (i % 4 === 3 ? " att" : "");
    d.style.left = 4 + i * G.slabPitch + "px"; $("#slabs").appendChild(d); return d;
  });
  const nodes = ["#nIn", "#nTok", "#nEmb", "#nDec", "#nOut"].map(s => $(s));
  const arrs = ["#r0", "#r1", "#r2", "#r3"].map(s => $(s));
  const pills = ["#p0", "#p1", "#p2"].map(s => $(s));
  const PX = V ? G.PY : G.PX;       // the travelling token passes through the node centres

  // ---------- s10 ----------
  txt("#fine", C.fine);

  for (const k of ["s3", "s4", "s5", "s7a", "s7b", "s8", "s9", "s10"]) cues.whoosh.push(S[k][0]);
  cues.sections = [[0, S.s6[0], "demo"], [S.s6[0], S.s7b[0], "quiet"], [S.s7b[0], S.s10[0], "lift"], [S.s10[0], acc, "end"]];
  cues.duration = acc;
  window.CUES = cues;

  window.renderAt = function (t) {
    for (const k in S) css($("#" + k), { visibility: inScene(k, t) ? "visible" : "hidden" });

    // ---- s1: chat ----
    if (inScene("s1", t)) {
      const r = t - S.s1[0], len = LEN.s1;
      const p = prog(r, 0, 0.8, E.outExpo), q = prog(r, len - 0.6, len, E.inOutCubic);
      css($("#chat"), { opacity: p * (1 - q), transform: `translateY(${(1 - p) * 40 - q * 40}px) scale(${0.97 + 0.03 * p})` });
      fadeUp($("#s1 .topic"), prog(r, 0.1, 0.6) * (1 - q), 16);
      css($("#s1 .tsub"), { opacity: prog(r, 0.35, 0.9) * (1 - q) });
      // the question is typed into the box
      const sent = r >= T1.bubble;
      const shown = sent ? "" : typedAt(typ1, r);
      $("#intext").textContent = shown;
      css($("#ph"), { opacity: shown ? 0 : 1 });
      const blink = r < T1.type[0] || r > T1.type[1] + 0.05 ? (Math.floor(r * 2.2) % 2 === 0 ? 1 : 0) : 1;
      css($("#icaret"), { opacity: r < T1.send && r > 0.6 ? blink : 0 });
      // Enter: the key cap shows, the send button dips
      const press = Math.max(0, 1 - Math.abs(r - T1.send) / 0.12);
      css($("#send"), { transform: `scale(${1 - 0.14 * press})`, background: shown ? "#141414" : "#D9D3C7" });
      const ek = prog(r, T1.send - 0.35, T1.send - 0.15) * (1 - prog(r, T1.send + 0.35, T1.send + 0.6));
      css($("#enter"), { opacity: ek, transform: `translateY(${(1 - ek) * 10 + press * 3}px)` });
      // the message moves into the thread, then MeiteiLon thinks and answers
      fadeUp($("#q1wrap"), prog(r, T1.bubble, T1.bubble + 0.4, E.outExpo), 60);
      css($("#q1g"), { opacity: prog(r, T1.bubble + 0.4, T1.bubble + 0.8) });
      fadeUp($("#a1wrap"), prog(r, T1.think[0], T1.think[0] + 0.35), 14);
      const th = r >= T1.think[0] && r < T1.think[1];
      css($("#thinking"), { display: th ? "inline" : "none" }); shimmer($("#thinking"), r);
      css($("#sped"), { display: th ? "inline" : "none", opacity: prog(r, T1.think[0] + 0.2, T1.think[0] + 0.5) });
      stream(a1, a1t, r, cur1, T1.done + 0.25);
      fadeUp($("#a1g"), prog(r, T1.done + 0.3, T1.done + 0.8), 10);
    }

    // ---- s3: translation ----
    if (inScene("s3", t)) {
      const r = t - S.s3[0];
      sceneOut("s3", r); topicAt("s3", r);
      [$("#tL"), $("#tR"), $("#tArrow")].forEach((c, i) => fadeUp(c, prog(r, 1.25 + i * 0.1, 1.95 + i * 0.1, E.outExpo), 40));
      const swap = prog(r, 8.3, 8.75, E.inOutCubic);
      LA.querySelector(".txt").textContent = typedAt(typ3, r);
      css(LA, { opacity: 1 - swap }); css(RA, { opacity: 1 - swap });
      css(LB, { opacity: swap }); css(RB, { opacity: swap });
      const ad = r < 8.5 ? prog(r, 4.75, 5.15, E.inOutCubic) : prog(r, 8.9, 9.3, E.inOutCubic);
      css(arrow, { strokeDashoffset: alen * (1 - ad) });
      const sh = (r >= 5.15 && r < 6.0) || (r >= 9.3 && r < 10.05);
      css(shim, { opacity: sh ? 1 : 0 }); shimmer(shim.querySelector(".t"), r);
      stream(RAw, RAt, r); stream(RBw, RBt, r);
      css($("#s3src"), { opacity: prog(r, 2.0, 2.5) });
    }

    // ---- s4: maths ----
    if (inScene("s4", t)) {
      const r = t - S.s4[0];
      sceneOut("s4", r); topicAt("s4", r);
      fadeUp($("#mq"), prog(r, 1.25, 1.95, E.outExpo), 40);
      css($("#mqg"), { opacity: prog(r, 1.9, 2.3) });
      css($("#think"), { opacity: prog(r, 2.1, 2.4) });
      css($("#mthink"), { opacity: r >= 2.3 && r < 3.5 ? 1 : 0 }); shimmer($("#mthink .t"), r);
      stepLines.forEach((d, i) => {
        const n = stepT[i].filter(x => r >= x).length;
        d.textContent = C.math.steps[i].slice(0, Math.min(C.math.steps[i].length, n * 3)) || "\u00a0";
        d.style.opacity = n ? 1 : 0;
      });
      const pop = prog(r, 5.6, 6.2, E.outBack);
      css($("#ans"), { opacity: prog(r, 5.6, 5.8) });
      css($("#ans .box"), { transform: `scale(${0.85 + 0.15 * pop})` });
      fadeUp($("#ans .ok"), prog(r, 6.05, 6.5), 10);
    }

    // ---- s5: three answers ----
    if (inScene("s5", t)) {
      const r = t - S.s5[0];
      sceneOut("s5", r); topicAt("s5", r);
      if (!cardsEven) { // the tallest card, with all of its words laid out, sets the height
        cardW.forEach(c => c.w.forEach(w => (w.style.display = "inline")));
        const H = Math.max(...cardW.map(c => c.el.offsetHeight));
        cardW.forEach(c => (c.el.style.height = H + "px")); cardsEven = true;
      }
      cardW.forEach((c, i) => {
        fadeUp(c.el, prog(r, 1.25 + i * 0.25, 2.0 + i * 0.25, E.outExpo), 50);
        stream(c.w, c.t, r);
        const done = c.t[c.t.length - 1];
        css(c.el.querySelector(".gloss"), { opacity: prog(r, done + 0.2, done + 0.6) });
      });
    }

    // ---- s6: offline ----
    if (inScene("s6", t)) {
      const r = t - S.s6[0];
      sceneOut("s6", r);
      arcs.slice(0, 3).forEach((p, i) => css(p, { strokeDashoffset: p._L * (1 - prog(r, 0.15 + i * 0.15, 0.8 + i * 0.15, E.inOutCubic)) }));
      css($("#s6 svg circle"), { opacity: prog(r, 0.7, 1.0) });
      css(arcs[3], { strokeDashoffset: arcs[3]._L * (1 - prog(r, 1.2, 1.6, E.inOutCubic)) });
      css($("#s6l1 .mask > span"), { transform: `translateY(${(1 - prog(r, 1.4, 2.0, E.outExpo)) * 110}%)` });
      css($("#s6l2 .mask > span"), { transform: `translateY(${(1 - prog(r, 1.8, 2.4, E.outExpo)) * 110}%)` });
    }

    // ---- s7a: a general model ----
    if (inScene("s7a", t)) {
      const r = t - S.s7a[0];
      sceneOut("s7a", r); topicAt("s7a", r);
      fadeUp($("#bcard"), prog(r, 1.45, 2.05, E.outExpo), 40);
      stream(bwords, bt, r);
      css($("#guess .glab"), { opacity: prog(r, 4.0, 4.3) });
      chips.forEach((c, i) => { const a = 4.15 + i * 0.16, q = prog(r, a, a + 0.4, E.outBack); css(c, { opacity: clamp(q * 2), transform: `scale(${0.8 + 0.2 * q})` }); });
      fadeUp($("#bnote"), prog(r, 4.9, 5.3), 10);
    }

    // ---- s7b: letters ----
    if (inScene("s7b", t)) {
      const r = t - S.s7b[0], u = r - 1.2;     // u starts once the heading has settled
      sceneOut("s7b", r); topicAt("s7b", r);
      fadeUp($("#sent"), prog(u, 0.4, 1.0), 20);
      css($("#sentg"), { opacity: prog(u, 0.8, 1.3) });
      const n = bytes.length, b0 = 1.2, b1 = 2.8;
      const collapse = prog(u, 3.6, 4.3, E.inOutCubic);
      let count = 0;
      bytes.forEach((d, i) => {
        const ti = b0 + (b1 - b0) * i / n; const q = prog(u, ti, ti + 0.25, E.outBack);
        if (u >= ti) count = i + 1;
        css(d, { opacity: clamp(q) * (1 - collapse * 0.75), transform: `scale(${0.6 + 0.4 * q})` });
      });
      $("#bcount").textContent = `${count} piece${count === 1 ? "" : "s"} · a general model`;
      css($("#bcount"), { opacity: prog(u, 1.2, 1.4) * (1 - collapse * 0.4) });
      toks.forEach((d, i) => { const a = 4.1 + i * 0.12; const q = prog(u, a, a + 0.45, E.outBack); css(d, { opacity: clamp(q * 2), transform: `translateY(${(1 - q) * 30}px) scale(${0.9 + 0.1 * q})` }); });
      $("#tcount").textContent = `${toks.length} pieces · MeiteiLon`;
      css($("#tcount"), { opacity: prog(u, 4.1, 4.5) });
    }

    // ---- s8: results ----
    if (inScene("s8", t)) {
      const r = t - S.s8[0], u = r - 1.2;
      sceneOut("s8", r); topicAt("s8", r);
      css($("#s8 .sub"), { opacity: prog(u, 0.5, 1.0) });
      rows.forEach((d, i) => {
        const a = 0.9 + i * 0.2, g = prog(u, a, a + 1.0, E.outExpo);
        css(d, { opacity: prog(u, a, a + 0.3) });
        const w = G.barMax * (d._r.v / maxV) * g;
        css(d.querySelector(".bar"), { width: w + "px" });
        const val = d.querySelector(".val");
        val.textContent = (d._r.v * g).toFixed(2);
        css(val, { left: w + 16 + "px" });
      });
      fadeUp($("#topicline"), prog(u, 3.6, 4.1), 12);
      css($("#s8note"), { opacity: prog(u, 4.3, 4.8) });
    }

    // ---- s9: architecture ----
    if (inScene("s9", t)) {
      const r = t - S.s9[0];
      sceneOut("s9", r); topicAt("s9", r);
      // stage 1 trains only the new rows: the rest of the model greys out while its card is up
      const st1 = prog(r, 5.3, 5.6) * (1 - prog(r, 5.95, 6.25));
      const st2 = prog(r, 6.0, 6.4) * (1 - prog(r, 7.6, 8.2));
      nodes.forEach((n, i) => {
        const p = prog(r, 1.3 + i * 0.22, 1.9 + i * 0.22, E.outExpo), dim = i === 2 ? 0 : (i === 0 ? 0.3 : 0.55) * st1;
        css(n, { opacity: p * (1 - dim), transform: `translateY(${(1 - p) * 30}px)` });
      });
      arrs.forEach((a, i) => css(a, { transform: `${V ? "scaleY" : "scaleX"}(${prog(r, 1.55 + i * 0.22, 1.85 + i * 0.22, E.inOutCubic)})` }));
      // a token travels through the model
      const pk = prog(r, 2.9, 5.0, E.inOutCubic);
      const seg = pk * (PX.length - 1), k = Math.min(PX.length - 2, Math.floor(seg));
      const px = lerp(PX[k], PX[k + 1], seg - k), moving = r > 2.85 && r < 5.15;
      css($("#packet"), { [V ? "top" : "left"]: px - 12 + "px", opacity: moving ? 1 : 0 });
      slabs.forEach((d, i) => {
        const frac = V ? clamp((px - G.decTop) / G.decSpan) : (px - 1114) / 394;
        const near = moving ? Math.max(0, 1 - Math.abs(frac - i / 24) * 8) : 0;
        const lit = Math.max(near, st2);
        css(d, { background: lit > 0.02 ? `rgba(180,35,42,${0.25 + 0.75 * lit})` : "" });
      });
      matRows.forEach((d, i) => css(d, { transform: i >= 6 ? `scaleX(${1 + 0.06 * st1})` : "none" }));
      pills.forEach((p, i) => fadeUp(p, prog(r, 5.3 + i * 0.6, 5.85 + i * 0.6, E.outExpo), 30));
      css($("#s9foot"), { opacity: prog(r, 7.4, 7.9) });
    }

    // ---- s10: end card ----
    if (inScene("s10", t)) {
      const r = t - S.s10[0];
      const lp = prog(r, 0.2, 0.9, E.outBack);
      css($("#s10 .logo"), { transform: `scale(${lp})`, opacity: clamp(lp * 1.5) });
      fadeUp($("#s10 .name"), prog(r, 0.5, 1.2, E.outExpo), 30);
      fadeUp($("#s10 .tag"), prog(r, 0.9, 1.5), 20);
      fadeUp($("#s10 .meta"), prog(r, 1.5, 2.1), 14);
      fadeUp($("#s10 .url"), prog(r, 1.8, 2.4), 14);
      css($("#fine"), { opacity: prog(r, 2.4, 3.0) });
    }
  };
  renderAt(0);
})();
