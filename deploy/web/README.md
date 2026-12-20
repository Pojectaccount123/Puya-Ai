---
title: MeiteiLon AI
emoji: 💬
colorFrom: red
colorTo: gray
sdk: static
pinned: false
short_description: Chat, translate and talk in Manipuri, on your device
custom_headers:
  cross-origin-embedder-policy: require-corp
  cross-origin-opener-policy: same-origin
  cross-origin-resource-policy: cross-origin
models:
  - Chingkheinganba/meiteilon-2b-gguf
  - Chingkheinganba/meiteilon-stt
  - Chingkheinganba/meiteilon-tts-web
---

# MeiteiLon AI

Chat, translate and talk with **MeiteiLon-2B**, an open-weights language model for Manipuri written in
Meitei Mayek.

- **Chat**: ask anything in Meitei Mayek. Turn on *Step by step* for maths.
- **Translate**: English ↔ Meitei Mayek.
- **Voice**: ask out loud; MeiteiLon writes down what it heard, answers, and speaks the answer.

Everything runs in your browser, on your own device: MeiteiLon-2B (Q4_K_M GGUF) on llama.cpp compiled
to WebAssembly ([wllama](https://github.com/ngxson/wllama)), speech recognition (MeiteiLon STT) and
speech synthesis (MeiteiLon TTS) on ONNX Runtime Web. Nothing you type or say is sent anywhere, unless you
choose to share chat questions and 👍/👎 feedback to help improve MeiteiLon (off unless you turn it on). The
models download once (1.3 GB for chat, 1.4 GB more for voice) and stay in the browser for next time. A recent Chrome or Edge on a computer with 8 GB of memory or more works best; WebGPU makes it
faster where available.

MeiteiLon-2B is a small model: it can be wrong, especially about facts, names and dates. Speech can be
misheard.

Licences: model weights CC BY-NC-SA 4.0 (see the model cards). App code MIT, including the browser code
of MeiteiLon STT and MeiteiLon TTS. wllama: MIT (`wllama/LICENCE`). Noto Sans Meetei Mayek: SIL Open
Font License (`OFL.txt`). The sample questions in `examples/` are synthetic speech made with MeiteiLon TTS.
