---
title: MeiteiLon AI
emoji: 💬
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
short_description: Chat, translate and talk in Manipuri (Meitei Mayek)
models:
  - Chingkheinganba/meiteilon-2b-gguf
  - Chingkheinganba/meiteilon-stt
  - Chingkheinganba/meiteilon-tts-web
---

# MeiteiLon AI

Chat, translate and talk with **MeiteiLon-2B**, an open-weights language model for Manipuri written in
Meitei Mayek.

- **Chat**: ask anything in Meitei Mayek. Tick *Step-by-step* for maths.
- **Translate**: English ↔ Meitei Mayek.
- **Voice**: ask out loud; MeiteiLon writes down what it heard, answers, and speaks the answer.

Everything runs on this Space's CPU: MeiteiLon-2B through llama.cpp (Q8_0 GGUF), speech recognition
(MeiteiLon STT, int8 ONNX) and speech synthesis (MeiteiLon TTS, ONNX) through ONNX Runtime. The same
model files run offline in the MeiteiLon phone app. Nothing you type or say is stored.

MeiteiLon-2B is a small model: it can be wrong, especially about facts, names and dates. Speech can be
misheard.

Licences: the model weights are CC BY-NC-SA 4.0 (see the model cards). The app code, including the
decoding code of MeiteiLon STT and the text frontend of MeiteiLon TTS, is MIT. The Noto Sans Meetei
Mayek font is under the SIL Open Font License (`static/OFL.txt`). The sample questions in `examples/`
are synthetic speech made with MeiteiLon TTS.
