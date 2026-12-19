"""MeiteiLon: chat, translate and talk with MeiteiLon-2B in Meitei Mayek.

Everything runs on the CPU of this machine: the LLM through llama.cpp, speech recognition and speech
synthesis through ONNX Runtime. Nothing typed or recorded is stored.
"""
import os

os.environ.setdefault("GRADIO_ANALYTICS_ENABLED", "False")

import re  # noqa: E402
import time  # noqa: E402
from pathlib import Path  # noqa: E402

import gradio as gr  # noqa: E402
import numpy as np  # noqa: E402

from engine import LIST_MARKER, SENTENCE_END, Brain, Ears, Mouth, first_sentences  # noqa: E402

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
EXAMPLE_AUDIO = ROOT / "examples"

brain, ears, mouth = Brain(), Ears(), Mouth()
SPOKEN = int(os.environ.get("VOICE_SENTENCES", "1"))     # sentences spoken per reply (each takes ~3x its length on 2 vCPUs)

BOXED_INSTR = "ꯑꯔꯣꯏꯕ ꯄꯥꯎꯈꯨꯝ \\boxed{} ꯃꯅꯨꯡꯗ ꯏꯕꯤꯌꯨ꯫"   # "Write the final answer inside \boxed{}."
LANG = {"English": "English", "Meitei Mayek": "Manipuri (Meetei Mayek)"}
DIRECTIONS = ["English → Meitei Mayek", "Meitei Mayek → English"]

CHAT_EXAMPLES = [
    ["ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", False],            # Why is education important?
    ["ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?", False],                       # Why is family important?
    ["ꯑꯩꯈꯣꯏꯒꯤ ꯂꯣꯟ ꯑꯁꯤ ꯀꯌꯥꯝ ꯃꯔꯨ ꯑꯣꯏꯕꯒꯦ?", False],                          # How important is our language?
    ["ꯂꯦꯄꯇꯣꯞ ꯑꯃꯒꯤ ꯃꯃꯜ ꯑꯁꯤ ꯗꯣꯂꯔ 1000ꯅꯤ꯫ ꯀꯔꯤꯒꯨꯝꯕ ꯅꯍꯥꯛꯅ ꯆꯥꯗ 20ꯒꯤ ꯔꯤꯀꯥꯎꯟ꯭ꯇ ꯑꯃ ꯐꯪꯂꯕꯗꯤ, "
     "ꯅꯍꯥꯛꯅ ꯀꯌꯥꯝ ꯄꯤꯒꯗꯒꯦ?", True],                                           # a laptop costs $1000, 20% off
]
CHAT_LABELS = ["Why is education important?", "Why is family important?",
               "How important is our language?", "Maths: a laptop with 20% off"]
MT_EXAMPLES = [
    ["Is he related to our Constitution?", DIRECTIONS[0]],
    ["Please drink plenty of water when it is hot.", DIRECTIONS[0]],
    ["ꯃꯍꯥꯛ ꯑꯁꯤ ꯀꯟꯁꯇꯤꯇ꯭ꯌꯨꯁꯟ ꯁꯦꯝꯕꯗ ꯑꯆꯧꯕ ꯊꯧꯗꯥꯡ ꯂꯧꯈꯤꯕ ꯁꯤꯕꯤꯜ ꯔꯥꯏꯠꯁ ꯑꯦꯛꯇꯤꯚꯤꯁꯠ ꯑꯃ ꯑꯣꯏꯔꯝꯃꯤ꯫", DIRECTIONS[1]],
]


def text_of(content) -> str:
    """A chat message's text, whichever shape Gradio hands it over in."""
    if isinstance(content, str):
        return content
    if isinstance(content, dict):
        return content.get("text") or ""
    if isinstance(content, (list, tuple)):
        return " ".join(text_of(c) for c in content)
    return ""


MAYEK_DIGITS = str.maketrans("꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹", "0123456789")


def tidy(answer: str) -> str:
    """\\boxed{꯸꯰꯰} -> **꯸꯰꯰** (800)."""
    def boxed(m):
        v = m.group(1).strip()
        latin = v.translate(MAYEK_DIGITS)
        return f"**{v}**" + (f" ({latin})" if latin != v else "")
    return re.sub(r"\\boxed\{([^{}]*)\}", boxed, answer).strip()


# ---------------------------------------------------------------- chat
def chat(message, history, think):
    message = (message or "").strip()
    if not message:
        yield history, ""
        return
    msgs = []
    for i, m in enumerate(history):
        if m.get("metadata") or (i + 1 < len(history) and history[i + 1].get("metadata")):
            continue                                # maths turns (with their working) are not sent back
        if m["role"] == "assistant" and i > 0 and history[i - 1].get("metadata"):
            continue
        msgs.append({"role": m["role"], "content": text_of(m["content"])})
    # A small model follows best with little context: the last exchange, none for a maths problem.
    msgs = [] if think else msgs[-2:]
    prompt = f"{message}\n\n{BOXED_INSTR}" if think else message
    msgs.append({"role": "user", "content": prompt})
    history = history + [{"role": "user", "content": message}]
    if think:
        history = history + [{"role": "assistant", "content": "",
                              "metadata": {"title": "Working it out", "status": "pending"}}]
    history = history + [{"role": "assistant", "content": ""}]
    yield history, ""
    for reasoning, answer in brain.stream(msgs, think=think, max_tokens=700 if think else 400):
        if think:
            history[-2]["content"] = reasoning
            if answer:
                history[-2]["metadata"] = {"title": "Worked solution", "status": "done"}
        history[-1]["content"] = tidy(answer)
        yield history, ""
    if think:
        history[-2]["metadata"] = {"title": "Worked solution", "status": "done"}
        if not history[-1]["content"]:
            history[-1]["content"] = "…"
    yield history, ""


def use_example(text, think):
    return text, think


# ---------------------------------------------------------------- translate
def translate(text, direction):
    text = (text or "").strip()
    if not text:
        yield ""
        return
    src, tgt = [s.strip() for s in direction.split("→")]
    instr = f"Translate the following {LANG[src]} text into {LANG[tgt]}. Output only the translation."
    for _, answer in brain.stream([{"role": "user", "content": f"{instr}\n\n{text}"}], max_tokens=300):
        yield answer


def swap(direction, src, out):
    return DIRECTIONS[1 - DIRECTIONS.index(direction)], out, src


# ---------------------------------------------------------------- voice
QUESTION_END = ("ꯅꯣ", "ꯒꯦ", "ꯔꯥ", "ꯀꯔꯤ", "ꯀꯅꯥ", "ꯀꯗꯥꯏ")


def as_question(heard: str) -> str:
    """The recogniser writes no punctuation; a question mark where the words end like a question helps the model."""
    if heard and heard[-1] not in "꯫?!.":
        heard += "?" if heard.split()[-1].endswith(QUESTION_END) else "꯫"
    return heard


def talk(audio, voice):
    """Speech in, speech out. Each sentence is spoken as soon as it is written, up to SPOKEN sentences."""
    if audio is None:
        raise gr.Error("Record or upload a question first.")
    sr, wav = audio
    t0 = time.perf_counter()
    heard = ears(wav, sr)
    log = lambda what: print(f"[talk] {what} at {time.perf_counter() - t0:.1f} s", flush=True)  # timings only
    log("heard")
    if not heard:
        raise gr.Error("I couldn't hear any speech. Please try again, a little closer to the microphone.")
    yield heard, "", gr.skip()
    speaker = "F" if voice.startswith("Female") else "M"
    done, answer = [], ""

    def speak(sentence):
        log(f"sentence {len(done)} written")
        for wave in mouth.sentences(sentence, speaker):
            log(f"spoke {len(wave) / mouth.rate:.1f} s of audio")
            yield heard, " ".join(done), (mouth.rate, (np.clip(wave, -1, 1) * 32767).astype(np.int16))

    stream = brain.stream([{"role": "user", "content": as_question(heard)}], max_tokens=160)
    for _, answer in stream:
        complete = [p for p in SENTENCE_END.split(answer) if p][:-1]
        while len(done) < min(len(complete), SPOKEN):
            sentence = LIST_MARKER.sub("", complete[len(done)]).strip()
            done.append(sentence)
            if sentence:
                yield from speak(sentence)
        if len(done) >= SPOKEN:
            stream.close()
            break
        yield heard, " ".join(done + complete[len(done):] + [SENTENCE_END.split(answer)[-1]]).strip(), gr.skip()
    else:
        rest = first_sentences(answer, SPOKEN)
        for sentence in done:
            rest = rest[len(sentence):].strip() if rest.startswith(sentence) else rest
        if rest and len(done) < SPOKEN:
            done.append(rest)
            yield from speak(rest)
    yield heard, " ".join(done), gr.skip()


# ---------------------------------------------------------------- page
CSS = f"""
@font-face {{ font-family: "Noto Sans Meetei Mayek"; src: url("/gradio_api/file={STATIC / 'mayek.ttf'}"); }}
:root, .gradio-container {{ --mayek: "Noto Sans Meetei Mayek"; }}
.gradio-container {{ max-width: 980px !important; margin: 0 auto; }}
textarea, input, .message, .prose, .mayek, label, button, .example {{
  font-family: var(--font), "Noto Sans Meetei Mayek", sans-serif !important; }}
#brand {{ display: flex; align-items: center; gap: 18px; margin: 18px 0 2px; }}
#brand img {{ height: 52px; }}
#tagline {{ color: var(--body-text-color-subdued); font-size: 15px; margin: 0 0 6px; }}
#heard textarea, #reply textarea, #mt-out textarea {{ font-size: 18px !important; line-height: 1.55 !important; }}
.message {{ font-size: 17px !important; line-height: 1.6 !important; }}
#fine {{ color: var(--body-text-color-subdued); font-size: 13px; line-height: 1.5; margin-top: 10px; }}
footer {{ display: none !important; }}
"""

THEME = gr.themes.Base(
    primary_hue=gr.themes.Color(c50="#fbeaea", c100="#f5cfd0", c200="#eba3a5", c300="#df7175", c400="#cf474c",
                                c500="#B4232A", c600="#9c1e24", c700="#80191e", c800="#651418", c900="#4d0f12",
                                c950="#33090c"),
    neutral_hue="stone", radius_size="md",
    font=[gr.themes.GoogleFont("Inter"), "Noto Sans Meetei Mayek", "system-ui", "sans-serif"],
).set(button_primary_background_fill="#B4232A", button_primary_background_fill_hover="#9c1e24")

with gr.Blocks(title="MeiteiLon: Meitei Mayek AI assistant") as demo:
    gr.HTML(f'<div id="brand"><img src="/gradio_api/file={STATIC / "meiteilon-logo.svg"}" alt="MeiteiLon AI"></div>'
            '<p id="tagline">Chat, translate and talk in Manipuri, written in Meitei Mayek. '
            'Powered by MeiteiLon-2B, an open-weights language model.</p>')

    with gr.Tabs():
        with gr.Tab("Chat"):
            bot = gr.Chatbot(height=460, show_label=False, layout="bubble", elem_classes="mayek",
                             placeholder="<b>Ask anything in Meitei Mayek</b><br>or pick an example below.")
            with gr.Row():
                box = gr.Textbox(placeholder="ꯃꯤꯇꯩ ꯃꯌꯦꯛꯇ ꯏꯌꯨ… (type in Meitei Mayek)", show_label=False,
                                 scale=8, autofocus=True, lines=1, max_lines=6, submit_btn=True)
            think = gr.Checkbox(label="Step-by-step (for maths)", value=False)
            gr.Examples(CHAT_EXAMPLES, [box, think], example_labels=CHAT_LABELS, label="Examples")
            clear = gr.Button("New chat", size="sm", variant="secondary")
            box.submit(chat, [box, bot, think], [bot, box], concurrency_id="cpu", concurrency_limit=1)
            clear.click(lambda: ([], ""), None, [bot, box], queue=False)

        with gr.Tab("Translate"):
            direction = gr.Radio(DIRECTIONS, value=DIRECTIONS[0], show_label=False)
            with gr.Row(equal_height=True):
                src = gr.Textbox(label="Text", lines=6, max_lines=12)
                out = gr.Textbox(label="Translation", lines=6, max_lines=12, elem_id="mt-out", interactive=False,
                                 buttons=["copy"])
            with gr.Row():
                go = gr.Button("Translate", variant="primary")
                flip = gr.Button("⇄ Swap", variant="secondary")
            gr.Examples(MT_EXAMPLES, [src, direction], label="Examples")
            go.click(translate, [src, direction], out, concurrency_id="cpu", concurrency_limit=1)
            src.submit(translate, [src, direction], out, concurrency_id="cpu", concurrency_limit=1)
            flip.click(swap, [direction, src, out], [direction, src, out], queue=False)

        with gr.Tab("Voice"):
            gr.Markdown("Ask a question out loud in Manipuri. MeiteiLon writes down what it heard, "
                        "thinks of an answer, and says it back. On this free CPU the spoken answer "
                        "takes about half a minute.")
            with gr.Row():
                with gr.Column(scale=5):
                    mic = gr.Audio(sources=["microphone", "upload"], type="numpy", label="Your question",
                                   waveform_options=gr.WaveformOptions(show_recording_waveform=True))
                    voice = gr.Radio(["Female voice", "Male voice"], value="Female voice", show_label=False)
                    ask = gr.Button("Ask", variant="primary")
                with gr.Column(scale=6):
                    heard = gr.Textbox(label="What I heard", lines=2, interactive=False, elem_id="heard")
                    reply = gr.Textbox(label="Reply", lines=4, interactive=False, elem_id="reply")
                    speech = gr.Audio(label="Spoken reply", streaming=True, autoplay=True, interactive=False)
            samples = sorted(EXAMPLE_AUDIO.glob("*.wav")) if EXAMPLE_AUDIO.is_dir() else []
            if samples:
                gr.Examples([[str(p)] for p in samples], [mic], label="Sample questions (synthetic voice)",
                            example_labels=[p.stem.split("-", 1)[-1].replace("_", " ") for p in samples])
            ask.click(talk, [mic, voice], [heard, reply, speech], concurrency_id="cpu", concurrency_limit=1)
            mic.stop_recording(talk, [mic, voice], [heard, reply, speech], concurrency_id="cpu", concurrency_limit=1)

    gr.HTML('<div id="fine">MeiteiLon-2B is a small model: it can be wrong, especially about facts, names and '
            'dates, so please check anything important. Speech can be misheard. Everything runs on this '
            'Space\'s CPU, one request at a time, so replies take a few seconds and spoken replies longer. '
            'Nothing you type or say is stored. '
            '<a href="https://huggingface.co/Chingkheinganba/meiteilon-2b-gguf">Model</a> · '
            '<a href="https://huggingface.co/Chingkheinganba/meiteilon-stt">Speech recognition</a> · '
            '<a href="https://huggingface.co/Chingkheinganba/meiteilon-tts-web">Speech synthesis</a> · '
            '<a href="https://github.com/chingkheinganba231005/Meitei-Mayek-LLM">Code</a></div>')

if __name__ == "__main__":
    demo.queue(max_size=24, default_concurrency_limit=1).launch(
        server_name="0.0.0.0", server_port=int(os.environ.get("PORT", "7860")), theme=THEME, css=CSS,
        allowed_paths=[str(STATIC), str(EXAMPLE_AUDIO)], favicon_path=str(STATIC / "favicon-32.png"),
        footer_links=[], ssr_mode=False)
