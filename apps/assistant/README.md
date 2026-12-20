# MeiteiLon Assistant for Android

Ask anything in Manipuri, out loud or by typing, and hear the answer in a Manipuri voice. Answers come from
Google Gemini. Speech recognition and the voice run on the phone.

| | |
|---|---|
| Answers | Google Gemini (`gemini-3.8-flash`) through Firebase AI Logic, Gemini Developer API. The phone sends only text: the question and up to the last 16 messages of the conversation |
| Protection | Firebase App Check with Play Integrity, so only the genuine app from Google Play can use the Firebase project. There is no API key in the app to steal |
| Speech recogniser | MeiteiLon STT, int8 ONNX, on the phone, with the character language model decoder |
| Voice | MeiteiLon TTS, four ONNX graphs, on the phone. Answers are read out sentence by sentence as they arrive |
| Also | Transcribe (speech to text) and Read aloud (text to speech) work offline |
| Keyboard | Meitei Mayek letters, or Manipuri typed in English letters |
| Reports | **Report** under each answer sends the question, the answer and an optional note to the MeiteiLon feedback form, only when you tap Send ([deploy/feedback](../../deploy/feedback)). Gemini answers are never used for training |
| Privacy | [Privacy policy](https://chingkheinganba-meiteilon-ai.static.hf.space/assistant-privacy.html). No accounts, ads or analytics |

The speech models (1.4 GB) are downloaded once inside the app. Typing works without them.
Android builds are for 64-bit (arm64) phones, Android 7 or newer.

## Firebase

`google-services.json` comes from the Firebase project (Project settings, Your apps, Android app
`ai.meiteilon.assistant`). It holds the project's identifiers, not a secret; App Check is what protects it.

In the Firebase console:

1. **AI Logic**: Gemini Developer API on. The project is on the Blaze plan, so answers use Gemini's paid
   service: Google doesn't use the questions and answers to improve its products.
2. **App Check**: the Android app registered with **Play Integrity**, with the SHA-256 of the
   **app signing key** from Play Console (Test and release, App integrity, App signing).
   Then **AI Logic** enforced.
3. **Test builds** (below) use the App Check debug provider: add the test key under App Check,
   Apps, the ⋮ menu, Manage debug tokens. Remove it when testing is over.

## Builds

GitHub Actions builds two versions on every change to `apps/assistant` (workflow **MeiteiLon Assistant**):

- **MeiteiLon-Assistant-test.apk**: installs directly on a phone for testing. Its name ends in "(test)"
  and it asks for the test key once, in Settings. It only works while that key is registered in Firebase.
- **MeiteiLon-Assistant.aab**: the bundle for Google Play, signed with the upload key. It needs the
  repository secrets `UPLOAD_KEYSTORE_BASE64` (the upload keystore, base64) and
  `UPLOAD_KEYSTORE_PASSWORD`. The version code is the workflow run number, so every bundle is newer than
  the last.

Each build checks that the native libraries are 16 KB aligned, as Google Play requires.

## Build from source

```bash
cd apps/assistant
npm ci
EXPO_PUBLIC_APP_VARIANT=test npx expo run:android
```

`npx expo prebuild` writes the `android/` project from `app.json` and `app.config.js`; it is not kept in git.
