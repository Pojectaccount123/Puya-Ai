// Video 1 timeline. Every frame is a pure function of t; content comes from content.js (window.C).
(function () {
  const { clamp, lerp, E, prog, window: win, typed, $, $$, css, show, splitWords, revealWords, rise } = K;
  const C = window.C;
  window.DURATION = 72;

  // scene spans [start, end]
  const S = {
    s1: [0, 8.2], s2: [8.2, 10.9], s3: [10.9, 18.8], s4: [18.8, 27.2], s5: [27.2, 33.8],
    s6: [33.8, 37.8], s7a: [37.8, 42.6], s7b: [42.6, 50.0], s8: [50.0, 57.6], s9: [57.6, 63.8], s10: [63.8, 72.01],
  };

  // ---------- one-time setup ----------
  const txt = (sel, s) => { const el = $(sel); el.textContent = s; return el; };

  // s1
  txt("#q1g", C.chat.q_en);
  const a1 = splitWords(txt("#a1", C.chat.a));
  txt("#a1g", C.chat.a_en);

  // s3: two layers per card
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
  const LB = layer("#tL", "Meitei Mayek", "", true), RB = layer("#tR", "English", C.mt2.hyp, false);
  const RAw = splitWords(RA.querySelector(".txt")), RBw = splitWords(RB.querySelector(".txt"));
  txt("#s3src", C.mt_source);
  const arrow = $("#tArrow path"); const alen = arrow.getTotalLength();
  css(arrow, { strokeDasharray: alen, strokeDashoffset: alen });

  // s4
  txt("#mqt", C.math.q); txt("#mqg", C.math.q_en);
  const stepLines = C.math.steps.map(s => { const d = document.createElement("div"); d.textContent = s; $("#steps").appendChild(d); return d; });
  txt("#ansv", C.math.answer); txt("#ansl", "= " + C.math.answer_latin);

  // s5
  C.cards.forEach((c, i) => {
    const el = $("#c" + i);
    el.querySelector(".tag").textContent = c.tag;
    el.querySelector(".q").textContent = c.q;
    el.querySelector(".a").textContent = c.a;
    el.querySelector(".gloss").textContent = c.a_en;
    el._w = splitWords(el.querySelector(".a"));
  });

  let cardsEven = false;

  // s6
  const arcs = ["#wf3", "#wf2", "#wf1", "#wslash"].map(s => { const p = $(s); const L = p.getTotalLength(); css(p, { strokeDasharray: L, strokeDashoffset: L }); p._L = L; return p; });

  // s7a
  txt("#bwho", C.base.who); txt("#bnote", C.base.note);
  // reply text with the misidentified script highlighted, split into words for the reveal
  const bwords = [];
  C.base.text.split(/(Tibetan script)/).forEach(part => {
    if (!part) return;
    const el = document.createElement(part === "Tibetan script" ? "em" : "span");
    el.textContent = part;
    $("#btxt").appendChild(el);
    bwords.push(...splitWords(el));
  });
  const chips = C.base.guesses.map(g => { const d = document.createElement("span"); d.className = "chip"; d.textContent = g; $("#guess").appendChild(d); return d; });

  // s7b
  txt("#sent", C.tok.sentence); txt("#sentg", C.tok.gloss);
  const bytes = C.tok.base.map((h, i) => {
    const d = document.createElement("div"); d.className = "byte"; d.textContent = h;
    const per = 19, col = i % per, row = Math.floor(i / per);
    const rowCount = Math.min(per, C.tok.base.length - row * per);
    const x0 = (1600 - (rowCount * 84 - 8)) / 2;
    d.style.left = x0 + col * 84 + "px"; d.style.top = row * 64 + "px";
    $("#bytes").appendChild(d); return d;
  });
  const toks = C.tok.ours.map(s => { const d = document.createElement("div"); d.className = "tok mm"; d.textContent = s.trim(); $("#toks").appendChild(d); return d; });

  // s8
  const maxV = Math.max(...C.results.rows.map(r => r.v));
  const rows = C.results.rows.map((r, i) => {
    const d = document.createElement("div"); d.className = "row" + (r.ours ? " ours" : "");
    d.style.top = 340 + i * 82 + "px";
    d.innerHTML = `<div class="nm"></div><div class="barw"><div class="bar"></div><div class="val"></div></div>`;
    d.querySelector(".nm").textContent = r.name;
    $("#rows").appendChild(d); d._r = r; return d;
  });
  $("#topic").innerHTML = C.results.topic;
  txt("#s8note", C.results.note);

  // s10
  txt("#fine", C.fine);

  // ---------- helpers ----------
  const inScene = (k, t) => t >= S[k][0] && t < S[k][1];
  const exitP = (k, t, d = 0.5) => prog(t, S[k][1] - d, S[k][1], E.inOutCubic); // 0 -> 1 during exit
  const fadeUp = (el, p, dist = 28) => css(el, { opacity: p, transform: `translateY(${(1 - p) * dist}px)` });
  // slow push-in over the whole scene, plus a short lift-and-fade on exit
  const sceneOut = (k, t, d = 0.5) => {
    const q = exitP(k, t, d), z = (t - S[k][0]) / (S[k][1] - S[k][0]);
    css($("#" + k), { opacity: 1 - q, transform: `translateY(${-q * 24}px) scale(${1 + 0.014 * z})` });
  };
  const fmt = (v, dec) => v.toFixed(dec);

  window.renderAt = function (t) {
    for (const k in S) css($("#" + k), { visibility: inScene(k, t) ? "visible" : "hidden" });

    // ---- s1: chat demo ----
    if (inScene("s1", t)) {
      const p = prog(t, 0, 0.9, E.outExpo);
      const q = exitP("s1", t, 0.6);
      css($("#chat"), { opacity: p * (1 - q), transform: `translateY(${(1 - p) * 40 - q * 40}px) scale(${0.97 + 0.03 * p})` });
      css($("#s1tag"), { opacity: prog(t, 0.3, 1.0) * (1 - q) });
      const tp = prog(t, 0.55, 2.0, E.linear);
      $("#q1t").textContent = typed(C.chat.q, tp);
      const typing = t < 2.15;
      css($("#caret"), { opacity: typing ? (tp < 1 || Math.floor(t * 3) % 2 === 0 ? 1 : 0) : 0, display: typing ? "inline-block" : "none" });
      css($("#q1"), { opacity: prog(t, 0.35, 0.6) });
      fadeUp($("#q1g"), prog(t, 2.1, 2.6), 10);
      fadeUp($("#a1h"), prog(t, 2.4, 2.8), 10);
      revealWords(a1, prog(t, 2.75, 6.2, E.linear), 2);
      fadeUp($("#a1g"), prog(t, 5.9, 6.5), 10);
    }

    // ---- s2: kinetic ----
    if (inScene("s2", t)) {
      const out = exitP("s2", t, 0.45);
      const l1 = $("#s2l1 .mask > span"), l2 = $("#s2l2 .mask > span");
      css(l1, { transform: `translateY(${(1 - prog(t, 8.3, 8.95, E.outExpo)) * 110 - out * 110}%)` });
      css(l2, { transform: `translateY(${(1 - prog(t, 8.75, 9.4, E.outExpo)) * 110 - out * 110}%)` });
    }

    // ---- s3: translation ----
    if (inScene("s3", t)) {
      sceneOut("s3", t);
      fadeUp($("#s3 .head"), prog(t, 11.0, 11.6));
      [$("#tL"), $("#tR")].forEach((c, i) => fadeUp(c, prog(t, 11.15 + i * 0.12, 11.85 + i * 0.12, E.outExpo), 40));
      // phase A
      const swap = prog(t, 14.9, 15.35, E.inOutCubic);
      LA.querySelector(".txt").textContent = typed(C.mt1.src, prog(t, 11.6, 12.8, E.linear));
      css(LA, { opacity: 1 - swap }); css(RA, { opacity: 1 - swap });
      css(LB, { opacity: swap }); css(RB, { opacity: swap });
      // arrow draws in phase A, redraws after swap
      const ad = t < 15.1 ? prog(t, 12.75, 13.15, E.inOutCubic) : prog(t, 16.45, 16.85, E.inOutCubic);
      css(arrow, { strokeDashoffset: alen * (1 - ad) });
      revealWords(RAw, prog(t, 13.1, 14.3, E.linear), 2);
      // phase B
      LB.querySelector(".txt").textContent = typed(C.mt2.src, prog(t, 15.3, 16.5, E.linear));
      revealWords(RBw, prog(t, 16.8, 17.8, E.linear), 2);
      css($("#s3src"), { opacity: prog(t, 13.4, 14.0) });
    }

    // ---- s4: maths ----
    if (inScene("s4", t)) {
      sceneOut("s4", t);
      fadeUp($("#s4 .head"), prog(t, 18.9, 19.5));
      fadeUp($("#mq"), prog(t, 19.1, 19.8, E.outExpo), 40);
      css($("#mqg"), { opacity: prog(t, 19.9, 20.4) });
      css($("#think"), { opacity: prog(t, 20.0, 20.4) });
      const n = stepLines.length, t0 = 20.3, t1 = 24.0;
      let shown = 0;
      stepLines.forEach((d, i) => {
        const ti = t0 + (t1 - t0) * i / n, te = ti + (t1 - t0) / n * 0.8;
        d.textContent = typed(C.math.steps[i], prog(t, ti, te, E.linear)) || "\u00a0";
        d.style.opacity = t >= ti ? 1 : 0; if (t >= ti) shown = i + 1;
      });
      // scroll so the newest lines stay in view
      const h = stepLines.slice(0, shown).reduce((a, d) => a + d.offsetHeight, 0);
      css($("#steps"), { transform: `translateY(${-Math.max(0, h - 420)}px)` });
      const pop = prog(t, 24.3, 24.9, E.outBack);
      css($("#ans"), { opacity: prog(t, 24.3, 24.5) });
      css($("#ans .box"), { transform: `scale(${0.85 + 0.15 * pop})` });
      fadeUp($("#ans .ok"), prog(t, 24.8, 25.3), 10);
    }

    // ---- s5: three answers ----
    if (inScene("s5", t)) {
      sceneOut("s5", t);
      fadeUp($("#s5 .head"), prog(t, 27.3, 27.9));
      if (!cardsEven) { // give the three cards the height of the tallest one (measured once fonts are in)
        const H = Math.max(...C.cards.map((c, i) => $("#c" + i).offsetHeight));
        C.cards.forEach((c, i) => ($("#c" + i).style.height = H + "px")); cardsEven = true;
      }
      C.cards.forEach((c, i) => {
        const el = $("#c" + i), a = 27.6 + i * 0.35;
        fadeUp(el, prog(t, a, a + 0.75, E.outExpo), 50);
        revealWords(el._w, prog(t, a + 0.6, a + 2.6, E.linear), 2);
        css(el.querySelector(".gloss"), { opacity: prog(t, a + 2.5, a + 3.0) });
      });
    }

    // ---- s6: offline ----
    if (inScene("s6", t)) {
      sceneOut("s6", t);
      arcs.slice(0, 3).forEach((p, i) => css(p, { strokeDashoffset: p._L * (1 - prog(t, 33.95 + i * 0.15, 34.6 + i * 0.15, E.inOutCubic)) }));
      css($("#s6 svg circle"), { opacity: prog(t, 34.5, 34.8) });
      css(arcs[3], { strokeDashoffset: arcs[3]._L * (1 - prog(t, 35.0, 35.4, E.inOutCubic)) });
      css($("#s6l1 .mask > span"), { transform: `translateY(${(1 - prog(t, 35.2, 35.8, E.outExpo)) * 110}%)` });
      css($("#s6l2 .mask > span"), { transform: `translateY(${(1 - prog(t, 35.6, 36.2, E.outExpo)) * 110}%)` });
    }

    // ---- s7a: a general model ----
    if (inScene("s7a", t)) {
      sceneOut("s7a", t);
      fadeUp($("#s7a .head"), prog(t, 37.9, 38.5));
      fadeUp($("#bcard"), prog(t, 38.4, 39.0, E.outExpo), 40);
      revealWords(bwords, prog(t, 38.9, 40.3, E.linear), 2);
      css($("#guess .glab"), { opacity: prog(t, 40.3, 40.6) });
      chips.forEach((c, i) => { const a = 40.45 + i * 0.16, q = prog(t, a, a + 0.4, E.outBack); css(c, { opacity: clamp(q * 2), transform: `scale(${0.8 + 0.2 * q})` }); });
      fadeUp($("#bnote"), prog(t, 41.2, 41.6), 10);
    }

    // ---- s7b: letters ----
    if (inScene("s7b", t)) {
      sceneOut("s7b", t);
      fadeUp($("#s7b .head"), prog(t, 42.7, 43.3));
      fadeUp($("#sent"), prog(t, 43.0, 43.6), 20);
      css($("#sentg"), { opacity: prog(t, 43.4, 43.9) });
      const n = bytes.length, b0 = 43.8, b1 = 45.4;
      const collapse = prog(t, 46.2, 46.9, E.inOutCubic);
      let count = 0;
      bytes.forEach((d, i) => {
        const ti = b0 + (b1 - b0) * i / n; const q = prog(t, ti, ti + 0.25, E.outBack);
        if (t >= ti) count = i + 1;
        css(d, { opacity: clamp(q) * (1 - collapse * 0.75), transform: `scale(${0.6 + 0.4 * q})` });
      });
      $("#bcount").textContent = `${count} piece${count === 1 ? "" : "s"} · a general model`;
      css($("#bcount"), { opacity: prog(t, 43.8, 44.0) * (1 - collapse * 0.4) });
      toks.forEach((d, i) => { const a = 46.7 + i * 0.12; const q = prog(t, a, a + 0.45, E.outBack); css(d, { opacity: clamp(q * 2), transform: `translateY(${(1 - q) * 30}px) scale(${0.9 + 0.1 * q})` }); });
      $("#tcount").textContent = `${toks.length} pieces · MeiteiLon`;
      css($("#tcount"), { opacity: prog(t, 46.7, 47.1) });
    }

    // ---- s8: results ----
    if (inScene("s8", t)) {
      sceneOut("s8", t);
      fadeUp($("#s8 .head"), prog(t, 50.1, 50.7));
      css($("#s8 .sub"), { opacity: prog(t, 50.5, 51.0) });
      rows.forEach((d, i) => {
        const a = 50.9 + i * 0.2, g = prog(t, a, a + 1.0, E.outExpo);
        css(d, { opacity: prog(t, a, a + 0.3) });
        const w = 1000 * (d._r.v / maxV) * g;
        css(d.querySelector(".bar"), { width: w + "px" });
        const val = d.querySelector(".val");
        val.textContent = fmt(d._r.v * g, 2);
        css(val, { left: w + 16 + "px" });
      });
      fadeUp($("#topic"), prog(t, 53.6, 54.1), 12);
      css($("#s8note"), { opacity: prog(t, 54.3, 54.8) });
    }

    // ---- s9: how ----
    if (inScene("s9", t)) {
      sceneOut("s9", t);
      fadeUp($("#s9 .head"), prog(t, 57.7, 58.3));
      css($("#s9line"), { transform: `scaleX(${prog(t, 58.0, 59.0, E.inOutCubic)})` });
      const nums = [[16384, "", 0], [200, " M", 0], [88, " K", 0]];
      ["#st0", "#st1", "#st2"].forEach((s, i) => {
        const a = 58.3 + i * 0.3, p = prog(t, a, a + 0.8, E.outExpo);
        fadeUp($(s), p, 40);
        const c = prog(t, a, a + 1.3, E.outCubic);
        const [v, suf] = nums[i];
        const shownV = Math.round(v * c);
        $(s + " .n").innerHTML = (i === 0 ? shownV.toLocaleString("en-US") : shownV) + (suf ? `<small>${suf}</small>` : "");
      });
      css($("#s9base"), { opacity: prog(t, 60.3, 60.8) });
    }

    // ---- s10: end card ----
    if (inScene("s10", t)) {
      const lp = prog(t, 64.0, 64.7, E.outBack);
      css($("#s10 .logo"), { transform: `scale(${lp})`, opacity: clamp(lp * 1.5) });
      fadeUp($("#s10 .name"), prog(t, 64.3, 65.0, E.outExpo), 30);
      fadeUp($("#s10 .tag"), prog(t, 64.7, 65.3), 20);
      fadeUp($("#s10 .meta"), prog(t, 65.3, 65.9), 14);
      fadeUp($("#s10 .url"), prog(t, 65.6, 66.2), 14);
      css($("#fine"), { opacity: prog(t, 66.2, 66.8) });
    }
  };
  renderAt(0);
})();
