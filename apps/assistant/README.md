# MeiteiLon Assistant for Android

Ask anything in Manipuri, out loud or by typing, and hear the answer in a Manipuri voice. Answers come from
Google Gemini, with each person's own free Gemini key. Speech recognition and the voice run on the phone.

| | |
|---|---|
| Answers | Google Gemini (`gemini-3.8-flash`, then `gemini-3.5-flash-lite` when the first one's free daily answers run out), straight from the phone to the Gemini API. The phone sends only text: the question and up to the last 16 messages of the conversation |
| Key | Each person gets a free Gemini key from Google AI Studio; the app walks them through it in five steps. The key is kept in the phone's secure storage (Android Keystore), never backed up, and sent only to Google, in a request header |
| Speech recogniser | MeiteiLon STT, int8 ONNX, on the phone, with the character language model decoder |
| Voice | MeiteiLon TTS, four ONNX graphs, on the phone. Answers are read out sentence by sentence as they arrive |
| Also | Transcribe (speech to text) and Read Aloud (text to speech) work without internet |
| Keyboard | The app's Meitei Mayek keyboard by default, Manipuri typed in English letters one tap away, or the phone's own keyboard |
| Reports | **Report** under each answer sends the question, the answer and an optional note to the MeiteiLon feedback form, only when you tap Send ([deploy/feedback](../../deploy/feedback)). Gemini answers are never used for training |
| Privacy | [Privacy policy](https://chingkheinganba-meiteilon-ai.static.hf.space/assistant-privacy.html). No accounts, ads or analytics |

The speech models (1.4 GB) are downloaded once inside the app from pinned revisions on Hugging Face, and
each file is checked against its SHA-256 before it is used. Typing works without them.
Android builds are for 64-bit (arm64) phones, Android 7 or newer.

## Gemini keys

A free key has a small number of answers a day per Google account, which come back each day at midnight
Pacific time. With a free key, Google may use the questions to improve its products; turning on billing for
the key in Google AI Studio changes that. People in the European Economic Area, the UK and Switzerland need
billing turned on to use Gemini's API. The app tells people all of this in plain words before they start.

## Security

- The key is stored with `expo-secure-store` (encrypted with a key in the Android Keystore), never written
  to logs, URLs or reports, and removed from the clipboard after it is pasted. Anything that looks like a
  key is hidden in error messages and reports.
- No backups and no transfer to a new phone (`allowBackup="false"` and data extraction rules that exclude
  everything), so the key can't be copied off the phone that way.
- HTTPS only (`usesCleartextTraffic="false"`). The app only opens fixed web addresses.
- Gemini's answers are shown as plain text: no web views, links or markup.
- Only the launcher screen can be started by other apps. Permissions: internet, microphone, vibration.
- Release builds are signed with the upload key, never Android's public debug key (anyone could sign an
  "update" with that and read the saved key).

Every build checks the app's manifest (backups, plain HTTP, debuggable, permissions, exported components),
looks for anything like a Google API key inside the app, runs `npm audit` on what ships, and checks that the
native libraries are 16 KB aligned, as Google Play requires.

## Builds

GitHub Actions builds the app on every change to `apps/assistant` (workflow **MeiteiLon Assistant**):

- **MeiteiLon-Assistant.apk**: installs directly on a phone.
- **MeiteiLon-Assistant.aab**: the bundle for Google Play.

Both are signed with the upload key from the repository secrets `UPLOAD_KEYSTORE_BASE64` (the upload
keystore, base64) and `UPLOAD_KEYSTORE_PASSWORD`. Without them the app is still built and checked, but
nothing is published. The version code is the workflow run number, so every build is newer than the last.

With Play App Signing, Google Play re-signs the app with its own key, so a phone with the APK installed
must uninstall it before installing from Google Play.

## Build from source

```bash
cd apps/assistant
npm ci
npx expo run:android
```

`npx expo prebuild` writes the `android/` project from `app.json`, `app.config.js` and `plugins/`; it is
not kept in git.
