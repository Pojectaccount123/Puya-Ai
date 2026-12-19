"""MeiteiLon voice assistant in the browser.

    python -m voice.app            # then open http://127.0.0.1:7860

Speak into the microphone (or type), and MeiteiLon answers in Meitei Mayek, out loud.
Everything runs on this computer.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

FONT = Path(__file__).resolve().parents[1] / "media" / "fonts" / "NotoSansMeeteiMayek.ttf"
CSS = """
@font-face { font-family: 'Noto Sans Meetei Mayek'; src: url('/gradio_api/file=%s'); }
.mayek textarea { font-family: 'Noto Sans Meetei Mayek', 'Inter', sans-serif !important; font-size: 1.25rem !important;
                  line-height: 1.7 !important; }
#title { text-align: center; margin-bottom: 0; }
#sub { text-align: center; color: #6e6e73; margin-top: 4px; }
""" % FONT


def build(bot):
    import gradio as gr

    def run(audio, text, voice):
        bot.voice = voice
        if audio is not None and (text or "").strip() == "":
            sr, wav = audio
            if np.issubdtype(wav.dtype, np.integer):      # the browser sends 16-bit PCM
                wav = wav.astype(np.float32) / np.iinfo(wav.dtype).max
            wav = wav.astype(np.float32)
            turn = bot.respond(wav, sr)
        elif (text or "").strip():
            turn = bot.respond(text=text.strip())
        else:
            return "", "", None
        pcm = (np.clip(turn.audio, -1, 1) * 32767).astype(np.int16)
        speech = (turn.sample_rate, pcm) if pcm.size else None
        return turn.transcript, turn.reply, speech

    with gr.Blocks(title="MeiteiLon") as demo:
        gr.Markdown("# MeiteiLon", elem_id="title")
        gr.Markdown("Speak or type in Manipuri. MeiteiLon answers in Meitei Mayek, out loud.", elem_id="sub")
        with gr.Row():
            with gr.Column():
                mic = gr.Audio(sources=["microphone", "upload"], type="numpy", label="Your question")
                text = gr.Textbox(label="…or type it", elem_classes="mayek", lines=2)
                voice = gr.Radio(["F", "M"], value="F", label="Voice")
                go = gr.Button("Ask", variant="primary")
            with gr.Column():
                heard = gr.Textbox(label="You said", elem_classes="mayek", interactive=False)
                reply = gr.Textbox(label="MeiteiLon", elem_classes="mayek", lines=6, interactive=False)
                speech = gr.Audio(label="Spoken answer", autoplay=True, interactive=False)
        go.click(run, [mic, text, voice], [heard, reply, speech])
        mic.stop_recording(run, [mic, text, voice], [heard, reply, speech])
    return demo


def main():
    from .assistant import Assistant
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=7860)
    ap.add_argument("--share", action="store_true", help="also make a temporary public link")
    ap.add_argument("--threads", type=int)
    a = ap.parse_args()
    bot = Assistant(threads=a.threads)
    import gradio as gr
    build(bot).queue().launch(server_port=a.port, share=a.share, allowed_paths=[str(FONT.parent)],
                              css=CSS, theme=gr.themes.Soft())


if __name__ == "__main__":
    main()
