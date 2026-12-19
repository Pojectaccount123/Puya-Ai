// Small deterministic animation kit: every frame is a pure function of time t (seconds).
(function () {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const E = {
    linear: p => p,
    outCubic: p => 1 - Math.pow(1 - p, 3),
    inOutCubic: p => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    outExpo: p => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    inOutQuint: p => (p < .5 ? 16 * p ** 5 : 1 - Math.pow(-2 * p + 2, 5) / 2),
    outBack: p => { const c1 = 1.25, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    inCubic: p => p * p * p,
  };
  // progress of t through [a, b], eased
  const prog = (t, a, b, ease = E.outCubic) => ease(clamp((t - a) / (b - a)));
  // in/out envelope: rises over [a, a+fi], holds, falls over [b-fo, b]
  const window_ = (t, a, b, fi = .5, fo = .5, ease = E.outCubic) =>
    t < a || t > b ? 0 : Math.min(prog(t, a, a + fi, ease), 1 - prog(t, b - fo, b, E.inOutCubic));
  const seg = new Intl.Segmenter("und", { granularity: "grapheme" });
  const graphemes = s => Array.from(seg.segment(s), x => x.segment);
  const typed = (s, p) => { const g = graphemes(s); return g.slice(0, Math.round(g.length * clamp(p))).join(""); };
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const css = (el, o) => { if (!el) return; for (const k in o) el.style[k] = o[k]; };
  const show = (el, op, extra = {}) => css(el, { opacity: op, visibility: op > 0.001 ? "visible" : "hidden", ...extra });
  // split an element's text into word spans (keeps spaces), returns the spans
  const splitWords = (el, cls = "w") => {
    const text = el.textContent;
    el.textContent = "";
    return text.split(/(\s+)/).map(part => {
      if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(part)); return null; }
      const s = document.createElement("span");
      s.className = cls;
      s.textContent = part;
      el.appendChild(s);
      return s;
    }).filter(Boolean);
  };
  // reveal word spans progressively (soft fade per word); every word is fully shown when p reaches 1
  const revealWords = (spans, p, soft = 1.5) => {
    const n = spans.length;
    spans.forEach((s, i) => {
      const q = clamp((p * (n + soft - 1) - i) / soft);
      s.style.opacity = q;
      s.style.filter = q < 1 ? `blur(${(1 - q) * 3}px)` : "none";
    });
  };
  // masked rise for kinetic lines: element inside an overflow:hidden parent
  const rise = (el, p, dist = 110) => css(el, { transform: `translateY(${(1 - p) * dist}%)`, opacity: p > 0 ? 1 : 0 });
  window.K = { clamp, lerp, E, prog, window: window_, graphemes, typed, $, $$, css, show, splitWords, revealWords, rise };
})();
