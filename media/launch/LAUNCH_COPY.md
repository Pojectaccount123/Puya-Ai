# Launch copy

Thumbnails are 1280 x 720 (`thumbnail_llm.png`, `thumbnail_voice.png`). Rebuild them with
`node media/launch/render_thumbs.cjs`.

---

## Video 1: MeiteiLon LLM

**Title**

> MeiteiLon LLM: a 2B open-weights model for Meitei Mayek

Other options: "Ask AI in Meitei Mayek. It answers in Meitei Mayek." · "AI that can read our script: MeiteiLon LLM"

**Thumbnail:** `thumbnail_llm.png`

**Description**

```
MeiteiLon LLM is a 2B language model that reads and writes Meitei Mayek. Ask it a question in the
script and it answers in the script. It also translates between English and Manipuri, works through
school math problems step by step, and runs on your own computer with no internet.

Most language models have seen very little Meitei Mayek, and their vocabularies have no tokens for it,
so every letter gets broken into raw bytes. We started from Qwen3.5-2B, added 16,384 Meitei Mayek
tokens (a word goes from about 17 pieces to under 2), trained it on a large Meitei Mayek corpus, and
then taught it to follow instructions in Manipuri.

How it compares. Held-out test sets, and every model is scored by the same code on the same sentences:
- It predicts Meitei Mayek text better than the other open Manipuri language models we could run.
- Sorting text by topic (SIB-200): 0.65 for the base model and 0.50 for the chat model, against 0.16 and
  0.17 for the two other Manipuri models we tested. Always guessing the most common topic scores 0.25.
- Math: 24.6% of 1,142 GSM8K test problems, asked in Meitei Mayek.
- Translation tools built for that one job, such as IndicTrans2 and Sarvam-Translate, translate better
  than MeiteiLon does. MeiteiLon does conversation, translation and math in one model.

What you see in the video is real output from the model. Replies are greedy decoding, cut at sentence
ends and otherwise unedited. Typing, waiting and streaming speeds are illustrative. English lines are
IndicTrans2 translations.

It is a 2B model, so it can state wrong facts fluently. Check anything that matters. Most of its
instruction data was machine-translated, so its Manipuri can sound formal. If you read Meitei Mayek and
spot mistakes, please tell us: corrections from native speakers are the most useful thing you can send.

Model:    https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-sft
Base:     https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-cpt
Code, benchmark and data recipe: https://github.com/chingkheinganba231005/Meitei-Mayek-LLM

Weights are CC BY-NC-SA 4.0, because part of the training data is licensed for non-commercial use.
Code is Apache-2.0.

0:00 Chat
0:16 Translation
0:29 Math and everyday questions
0:45 Offline, and why other models struggle
1:04 Results and architecture

Built on the work of others: Qwen3.5 (Alibaba Qwen team); IndicCorp, IndicVoices, IN22, BPCC, Sangraha and
IndicTrans2 (AI4Bharat); FLORES+ and SIB-200; SMOL (Google); FineWeb-2, HPLT and MADLAD-400; the Manipuri
Wikipedia and Wiktionary communities; MWirelabs; joyson117; ManipuriGPT (nanskong); Alpaca-Meiteilon
(saillab); GSM8K (OpenAI). The soundtrack is synthesised from code in the repository.

#Manipuri #MeiteiMayek #Meiteilon #LLM #OpenWeights
```

**Tags:** Manipuri, Meiteilon, Meitei Mayek, Meetei Mayek, Manipuri AI, language model, LLM, open weights,
low-resource languages, Manipur, Northeast India

---

## Video 2: the voice assistant

**Title**

> The first open Manipuri voice assistant | MeiteiLon

Other options: "Talk to AI in Manipuri: MeiteiLon voice assistant" · "The first open Meitei Mayek voice assistant"

**Thumbnail:** `thumbnail_voice.png`

**Description**

```
Speak Manipuri, hear Manipuri back. MeiteiLon voice is three open models on one computer: MeiteiLon STT
writes down what you say in Meitei Mayek, MeiteiLon-2B writes the answer, and MeiteiLon TTS reads it out
loud. It is Meitei Mayek the whole way through, with no romanisation and no Bengali script in between.

To our knowledge, as of December 2026, this is the first open voice assistant that listens and speaks
Manipuri in Meitei Mayek. If you know of an earlier one, please tell us and we will correct this.

No internet needed. Everything runs on your own computer, so what you say stays there, and it keeps
working when the network doesn't. The models download once, about 6 GB. After that we ran the whole
thing with the network switched off, and it answered the same.

About the demo. The questions are real recordings from the IndicVoices dataset (CC BY 4.0). The
transcripts, the replies and the spoken answers are unedited outputs of the three models, and the reply
is limited to two sentences. On a 4-core laptop CPU each answer took 67 to 84 seconds, and we cut the
waiting in the video. A GPU makes it feel live. English lines are IndicTrans2 translations.

Try it yourself:
  pip install -r voice/requirements.txt
  python -m voice.app

Code and instructions: https://github.com/chingkheinganba231005/Meitei-Mayek-LLM
MeiteiLon-2B:  https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-sft
MeiteiLon STT: https://huggingface.co/Chingkheinganba/meiteilon-stt
MeiteiLon TTS: https://huggingface.co/Chingkheinganba/meiteilon-tts-web
Licences are on each model's page. MeiteiLon-2B is CC BY-NC-SA 4.0.

It is a young system and it makes mistakes. If you speak Manipuri and hear something wrong, tell us.

0:00 Ask a question, hear the answer
0:30 A second question
1:06 Three models, one conversation
1:13 No internet needed

The soundtrack is synthesised from code in the repository.

#Manipuri #MeiteiMayek #Meiteilon #VoiceAssistant #OpenWeights
```

**Tags:** Manipuri, Meiteilon, Meitei Mayek, Manipuri voice assistant, Manipuri speech recognition,
Manipuri text to speech, voice assistant, speech to text, open weights, low-resource languages, Manipur,
Northeast India
