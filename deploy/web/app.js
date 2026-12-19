// MeiteiLon AI in the browser. Three models, all on this device:
//   MeiteiLon-2B (llm.js, wllama)  ·  MeiteiLon STT (stt/worker.js)  ·  MeiteiLon TTS (tts/worker.js)

import { Brain, BOXED_INSTR, MODEL_BYTES, sentences, dropListMarker, tidy } from "./llm.js";
import { Recorder, toSamples } from "./stt/audio.js";

const $ = id => document.getElementById(id);
const MB = n => Math.round(n / 1048576).toLocaleString();
const STT_BYTES = 1034 * 1048576, TTS_BYTES = 322 * 1048576;
const brain = new Brain();
let tab = "chat";

// ---------------------------------------------------------------- status and setup
function status(text, error = false) { $("status").textContent = text || ""; $("status").classList.toggle("error", error); }

const have = { llm: false, stt: false, tts: false };
const loaded = { llm: 0, stt: 0, tts: 0 };
const needs = () => (tab === "voice" ? ["llm", "stt", "tts"] : ["llm"]);
const SIZES = { llm: MODEL_BYTES, stt: STT_BYTES, tts: TTS_BYTES };
let setupBusy = false;

function refreshSetup() {
  const missing = needs().filter(k => !have[k]);
  $("setup").hidden = !missing.length;
  if (!missing.length) return;
  const bytes = missing.reduce((a, k) => a + SIZES[k], 0);
  const voice = tab === "voice";
  $("setupTitle").textContent = voice ? "Download the voice assistant to this device"
    : "Download MeiteiLon to this device";
  const low = navigator.deviceMemory && navigator.deviceMemory < 8;
  $("setupNote").textContent = `${(bytes / 1e9).toFixed(1)} GB, downloaded once and kept in this browser. `
    + (low ? "This device may not have enough memory; a computer with 8 GB or more works best." : "");
  $("setupGo").disabled = setupBusy;
  $("setupGo").textContent = setupBusy ? "Downloading…" : "Download";
}

function progress() {
  const keys = needs().filter(k => setupBusy || !have[k]);
  const total = keys.reduce((a, k) => a + SIZES[k], 0);
  const got = keys.reduce((a, k) => a + (have[k] ? SIZES[k] : Math.min(loaded[k], SIZES[k])), 0);
  const bar = document.querySelector("#setup .bar");
  bar.hidden = false;
  bar.querySelector("i").style.width = `${Math.round(100 * got / total)}%`;
  status(`Downloading… ${MB(got)} of ${MB(total)} MB`);
}

async function setup() {
  if (setupBusy) return;
  setupBusy = true; refreshSetup();
  try {
    const jobs = [];
    if (!have.llm) jobs.push(loadBrain());
    if (tab === "voice") { if (!have.stt) jobs.push(stt.load()); if (!have.tts) jobs.push(tts.load()); }
    await Promise.all(jobs);
    status("Ready. Everything now runs on this device.");
  } catch (e) {
    status(`The download stopped (${e.message || e}). Check the connection and try again.`, true);
  } finally {
    setupBusy = false;
    document.querySelector("#setup .bar").hidden = true;
    refreshSetup();
  }
}
$("setupGo").onclick = setup;

async function loadBrain() {
  await brain.load((got, total) => { loaded.llm = got; progress(); });
  have.llm = true;
}

// ---------------------------------------------------------------- workers: speech in and out
function workerClient(url, name, onProgressBytes) {
  let worker, ready = null, next = 1;
  const jobs = new Map();
  const start = () => {
    worker = new Worker(new URL(url, import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.type === "progress" && data.phase === "download") { onProgressBytes(data.loaded); return; }
      if (data.type === "progress" && data.phase === "init") { status(`Starting ${name}…`); return; }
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
  };
  let cachedCb = null;
  start();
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

const stt = workerClient("./stt/worker.js", "speech recognition", n => { loaded.stt = n; progress(); });
const tts = workerClient("./tts/worker.js", "the voice", n => { loaded.tts = n; progress(); });
const sttLoad = stt.load, ttsLoad = tts.load;
stt.load = () => sttLoad().then(() => { have.stt = true; });
tts.load = () => ttsLoad().then(() => { have.tts = true; });

// Start whatever this browser already keeps, so nothing is downloaded without asking.
(async () => {
  const [l, s, t] = await Promise.all([brain.cached(), stt.cached(), tts.cached()]);
  const quiet = [];
  if (l) quiet.push(loadBrain());
  if (s) quiet.push(stt.load());
  if (t) quiet.push(tts.load());
  refreshSetup();
  if (quiet.length) {
    status("Starting MeiteiLon from this device…");
    try { await Promise.all(quiet); status("Ready. Everything runs on this device."); }
    catch (e) { status(`Could not start: ${e.message || e}`, true); }
    refreshSetup();
  }
})();

// ---------------------------------------------------------------- tabs
document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
  tab = b.dataset.tab;
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  for (const id of ["chat", "translate", "voice"]) $(id).hidden = id !== tab;
  refreshSetup();
});

async function needModel(keys = ["llm"]) {
  if (keys.every(k => have[k])) return true;
  if (!setupBusy) {
    $("setup").scrollIntoView({ block: "nearest", behavior: "smooth" });
    status(keys.length > 1 ? "Download the voice assistant first (once)." : "Download MeiteiLon first (once).");
    return false;
  }
  status("Still downloading…");
  return false;
}

// ---------------------------------------------------------------- Meitei Mayek keyboard
function buildKeypad(pad, target, numbers = false) {
  pad.replaceChildren();
  const letters = Array.from({ length: 45 }, (_, i) => String.fromCodePoint(0xabc0 + i)).filter(c => c !== "꯫").concat("꯭");
  const chars = numbers ? Array.from("꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹!?.,()-:") : letters;
  for (const s of [...chars, numbers ? "ABC" : "123", "꯫", "Space", "⌫", "Done"]) {
    const b = document.createElement("button");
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
document.querySelectorAll("[data-keys]").forEach(btn => btn.onclick = () => {
  const target = $(btn.dataset.keys), pad = document.querySelector(`.keypad[data-for="${btn.dataset.keys}"]`);
  if (!pad.children.length) buildKeypad(pad, target);
  pad.hidden = !pad.hidden;
  target.inputMode = pad.hidden ? "text" : "none";
  target.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- chat
const history = [];         // {role, content}: answers only, never the working
let chatAbort = null;
const log = $("log");

function bubble(cls, text = "") {
  log.querySelector(".empty")?.remove();
  const d = document.createElement("div");
  d.className = "msg " + cls;
  d.textContent = text;
  log.append(d);
  log.scrollTop = log.scrollHeight;
  return d;
}
function renderAnswer(el, text) {
  // **bold** for the final answer of a maths problem; everything else is plain text
  el.replaceChildren();
  text.split(/(\*\*[^*]+\*\*)/).forEach(part => {
    if (part.startsWith("**") && part.endsWith("**")) { const b = document.createElement("b"); b.textContent = part.slice(2, -2); el.append(b); }
    else el.append(part);
  });
}

async function sendChat(text, think) {
  text = text.trim();
  if (!text || chatAbort || !(await needModel())) return;
  $("chatInput").value = ""; autosize();
  bubble("user", text);
  let work = null;
  if (think) {
    work = document.createElement("details");
    work.className = "work"; work.open = true;
    work.innerHTML = "<summary>Working it out…</summary><div></div>";
    log.append(work);
  }
  const out = bubble("bot typing");
  const msgs = think ? [] : history.slice(-2);       // a small model follows best with little context
  msgs.push({ role: "user", content: think ? `${text}\n\n${BOXED_INSTR}` : text });
  chatAbort = new AbortController();
  $("chatSend").classList.add("stop"); $("chatSend").innerHTML = "&#x25A0;"; $("chatSend").setAttribute("aria-label", "Stop");
  let answer = "";
  try {
    for await (const [reasoning, a] of brain.stream(msgs, { think, maxTokens: think ? 700 : 400, signal: chatAbort.signal })) {
      if (work) {
        work.querySelector("div").textContent = reasoning;
        if (a) { work.querySelector("summary").textContent = "Worked solution"; work.open = false; }
      }
      answer = a;
      renderAnswer(out, tidy(a));
      log.scrollTop = log.scrollHeight;
    }
  } catch (e) {
    if (e?.name !== "AbortError") status(`Something went wrong: ${e.message || e}`, true);
  } finally {
    out.classList.remove("typing");
    if (work) { work.querySelector("summary").textContent = "Worked solution"; work.open = false; }
    if (!answer) out.textContent = "…";
    if (!think && answer) history.push({ role: "user", content: text }, { role: "assistant", content: answer });
    chatAbort = null;
    $("chatSend").classList.remove("stop"); $("chatSend").innerHTML = "&#x2191;"; $("chatSend").setAttribute("aria-label", "Send");
  }
}

const autosize = () => { const t = $("chatInput"); t.style.height = "auto"; t.style.height = Math.min(160, t.scrollHeight) + "px"; };
$("chatInput").addEventListener("input", autosize);
$("chatInput").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatForm").requestSubmit(); } });
$("chatForm").onsubmit = e => { e.preventDefault(); if (chatAbort) chatAbort.abort(); else sendChat($("chatInput").value, $("think").checked); };
$("newChat").onclick = () => {
  chatAbort?.abort(); history.length = 0;
  log.innerHTML = '<div class="empty"><p class="big">ꯃꯤꯇꯩꯂꯣꯟ</p><p>Ask anything in Meitei Mayek, or pick an example.</p></div>';
};

const CHAT_EXAMPLES = [
  ["ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "Why is education important?", false],
  ["ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", "Why is family important?", false],
  ["ꯑꯩꯈꯣꯏꯒꯤ ꯂꯣꯟ ꯑꯁꯤ ꯀꯌꯥꯝ ꯃꯔꯨ ꯑꯣꯏꯕꯒꯦ?", "How important is our language?", false],
  ["ꯂꯦꯄꯇꯣꯞ ꯑꯃꯒꯤ ꯃꯃꯜ ꯑꯁꯤ ꯗꯣꯂꯔ 1000ꯅꯤ꯫ ꯀꯔꯤꯒꯨꯝꯕ ꯅꯍꯥꯛꯅ ꯆꯥꯗ 20ꯒꯤ ꯔꯤꯀꯥꯎꯟ꯭ꯇ ꯑꯃ ꯐꯪꯂꯕꯗꯤ, ꯅꯍꯥꯛꯅ ꯀꯌꯥꯝ ꯄꯤꯒꯗꯒꯦ?",
    "Maths: a $1000 laptop with 20% off", true],
];
for (const [q, en, think] of CHAT_EXAMPLES) {
  const b = document.createElement("button");
  b.className = "chip"; b.type = "button"; b.textContent = en; b.title = q;
  b.onclick = () => { $("think").checked = think; sendChat(q, think); };
  $("chatExamples").append(b);
}

// ---------------------------------------------------------------- translate
let direction = "en2mni", mtAbort = null;
const LANG = { en: "English", mni: "Manipuri (Meetei Mayek)" };
document.querySelectorAll("#direction button").forEach(b => b.onclick = () => {
  direction = b.dataset.dir;
  document.querySelectorAll("#direction button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
});
async function translate() {
  const text = $("mtSrc").value.trim();
  if (!text || !(await needModel())) return;
  mtAbort?.abort();
  mtAbort = new AbortController();
  const [src, tgt] = direction === "en2mni" ? ["en", "mni"] : ["mni", "en"];
  const prompt = `Translate the following ${LANG[src]} text into ${LANG[tgt]}. Output only the translation.\n\n${text}`;
  $("mtGo").disabled = true; $("mtNote").textContent = "Translating…";
  try {
    for await (const [, a] of brain.stream([{ role: "user", content: prompt }], { maxTokens: 300, signal: mtAbort.signal })) {
      $("mtOut").textContent = a;
    }
    $("mtNote").textContent = "";
  } catch (e) {
    if (e?.name !== "AbortError") $("mtNote").textContent = `Something went wrong: ${e.message || e}`;
  } finally { $("mtGo").disabled = false; }
}
$("mtGo").onclick = translate;
$("mtCopy").onclick = () => navigator.clipboard?.writeText($("mtOut").textContent);
const MT_EXAMPLES = [
  ["Is he related to our Constitution?", "en2mni"],
  ["Please drink plenty of water when it is hot.", "en2mni"],
  ["ꯃꯍꯥꯛ ꯑꯁꯤ ꯀꯟꯁꯇꯤꯇ꯭ꯌꯨꯁꯟ ꯁꯦꯝꯕꯗ ꯑꯆꯧꯕ ꯊꯧꯗꯥꯡ ꯂꯧꯈꯤꯕ ꯁꯤꯕꯤꯜ ꯔꯥꯏꯠꯁ ꯑꯦꯛꯇꯤꯚꯤꯁꯠ ꯑꯃ ꯑꯣꯏꯔꯝꯃꯤ꯫", "mni2en"],
];
for (const [t, d] of MT_EXAMPLES) {
  const b = document.createElement("button");
  b.className = "chip"; b.type = "button"; b.textContent = t.length > 48 ? t.slice(0, 46) + "…" : t;
  b.onclick = () => { $("mtSrc").value = t; document.querySelector(`#direction [data-dir="${d}"]`).click(); translate(); };
  $("mtExamples").append(b);
}

// ---------------------------------------------------------------- voice
let voice = "F", rec = null, talking = false;
document.querySelectorAll("#voicePick button").forEach(b => b.onclick = () => {
  voice = b.dataset.voice;
  document.querySelectorAll("#voicePick button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
});
const step = (id, state) => { const el = $(id); el.classList.toggle("on", state === "on"); el.classList.toggle("done", state === "done"); };
const resetSteps = () => ["stepHear", "stepThink", "stepSpeak"].forEach(s => step(s, ""));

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
  talking = true; $("mic").disabled = true;
  resetSteps(); $("heard").textContent = "\u00a0"; $("reply").textContent = "\u00a0";
  try {
    step("stepHear", "on"); status("Listening…");
    const { text: heard } = await stt.call({ type: "transcribe", samples }, [samples.buffer]);
    step("stepHear", "done");
    if (!heard.trim()) { status("I couldn't hear any speech. Try again, a little closer to the microphone.", true); return; }
    $("heard").textContent = heard;
    step("stepThink", "on"); status("Thinking…");
    const done = [], spoken = [];
    let answer = "";
    const speak = s => {
      step("stepSpeak", "on");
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
      $("reply").textContent = done.length >= 2 ? done.join(" ") : a;
      if (done.length >= 2) break;
    }
    if (done.length < 2) {            // the reply ended (or hit the limit) before two full sentences
      const rest = sentences(answer).slice(done.length, 2).map(dropListMarker).filter(Boolean)
        .filter(s => /[꯫।.!?]$/u.test(s) || !done.length);
      rest.forEach(s => { done.push(s); speak(s); });
      $("reply").textContent = done.join(" ") || answer;
    }
    step("stepThink", "done");
    status("Speaking…");
    await Promise.all(spoken);
    await playQueue;
    step("stepSpeak", "done"); status("");
  } catch (e) {
    status(`Something went wrong: ${e.message || e}`, true);
  } finally {
    talking = false; $("mic").disabled = false;
  }
}

$("mic").onclick = async () => {
  unlockAudio();
  if (!(await needModel(["llm", "stt", "tts"]))) return;
  if (rec) {                               // second tap: stop and answer
    const r = rec; rec = null;
    $("mic").classList.remove("recording"); $("micHint").textContent = "Tap and ask a question in Manipuri. Tap again when you're done.";
    const blob = await r.stop();
    return talk(await toSamples(blob));
  }
  try {
    rec = await Recorder.start();
    $("mic").classList.add("recording"); $("micHint").textContent = "Listening… tap again when you're done.";
    status("");
  } catch (e) { rec = null; status(e.message || String(e), true); }
};

const VOICE_EXAMPLES = [["examples/1-Why_is_music_important.wav", "Why is music important?"],
  ["examples/2-Why_is_family_important.wav", "Why is family important?"]];
for (const [file, en] of VOICE_EXAMPLES) {
  const b = document.createElement("button");
  b.className = "chip"; b.type = "button"; b.innerHTML = `▶ ${en}<small>sample voice</small>`;
  b.onclick = async () => {
    unlockAudio();
    if (talking || !(await needModel(["llm", "stt", "tts"]))) return;
    const blob = await (await fetch(file)).blob();
    await play(await blob.arrayBuffer());          // hear the question first
    talk(await toSamples(blob));
  };
  $("voiceExamples").append(b);
}

refreshSetup();
