# MeiteiLon for iPhone and Android

The MeiteiLon app runs everything on the phone: MeiteiLon-2B for chat and translation, and the
speech recogniser and voice for the voice assistant. The models are downloaded once inside the app
(1.3 GB for chat, 2.6 GB with voice). After that no internet is needed, and your questions,
recordings and answers stay on the phone, unless you choose to share chat questions and 👍/👎 feedback
to help improve MeiteiLon (off unless you turn it on; see [deploy/feedback](../../deploy/feedback)).

| | |
|---|---|
| Language model | MeiteiLon-2B, Q4_K_M GGUF, on llama.cpp ([llama.rn](https://github.com/mybigday/llama.rn)); Metal GPU on iPhone, CPU on Android |
| Speech recogniser | MeiteiLon STT, int8 ONNX, on ONNX Runtime, with the character language model decoder |
| Voice | MeiteiLon TTS, four ONNX graphs on ONNX Runtime, 16 decoder steps |
| Keyboard | Meitei Mayek letters, or Manipuri typed in English letters with spelling suggestions above the keys ([Romanised Manipuri to Meitei Mayek](https://github.com/chingkheinganba231005/Romanised-Manipuri-to-Meitei.-Mayek), ranked by a 38,750-word list from `scripts/build_word_list.py`) |
| Voice tab | Assistant (spoken answers can be switched off), Speech to text, and Text to speech on their own |
| Feedback | 👍/👎 on chat answers and an optional better answer, sent only if you choose to share ([deploy/feedback](../../deploy/feedback)) |
| Native code | `modules/meiteilon-native`: ONNX Runtime sessions, microphone (16 kHz mono) and speaker, in Kotlin and Swift |
| Privacy | ONNX Runtime's usage telemetry is switched off on both platforms |

Phones with 6 GB of memory or more work best. Android builds are for arm64 phones.

## Get the app

GitHub Actions builds both apps on every change to `apps/mobile`
(workflow **Mobile app**). Open the latest run and download the files under **Artifacts**
(you need to be signed in to GitHub). They download as the app files themselves, with nothing to unzip.

- **Android:** download **MeiteiLon-android-arm64.apk** on the phone and open it
  (allow installing from this source). It needs a 64-bit phone, which is almost every Android phone since 2017.
- **iPhone:** **MeiteiLon-ios-unsigned.ipa** is unsigned. Sign it with your own Apple ID, for example with Sideloadly or AltStore,
  or build it from source in Xcode with your team selected. The App Store needs an Apple Developer account.

## Build from source

```bash
cd apps/mobile
npm ci
npx expo run:android        # or: npx expo run:ios   (needs Xcode on a Mac)
```

`npx expo prebuild` writes the `android/` and `ios/` projects from `app.json`; they are not kept in git.
On iOS, `pod install` downloads ONNX Runtime from Microsoft's NuGet package (157 MB, hash-checked)
into `modules/meiteilon-native/ios/vendor/`.

## Check the speech code without a phone

`scripts/check-speech.ts` runs the app's own speech code (ONNX shim, recogniser, voice) in Node with
onnxruntime-node in place of the native module, and checks the voice against onnxruntime-node used directly:

```bash
npm i --no-save onnxruntime-node esbuild
npx esbuild scripts/check-speech.ts --bundle --platform=node --format=esm --external:onnxruntime-node --outfile=/tmp/check.mjs
node /tmp/check.mjs <meiteilon-stt>/onnx <meiteilon-tts-web> assets/examples/1-Why_is_music_important.wav
```
