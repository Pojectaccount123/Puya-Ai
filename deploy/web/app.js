// MeiteiLon AI in the browser. Three models, all on this device:
//   MeiteiLon-2B (llm.js, wllama)  ·  MeiteiLon STT (stt/worker.js)  ·  MeiteiLon TTS (tts/worker.js)

import { Brain, BOXED_INSTR, MODEL_BYTES, sentences, dropListMarker, finalAnswer } from "./llm.js";
import { Recorder, toSamples } from "./stt/audio.js";
import { flush, now, setSharing, settle, sharing } from "./feedback.js";

const $ = id => document.getElementById(id);
const MB = n => Math.round(n / 1048576).toLocaleString();
const STT_BYTES = 1034 * 1048576, TTS_BYTES = 322 * 1048576;
const MARK = "meiteilon-mark.svg";
const brain = new Brain();
let mode = "chat";

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const ICON = {
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4V10h3Zm0 0 4.5-7.5a1.9 1.9 0 0 1 3.4 1.5L14 9h5.2a2 2 0 0 1 2 2.4l-1.6 7.6a2.5 2.5 0 0 1-2.4 2H7"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 14V3h3v11h-3Zm0 0-4.5 7.5a1.9 1.9 0 0 1-3.4-1.5L10 15H4.8a2 2 0 0 1-2-2.4L4.4 5a2.5 2.5 0 0 1 2.4-2H17"/></svg>',
};

// ---------------------------------------------------------------- toast
let toastTimer = 0;
function status(text, error = false) {
  const t = $("toast");
  clearTimeout(toastTimer);
  if (!text) { t.hidden = true; return; }
  t.textContent = text;
  t.classList.toggle("error", error);
  t.hidden = false;
  toastTimer = setTimeout(() => { t.hidden = true; }, error ? 9000 : 3200);
}
$("toast").onclick = () => { $("toast").hidden = true; };

// ---------------------------------------------------------------- downloads
const have = { llm: false, stt: false, tts: false };
const loaded = { llm: 0, stt: 0, tts: 0 };
const pending = {};                          // model -> promise while it starts
const SIZES = { llm: MODEL_BYTES, stt: STT_BYTES, tts: TTS_BYTES };
const needs = () => (mode === "voice" ? ["llm", "stt", "tts"] : ["llm"]);
let setupBusy = false;

function refreshSetup() {
  const card = $("setup");
  document.querySelector(`#${mode} .setup-slot`)?.append(card);
  const missing = needs().filter(k => !have[k] && !pending[k]);
  card.hidden = !missing.length && !setupBusy;
  refreshSettings();
  if (card.hidden || setupBusy) return;
  const bytes = missing.reduce((a, k) => a + SIZES[k], 0);
  $("setupTitle").textContent = mode === "voice" ? "Download the voice assistant" : "Download MeiteiLon to start";
  const low = navigator.deviceMemory && navigator.deviceMemory < 8;
  $("setupNote").textContent = low
    ? `${(bytes / 1e9).toFixed(1)} GB, once. This device may be short of memory; a computer with 8 GB or more works best.`
    : `${(bytes / 1e9).toFixed(1)} GB, once. After that it runs on this device.`;
  $("setupGo").disabled = false;
  $("setupGo").textContent = "Download";
}

function progress() {
  const keys = needs();
  const total = keys.reduce((a, k) => a + SIZES[k], 0);
  const got = keys.reduce((a, k) => a + (have[k] ? SIZES[k] : Math.min(loaded[k], SIZES[k])), 0);
  const bar = document.querySelector("#setup .bar");
  bar.hidden = false;
  bar.querySelector("i").style.width = `${Math.round(100 * got / total)}%`;
  $("setupNote").textContent = `${MB(got)} of ${MB(total)} MB`;
}

async function setup() {
  if (setupBusy) return;
  setupBusy = true;
  $("setupGo").disabled = true; $("setupGo").textContent = "Downloading…";
  $("setupTitle").textContent = mode === "voice" ? "Downloading the voice assistant" : "Downloading MeiteiLon";
  progress();
  try {
    const jobs = [start("llm")];
    if (mode === "voice") jobs.push(start("stt"), start("tts"));
    await Promise.all(jobs);
    status("Ready. MeiteiLon now runs on this device.");
  } catch (e) {
    const full = /space|quota/i.test(`${e?.name} ${e?.message}`);
    status(full ? "There isn't enough free storage on this device for the models. Free up some space and try again."
      : `The download stopped (${e.message || e}). Check the connection and try again.`, true);
  } finally {
    setupBusy = false;
    document.querySelector("#setup .bar").hidden = true;
    refreshSetup();
  }
}
$("setupGo").onclick = setup;

// ---------------------------------------------------------------- speech workers
function workerClient(url, name, onProgressBytes) {
  let ready = null, next = 1, cachedCb = null;
  const jobs = new Map();
  const worker = new Worker(new URL(url, import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.type === "progress" && data.phase === "download") { onProgressBytes(data.loaded); return; }
    if (data.type === "progress") return;
    if (data.type === "ready") { ready?.resolve(); return; }
    if (data.type === "cached") { cachedCb?.(data.cached); return; }
    const job = data.id != null && jobs.get(data.id);
    if ((data.type === "result" || data.type === "audio") && job) { jobs.delete(data.id); job.resolve(data); }
    else if (data.type === "error") {
      if (job) { jobs.delete(data.id); job.reject(new Error(data.message)); }
      else if (ready) { ready.reject(new Error(data.message)); ready = null; }
    }
  };
  worker.onerror = e => { e.preventDefault?.(); ready?.reject(new Error(`${name} could not start in this browser`)); ready = null; };
  return {
    load() {
      if (!ready) {
        let res, rej;
        const p = new Promise((a, b) => { res = a; rej = b; });
        ready = { promise: p, resolve: res, reject: rej };
        worker.postMessage({ type: "load", threads: self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1 });
      }
      return ready.promise;
    },
    cached() { return new Promise(r => { cachedCb = r; worker.postMessage({ type: "cached" }); }); },
    call(msg, transfer) {
      return new Promise((resolve, reject) => {
        const id = next++;
        jobs.set(id, { resolve, reject });
        worker.postMessage({ ...msg, id }, transfer || []);
      });
    },
  };
}

const stt = workerClient("./stt/worker.js", "Speech recognition", n => { loaded.stt = n; if (setupBusy) progress(); });
const tts = workerClient("./tts/worker.js", "The voice", n => { loaded.tts = n; if (setupBusy) progress(); });
const LOADERS = {
  llm: () => brain.load((got) => { loaded.llm = got; if (setupBusy) progress(); }),
  stt: () => stt.load(),
  tts: () => tts.load(),
};
function start(k) {
  if (have[k]) return Promise.resolve();
  pending[k] ||= LOADERS[k]().then(() => { have[k] = true; delete pending[k]; refreshSettings(); },
    e => { delete pending[k]; throw e; });
  return pending[k];
}

// Start whatever this browser already keeps, so nothing is downloaded without asking.
(async () => {
  const [l, s, t] = await Promise.all([brain.cached(), stt.cached(), tts.cached()]);
  const quiet = [];
  if (l) quiet.push(start("llm"));
  if (s) quiet.push(start("stt"));
  if (t) quiet.push(start("tts"));
  refreshSetup();
  if (quiet.length) {
    try { await Promise.all(quiet); }
    catch (e) { status(`MeiteiLon could not start: ${e.message || e}`, true); }
    refreshSetup();
  }
})();

// Is everything this needs here? If it is still starting, wait for it; if not, point at the download card.
async function needModel(keys) {
  if (keys.every(k => have[k])) return true;
  if (keys.every(k => have[k] || pending[k]) && !setupBusy) {
    status("Starting MeiteiLon…");
    try { await Promise.all(keys.map(k => pending[k])); status(""); return true; }
    catch (e) { status(`MeiteiLon could not start: ${e.message || e}`, true); return false; }
  }
  const card = $("setup");
  card.classList.remove("flash"); void card.offsetWidth; card.classList.add("flash");
  status(setupBusy ? "Still downloading…" : keys.length > 1 ? "Download the voice assistant first (once)." : "Download MeiteiLon first (once).");
  return false;
}

// ---------------------------------------------------------------- modes, settings
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;
  document.querySelectorAll(".modes button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.mode === m)));
  for (const id of ["chat", "translate", "voice"]) $(id).hidden = id !== m;
  refreshSetup();
}
document.querySelectorAll(".modes button").forEach(b => b.onclick = () => setMode(b.dataset.mode));

function refreshSettings() {
  for (const [k, id] of [["llm", "stLlm"], ["stt", "stStt"], ["tts", "stTts"]]) {
    const s = $(id);
    s.textContent = have[k] ? "Ready" : pending[k] ? (setupBusy ? "Downloading…" : "Starting…") : "Not downloaded";
    s.classList.toggle("ok", have[k]);
  }
}
$("openSettings").onclick = () => { refreshSettings(); refreshShare(); $("settings").showModal(); };
$("closeSettings").onclick = () => $("settings").close();
$("settings").addEventListener("click", e => { if (e.target === $("settings")) $("settings").close(); });

let voice = localStorage.getItem("meiteilon-voice") === "M" ? "M" : "F";
function pickVoice(v) {
  voice = v; localStorage.setItem("meiteilon-voice", v);
  document.querySelectorAll("#voicePick button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.voice === v)));
}
document.querySelectorAll("#voicePick button").forEach(b => b.onclick = () => pickVoice(b.dataset.voice));
pickVoice(voice);

// ---------------------------------------------------------------- Meitei Mayek keyboard
function buildKeypad(pad, target, numbers = false) {
  pad.replaceChildren();
  const letters = Array.from({ length: 45 }, (_, i) => String.fromCodePoint(0xabc0 + i)).filter(c => c !== "꯫").concat("꯭");
  const chars = numbers ? Array.from("꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹!?.,()-:") : letters;
  for (const s of [...chars, numbers ? "ABC" : "123", "꯫", "Space", "⌫", "Done"]) {
    const b = el("button");
    b.type = "button";
    b.textContent = s === "ABC" ? "ꯀꯁꯂ" : /[ꯣ-ꯪ꯬꯭]/u.test(s) ? "◌" + s : s;
    if (s.length > 1 || s === "⌫") b.className = "util" + (s === "Space" ? " space" : "");
    if (s === "⌫") { b.style.gridColumn = "span 1"; b.setAttribute("aria-label", "Delete"); }
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => {
      if (s === "Done") { pad.hidden = true; target.inputMode = "text"; return; }
      if (s === "123" || s === "ABC") { buildKeypad(pad, target, !numbers); return; }
      let a = target.selectionStart, z = target.selectionEnd;
      if (s === "⌫" && a === z) a = Math.max(0, a - 1);
      target.focus({ preventScroll: true });
      target.setRangeText(s === "Space" ? " " : s === "⌫" ? "" : s, a, z, "end");
      target.dispatchEvent(new Event("input"));
    };
    pad.append(b);
  }
}
function toggleKeypad(btn, target, pad) {
  if (!pad.children.length) buildKeypad(pad, target);
  pad.hidden = !pad.hidden;
  btn.setAttribute("aria-pressed", String(!pad.hidden));
  target.inputMode = pad.hidden ? "text" : "none";
  target.focus({ preventScroll: true });
}
document.querySelectorAll("[data-keys]").forEach(btn => btn.onclick = () =>
  toggleKeypad(btn, $(btn.dataset.keys), document.querySelector(`.keypad[data-for="${btn.dataset.keys}"]`)));

// ---------------------------------------------------------------- conversation pieces (chat and voice)
function setEmpty(view, empty) { $(view).classList.toggle("is-empty", empty); }

function follower(scroller) {
  let stick = true;
  scroller.addEventListener("scroll", () => {
    stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
  }, { passive: true });
  return { follow(force = false) { if (stick || force) scroller.scrollTop = scroller.scrollHeight; }, stick() { stick = true; } };
}

function userTurn(thread, text, via) {
  const t = el("div", "turn user"), b = el("div", "bubble");
  if (via) b.append(el("span", "via", via));
  b.append(text);
  t.append(b); thread.append(t);
  return t;
}

// A reply from MeiteiLon: name, "Thinking…" until the first words arrive, an optional worked solution,
// then the answer as it streams.
function botTurn(thread) {
  const t = el("div", "turn bot");
  const who = el("div", "who");
  const img = el("img"); img.src = MARK; img.alt = ""; img.width = img.height = 24;
  who.append(img, el("span", null, "MeiteiLon"));
  const thinking = el("div", "shimmer", "Thinking…");
  const body = el("div");
  t.append(who, thinking, body);
  thread.append(t);
  let work = null, steps = null, began = 0;
  return {
    root: t,
    working(text, finished) {
      if (!work) {
        thinking.remove(); began = performance.now();
        work = el("details", "work"); work.open = true;
        work.append(el("summary"), (steps = el("div", "steps")));
        t.insertBefore(work, body);
      }
      steps.textContent = text;
      const s = Math.max(1, Math.round((performance.now() - began) / 1000));
      work.firstChild.textContent = finished ? `Worked solution · ${s} s` : "Working it out…";
      work.firstChild.classList.toggle("shimmer", !finished);
      if (finished && work.dataset.closed !== "1") { work.open = false; work.dataset.closed = "1"; }
    },
    show(answer, question, streaming) {
      if (answer || !streaming) thinking.remove();
      const { text, answer: final } = finalAnswer(answer, question);
      body.replaceChildren();
      let last = null;
      if (text) {
        last = el("div", "reply");
        text.split(/(\*\*[^*]+\*\*)/).forEach(part => {
          if (part.startsWith("**") && part.endsWith("**") && part.length > 4) last.append(el("b", null, part.slice(2, -2)));
          else last.append(part);
        });
        body.append(last);
      }
      if (final) {
        const f = el("div", "final");
        f.append(el("span", "label", "Answer"), (last = el("span", "val", final)));
        body.append(f);
      }
      if (streaming && answer) (last || body).append(el("span", "cur"));
      return { text, final };
    },
    actions(copyText, fb) {
      if (!copyText) return;
      const row = el("div", "msg-actions");
      const b = el("button", "icon-btn"); b.type = "button"; b.title = "Copy"; b.setAttribute("aria-label", "Copy");
      b.innerHTML = ICON.copy;
      b.onclick = async () => {
        try { await navigator.clipboard.writeText(copyText); b.innerHTML = ICON.check; setTimeout(() => { b.innerHTML = ICON.copy; }, 1500); }
        catch { status("Copying is blocked in this browser.", true); }
      };
      row.append(b); t.append(row);
      if (fb) feedbackButtons(t, row, fb);
    },
    fail(message) { thinking.remove(); body.replaceChildren(el("div", "reply muted", message)); },
  };
}

// ---------------------------------------------------------------- chat
const history = [];         // {role, content}: answers only, never the working
const log = $("log"), chatScroll = follower(document.querySelector("#chat .scroll"));
const input = $("chatInput"), sendBtn = $("chatSend"), thinkBtn = $("think");
let chatAbort = null;

const thinkOn = () => thinkBtn.getAttribute("aria-pressed") === "true";
thinkBtn.onclick = () => thinkBtn.setAttribute("aria-pressed", String(!thinkOn()));
const autosize = () => { input.style.height = "auto"; input.style.height = Math.min(200, input.scrollHeight) + "px"; };
const updateSend = () => { sendBtn.disabled = !chatAbort && !input.value.trim(); };
input.addEventListener("input", () => { autosize(); updateSend(); });
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault(); $("chatForm").requestSubmit();
  }
});
$("chatForm").onsubmit = e => { e.preventDefault(); if (chatAbort) chatAbort.abort(); else sendChat(input.value, thinkOn()); };

function busy(on) {
  sendBtn.classList.toggle("stop", on);
  sendBtn.setAttribute("aria-label", on ? "Stop" : "Send");
  updateSend();
}

async function sendChat(text, think) {
  text = text.trim();
  if (!text || chatAbort) return;
  if (!(await needModel(["llm"]))) return;
  settle(answered, true);                              // a new question settles the earlier answers
  input.value = ""; autosize();
  document.querySelector('.keypad[data-for="chatInput"]').hidden = true;
  setEmpty("chat", false);
  userTurn(log, text);
  const reply = botTurn(log);
  chatScroll.stick(); chatScroll.follow(true);

  const msgs = think ? [] : history.slice(-2);       // a small model follows best with little context
  msgs.push({ role: "user", content: think ? `${text}\n\n${BOXED_INSTR}` : text });
  chatAbort = new AbortController(); busy(true);
  let answer = "", steps = "", shown = { text: "", final: null };
  try {
    for await (const [reasoning, a] of brain.stream(msgs, { think, maxTokens: think ? 700 : 400, signal: chatAbort.signal })) {
      if (think && reasoning) { steps = reasoning; reply.working(reasoning, !!a); }
      answer = a;
      shown = reply.show(a, text, true);
      chatScroll.follow();
    }
  } catch (e) {
    if (e?.name !== "AbortError") status(`Something went wrong: ${e.message || e}`, true);
  } finally {
    if (steps) reply.working(steps, true);
    shown = reply.show(answer, text, false);
    if (!answer) reply.fail(chatAbort?.signal.aborted ? "Stopped." : "No answer. Try asking another way.");
    const said = [shown.text, shown.final].filter(Boolean).join("\n");
    const fb = answer && said ? { question: text, answer: said, date: now(), rating: null, correction: null } : null;
    if (fb) answered.push(fb);
    reply.actions(said, fb);
    if (!think && answer) history.push({ role: "user", content: text }, { role: "assistant", content: answer });
    chatAbort = null; busy(false);
    chatScroll.follow();
  }
}

function newConversation() {
  if (mode === "voice") {
    if (talking) return;
    $("vlog").querySelectorAll(".turn").forEach(t => t.remove());
    setEmpty("voice", true);
    return;
  }
  chatAbort?.abort(); history.length = 0;
  settle(answered, true); answered.length = 0;
  log.querySelectorAll(".turn").forEach(t => t.remove());
  setEmpty("chat", true);
  input.focus();
}
$("newChat").onclick = newConversation;

// ---------------------------------------------------------------- feedback (feedback.js)
const answered = [];        // this conversation's answers, for feedback
let toldOff = false;

function askShare() {
  const d = $("share");
  return new Promise(done => {
    const pick = on => { setSharing(on); d.close(); };
    $("shareYes").onclick = () => pick(true);
    $("shareNo").onclick = () => pick(false);
    d.onclose = () => { if (sharing() === null) setSharing(false); refreshShare(); done(); };
    d.showModal();
  });
}

function feedbackButtons(turn, row, fb) {
  const btn = (kind, label) => {
    const b = el("button", "icon-btn"); b.type = "button"; b.title = label;
    b.setAttribute("aria-label", label); b.setAttribute("aria-pressed", "false"); b.innerHTML = ICON[kind];
    b.onclick = () => rate(kind);
    row.append(b);
    return b;
  };
  const up = btn("up", "Good answer"), down = btn("down", "Bad answer");
  let box = null;
  const closeBox = () => { box?.remove(); box = null; fb.asking = false; };

  async function rate(kind) {
    fb.rating = fb.rating === kind ? null : kind;
    up.setAttribute("aria-pressed", String(fb.rating === "up"));
    down.setAttribute("aria-pressed", String(fb.rating === "down"));
    if (fb.rating && sharing() === null) await askShare();
    if (fb.rating === "down" && sharing() === "yes" && !fb.correction) { if (!box) openBox(); }
    else closeBox();
    if (fb.rating && sharing() === "no" && !toldOff) { toldOff = true; status("Not sent: sharing is off. You can turn it on in Settings."); }
    settle(answered);
  }

  function openBox() {
    fb.asking = true;
    box = el("div", "fix");
    const id = `fix${Math.random().toString(36).slice(2, 8)}`;
    const label = el("label", null, "What should the answer be?"); label.htmlFor = id;
    label.append(el("small", null, "Optional"));
    const area = el("textarea", "mayek"); area.id = id; area.rows = 2; area.placeholder = "Type the better answer";
    const tools = el("div", "fix-tools"), pad = el("div", "keypad"); pad.hidden = true;
    const keys = el("button", "pill only"); keys.type = "button"; keys.title = "Meitei Mayek keyboard";
    keys.setAttribute("aria-label", "Meitei Mayek keyboard"); keys.append(el("span", "mayek", "ꯀ"));
    keys.onclick = () => toggleKeypad(keys, area, pad);
    const skip = el("button", "link-btn", "Skip"); skip.type = "button";
    const send = el("button", "go", "Send"); send.type = "button";
    skip.onclick = () => { closeBox(); settle(answered); };
    send.onclick = () => {
      fb.correction = area.value.trim() || null;
      closeBox();
      if (fb.correction) turn.append(el("p", "thanks", "Thank you. This helps the next MeiteiLon."));
      settle(answered);
    };
    tools.append(keys, el("span", "grow"), skip, send);
    box.append(label, area, tools, pad);
    turn.append(box);
    area.focus({ preventScroll: true });
    chatScroll.follow(true);
  }
}

function refreshShare() { $("shareToggle").checked = sharing() === "yes"; }
$("shareToggle").onchange = e => setSharing(e.target.checked);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") settle(answered, true); });
refreshShare();
flush();

function suggestion(q, en, onclick) {
  const b = el("button", "sug"); b.type = "button";
  b.append(el("span", "q", q), el("span", "en", en));
  b.onclick = onclick;
  return b;
}
const CHAT_EXAMPLES = [
  ["ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "Why is education important?", false],
  ["ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "Why is family important?", false],
  ["ꯑꯩꯈꯣꯏꯒꯤ ꯂꯣꯟ ꯑꯁꯤ ꯀꯌꯥꯝ ꯃꯔꯨ ꯑꯣꯏꯕꯒꯦ?", "How important is our language?", false],
  ["ꯂꯦꯄꯇꯣꯞ ꯑꯃꯒꯤ ꯃꯃꯜ ꯑꯁꯤ ꯗꯣꯂꯔ 1000ꯅꯤ꯫ ꯀꯔꯤꯒꯨꯝꯕ ꯅꯍꯥꯛꯅ ꯆꯥꯗ 20ꯒꯤ ꯔꯤꯀꯥꯎꯟ꯭ꯇ ꯑꯃ ꯐꯪꯂꯕꯗꯤ, ꯅꯍꯥꯛꯅ ꯀꯌꯥꯝ ꯄꯤꯒꯗꯒꯦ?",
    "Maths: a $1000 laptop with 20% off", true],
];
for (const [q, en, think] of CHAT_EXAMPLES) {
  $("chatExamples").append(suggestion(q, en, () => { thinkBtn.setAttribute("aria-pressed", String(think)); sendChat(q, think); }));
}

// ---------------------------------------------------------------- translate
let direction = "en2mni", mtAbort = null;
const LANG = { en: "English", mni: "Manipuri (Meetei Mayek)" };
function setDirection(d) {
  direction = d;
  $("srcLang").textContent = d === "en2mni" ? "English" : "Meitei Mayek";
  $("tgtLang").textContent = d === "en2mni" ? "Meitei Mayek" : "English";
  $("mtSrc").classList.toggle("mayek", d === "mni2en");
  $("mtOut").classList.toggle("mayek", d === "en2mni");
}
$("swap").onclick = () => {
  const out = $("mtOut").textContent.trim();
  setDirection(direction === "en2mni" ? "mni2en" : "en2mni");
  if (out) { $("mtSrc").value = out; $("mtOut").textContent = ""; }
};
async function translate() {
  const text = $("mtSrc").value.trim();
  if (!text || !(await needModel(["llm"]))) return;
  mtAbort?.abort();
  mtAbort = new AbortController();
  const [src, tgt] = direction === "en2mni" ? ["en", "mni"] : ["mni", "en"];
  const prompt = `Translate the following ${LANG[src]} text into ${LANG[tgt]}. Output only the translation.\n\n${text}`;
  $("mtGo").disabled = true; $("mtNote").textContent = "Translating…"; $("mtNote").className = "shimmer";
  $("mtOut").textContent = "";
  try {
    for await (const [, a] of brain.stream([{ role: "user", content: prompt }], { maxTokens: 300, signal: mtAbort.signal })) {
      $("mtOut").textContent = a;
    }
    $("mtNote").textContent = "";
  } catch (e) {
    $("mtNote").textContent = e?.name === "AbortError" ? "" : `Something went wrong: ${e.message || e}`;
  } finally { $("mtGo").disabled = false; $("mtNote").className = "muted"; }
}
$("mtGo").onclick = translate;
$("mtSrc").addEventListener("keydown", e => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); translate(); }
});
$("mtCopy").onclick = async () => {
  const t = $("mtOut").textContent;
  if (!t) return;
  try { await navigator.clipboard.writeText(t); status("Copied."); } catch { status("Copying is blocked in this browser.", true); }
};
const MT_EXAMPLES = [
  ["Is he related to our Constitution?", "English → Meitei Mayek", "en2mni"],
  ["Please drink plenty of water when it is hot.", "English → Meitei Mayek", "en2mni"],
  ["ꯃꯍꯥꯛ ꯑꯁꯤ ꯀꯟꯁꯇꯤꯇ꯭ꯌꯨꯁꯟ ꯁꯦꯝꯕꯗ ꯑꯆꯧꯕ ꯊꯧꯗꯥꯡ ꯂꯧꯈꯤꯕ ꯁꯤꯕꯤꯜ ꯔꯥꯏꯠꯁ ꯑꯦꯛꯇꯤꯚꯤꯁꯠ ꯑꯃ ꯑꯣꯏꯔꯝꯃꯤ꯫", "Meitei Mayek → English", "mni2en"],
];
for (const [t, label, d] of MT_EXAMPLES) {
  $("mtExamples").append(suggestion(t, label, () => { setDirection(d); $("mtSrc").value = t; translate(); }));
}
setDirection("en2mni");

// ---------------------------------------------------------------- voice
let rec = null, talking = false;
const vlog = $("vlog"), voiceScroll = follower(document.querySelector("#voice .scroll"));
function orb(state, hint) {
  $("mic").dataset.state = state;
  $("mic").disabled = state === "working" || state === "speaking";
  $("micHint").textContent = hint;
}

// Spoken sentences play one after another, each as soon as it is ready.
const player = new Audio();
let playQueue = Promise.resolve();
// Safari only lets a page play sound it started during a tap: play a moment of silence on the tap itself.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
const unlockAudio = () => { if (!player.src) { player.src = SILENCE; player.play().catch(() => {}); } };
function play(wav) {
  const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  playQueue = playQueue.then(() => new Promise(res => {
    player.src = url; player.onended = player.onerror = () => { URL.revokeObjectURL(url); res(); };
    player.play().catch(res);
  }));
  return playQueue;
}

// The recogniser writes no punctuation; a question mark where the words end like a question helps the model.
const QUESTION_END = ["ꯅꯣ", "ꯒꯦ", "ꯔꯥ", "ꯀꯔꯤ", "ꯀꯅꯥ", "ꯀꯗꯥꯏ"];
function asQuestion(heard) {
  if (!heard || /[꯫?!.]$/u.test(heard)) return heard;
  const last = heard.split(/\s+/).pop();
  return heard + (QUESTION_END.some(e => last.endsWith(e)) ? "?" : "꯫");
}

async function talk(samples) {
  if (talking) return;
  talking = true;
  orb("working", "Writing down what you said…");
  try {
    const { text: heard } = await stt.call({ type: "transcribe", samples }, [samples.buffer]);
    if (!heard.trim()) { status("I couldn't hear any speech. Try again, a little closer to the microphone.", true); return; }
    setEmpty("voice", false);
    userTurn(vlog, heard, "You said");
    const reply = botTurn(vlog);
    voiceScroll.stick(); voiceScroll.follow(true);
    orb("working", "Thinking…");
    const done = [], spoken = [];
    let answer = "";
    const speak = s => {
      orb("speaking", "Speaking…");
      spoken.push(tts.call({ type: "speak", text: s, voice, style: "NEWS" }).then(r => play(r.wav)));
    };
    for await (const [, a] of brain.stream([{ role: "user", content: asQuestion(heard) }], { maxTokens: 160 })) {
      answer = a;
      const complete = sentences(a).slice(0, -1);
      while (done.length < Math.min(complete.length, 2)) {
        const s = dropListMarker(complete[done.length]);
        done.push(s);
        if (s) speak(s);
      }
      reply.show(done.length >= 2 ? done.join(" ") : a, heard, done.length < 2);
      voiceScroll.follow();
      if (done.length >= 2) break;
    }
    if (done.length < 2) {            // the reply ended (or hit the limit) before two full sentences
      const rest = sentences(answer).slice(done.length, 2).map(dropListMarker).filter(Boolean)
        .filter(s => /[꯫।.!?]$/u.test(s) || !done.length);
      rest.forEach(s => { done.push(s); speak(s); });
    }
    const said = done.join(" ") || answer;
    reply.show(said, heard, false);
    reply.actions(said);
    await Promise.all(spoken);
    await playQueue;
  } catch (e) {
    status(`Something went wrong: ${e.message || e}`, true);
  } finally {
    talking = false;
    orb("idle", "Tap to talk");
    voiceScroll.follow();
  }
}

$("mic").onclick = async () => {
  unlockAudio();
  if (!(await needModel(["llm", "stt", "tts"]))) return;
  if (rec) {                               // second tap: stop and answer
    const r = rec; rec = null;
    orb("working", "Writing down what you said…");
    const blob = await r.stop();
    return talk(await toSamples(blob));
  }
  try {
    rec = await Recorder.start();
    orb("recording", "Listening… tap when you're done");
  } catch (e) { rec = null; orb("idle", "Tap to talk"); status(e.message || String(e), true); }
};

const VOICE_EXAMPLES = [
  ["examples/1-Why_is_music_important.wav", "ꯏꯁꯩ-ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "▶ Play a sample question: music"],
  ["examples/2-Why_is_family_important.wav", "ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "▶ Play a sample question: family"],
];
for (const [file, q, label] of VOICE_EXAMPLES) {
  $("voiceExamples").append(suggestion(q, label, async () => {
    unlockAudio();
    if (talking || rec || !(await needModel(["llm", "stt", "tts"]))) return;
    const blob = await (await fetch(file)).blob();
    orb("speaking", "Playing the sample question…");
    await play(await blob.arrayBuffer());          // hear the question first
    talk(await toSamples(blob));
  }));
}

setMode("chat");
updateSend();
