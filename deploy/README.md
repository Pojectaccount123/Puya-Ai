# Deploy

| Folder | What it is | Where it runs |
|---|---|---|
| `web/` | The public web app: chat, translation and voice, all three models running in the visitor's browser (MeiteiLon-2B Q4_K_M on wllama, MeiteiLon STT and TTS on ONNX Runtime Web). | Hugging Face static Space [Chingkheinganba/meiteilon-ai](https://huggingface.co/spaces/Chingkheinganba/meiteilon-ai), free |
| `server/` | The same app as a server: MeiteiLon-2B Q8_0 on llama.cpp, STT and TTS on ONNX Runtime, Gradio UI, in one Docker image. Visitors' devices do no work. | Any machine with Docker (`docker build -t meiteilon server && docker run -p 7860:7860 meiteilon`), or a Hugging Face Docker Space (needs a PRO account) |

`web/` is static: upload the folder as it is. `stt/` and `tts/` are the browser code of MeiteiLon STT
and MeiteiLon TTS; `wllama/` is wllama 4.1.0 (MIT) with the debug name section removed from the
WebAssembly binary. The example questions are synthetic speech made with MeiteiLon TTS.
