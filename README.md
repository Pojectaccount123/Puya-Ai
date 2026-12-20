<div align="center">

# MeiteiLon LLM

**A 2B open-weights language model for Meitei Mayek · ꯃꯩꯇꯩ ꯃꯌꯦꯛ**

[Try it in your browser](https://huggingface.co/spaces/Chingkheinganba/meiteilon-ai) ·
[Phone app](apps/mobile) ·
[Model](https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-sft) ·
[Voice assistant](#voice-assistant) ·
[Results](#results) ·
[How it was built](#how-it-was-built) ·
[Technical details](docs/DETAILS.md)

</div>

MeiteiLon reads and writes Manipuri in its own script. Ask it something in Meitei Mayek and it
answers in Meitei Mayek. Give it English and it translates; give it a word problem and it works
through it step by step. It runs on your own computer, with no internet connection and no account.

<p align="center"><img src="docs/figures/architecture.png" alt="MeiteiLon-2B: vocabulary extension, the hybrid decoder and the three training stages" width="100%"></p>

<sub>**Figure 1.** (a) 16,384 Meitei Mayek tokens are added to Qwen3.5's vocabulary; a sentence that took 51
byte-level tokens takes 4, and each new embedding row starts as the mean of the byte pieces it replaces.
(b) The decoder: 24 layers in six repeats of three Gated DeltaNet (linear attention) layers and one gated
full-attention layer, with input and output embeddings shared. (c) Training: the new rows alone, then all
weights on 200 M tokens, then instruction tuning on 88 K examples.</sub>

## Why

Most language models were not built with Meitei Mayek in mind. Their vocabularies have no Meitei
Mayek tokens, so every letter falls apart into raw bytes, about 17 pieces for a single word, and
they have read very little text in the script. MeiteiLon starts from a strong open model,
Qwen3.5-2B, and rebuilds it around the script: its own vocabulary, a large Meitei Mayek corpus,
and instruction tuning in Manipuri.

## Highlights

- **The strongest open Meitei Mayek LLM we tested.** It predicts held-out Meitei Mayek text better
  than any other Manipuri LLM we could run, and understands it far better when sorting text by
  topic ([results](#results)).
- **A vocabulary made for the script.** 16,384 Meitei Mayek tokens bring a word from 17.4 pieces
  down to 1.7. Ten times less to read and write, and English, code and other languages tokenize
  exactly as before.
- **409 million characters of Meitei Mayek.** Text written in Meitei Mayek, plus 395 million
  characters converted from Bengali-script Manipuri by a transliterator that follows professional
  spelling.
- **One model, several jobs.** Conversation, English ↔ Manipuri translation, topic
  classification and step-by-step math, in one set of weights.
- **Talk to it.** With [MeiteiLon STT](https://github.com/chingkheinganba231005/Meiteilon-STT) and
  [MeiteiLon TTS](https://github.com/chingkheinganba231005/Manipuri-TTS) it becomes a voice
  assistant that listens and speaks Manipuri, in Meitei Mayek from end to end.
- **Open.** Weights, training code, data recipe and benchmark.

## Quick start

```bash
pip install "transformers>=5.27" torch accelerate
```

```python
from transformers import AutoModelForCausalLM, AutoTokenizer

repo = "Chingkheinganba/qwen3.5-2b-mayek16k-sft"
tok = AutoTokenizer.from_pretrained(repo)
model = AutoModelForCausalLM.from_pretrained(repo, dtype="bfloat16", device_map="auto")

question = "ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?"   # "Why is education important?"
messages = [{"role": "user", "content": question}]
prompt = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)
ids = tok(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
out = model.generate(**ids, max_new_tokens=200, do_sample=False, repetition_penalty=1.1)
print(tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True))
```

* **Translation:** ask in plain words, for example
  `Translate the following English text into Manipuri (Meetei Mayek). Output only the translation.`
  followed by the text.
* **Math:** use `enable_thinking=True`; the model reasons step by step and puts the final answer in
  `\boxed{}`.
* **Spelling:** block the token ids in [`tokenizer/misspelt_tokens.json`](tokenizer/misspelt_tokens.json)
  (`bad_words_ids=[[t] for t in ids]` in `generate`, `logit_bias` in llama.cpp). They spell words with a
  full consonant where a lonsum letter belongs, or ꯌ for ꯏ.
* **Hardware:** 3.8 GB of weights in bf16. On a 4-core laptop CPU it writes about 6 tokens a
  second; any recent GPU makes it instant. On a GPU, `pip install flash-linear-attention causal-conv1d`
  speeds up the model's linear-attention layers.

## Voice assistant

Speak Manipuri, hear Manipuri back. Three models, all running on your machine:

```
your voice ─▶ MeiteiLon STT ─▶ Meitei Mayek text ─▶ MeiteiLon-2B ─▶ answer ─▶ MeiteiLon TTS ─▶ speech
```

```bash
pip install -r voice/requirements.txt
pip install --no-deps git+https://github.com/chingkheinganba231005/Manipuri-TTS   # its text frontend

python -m voice.app                                     # in the browser, with your microphone
python -m voice.assistant --wav question.wav --out answer.wav
python -m voice.assistant --chat                        # several turns in a row
```

The three models download on first use (about 6 GB). After that it needs no internet at all: switch
the network off and it keeps working. Recognition takes a second or two and the
answer is spoken in a female or male voice (`--voice F` or `M`). For live conversation a GPU is
recommended; on a CPU the spoken answer takes longer than it lasts.

The same assistant also runs as an app on iPhone and Android, fully on the phone:
see [`apps/mobile`](apps/mobile).

## Results

MayekBench, held-out test sets only, December 2026. Every system is scored by the same code on
the same sentences ([`bench/`](bench/), raw numbers in [`results/`](results/)).

**Meitei Mayek text.** Bits per byte on held-out text: how well a model predicts real Meitei
Mayek, comparable across vocabularies. Lower is better.

| model | parameters | FLORES+ | SMOL | web text |
|---|---:|---:|---:|---:|
| **MeiteiLon-2B-Base** | 1.9 B | **0.874** | **0.936** | **0.633** |
| MeiteiLon-2B (chat) | 1.9 B | 0.900 | 0.993 | 0.685 |
| ManipuriGPT-135M | 0.1 B | 0.990 | 0.984 | 0.779 |
| manipuri-qwen3b-ft | 3.1 B | 1.064 | 1.133 | 1.091 |
| Qwen3.5-2B-Base, the starting point | 1.9 B | 1.896 | 2.120 | 1.811 |

**Understanding and translation.** Topic accuracy on SIB-200 (7 topics; always guessing the most
common one scores 0.25) and chrF on FLORES+ devtest.

| model | topic accuracy | English → Meitei Mayek | Meitei Mayek → English |
|---|---:|---:|---:|
| **MeiteiLon-2B** | **0.65** (base) · 0.50 (chat) | **24.6** | **33.8** |
| ManipuriGPT-135M | 0.16 | 7.2 | 3.8 |
| manipuri-qwen3b-ft | 0.17 | 0.2 | 7.5 |

**Math.** 24.6 % of 1,142 GSM8K test problems asked in Meitei Mayek, solved with step-by-step
reasoning.

**Everyday questions.** MayekQA has 130 short questions typed the way people use a chat box, such as
"Where is Manipur?" or "Who painted the Mona Lisa?" ([`bench/mayekqa.jsonl`](bench/mayekqa.jsonl)).
The first chat model, v3, answered 5.7% of the general-knowledge and Manipur questions correctly and
often refused with a line copied from its machine-translated training data. v4, the model in the apps,
was trained from the same base model on new instruction data: everyday conversation, 16,237 more human
translation pairs, no refusal lines, and corrected spelling. It answers 11.4%, passes 70% of the
behaviour checks (who are you, greetings) against v3's 20%, never refuses, and writes no misspelt words,
where v3 wrote 78 in every 1,000. It also translates better in all six directions of the apps' test,
for example chrF++ 26.0 and 33.4 on FLORES+ sentences against v3's 25.8 and 32.5. The tables above are
for v3 ([docs/DETAILS.md](docs/DETAILS.md)).

<sub>Open models we could run on Meitei Mayek: ManipuriGPT-135M-Base (nanskong),
manipuri-qwen3b-ft (glarp), Sarvam-Translate and its Manipuri fine-tune (arindam77op), and
IndicTrans2. Translation systems are built for that one job and translate better:
on the same sentences Sarvam-Translate scores 28.3 (English → Meitei Mayek) and 42.0 (Meitei Mayek →
English), its Manipuri fine-tune 43.4 (Meitei Mayek → English), and IndicTrans2 32.7 and 51.9. They do not hold a conversation or model text in general. Our own Mayek TinyLM
(27M), a text-only model trained from scratch on the same corpus, predicts the three test texts
better still (0.80, 0.82, 0.52 bits per byte) but cannot follow instructions. Llama-based Manipuri
fine-tunes could not be tested: access to their gated base model was not granted to us. Translation
scores use the first 200 sentences of each test set. The full tables, including SMOL, IN22 and BPCC,
are in [`results/`](results/).</sub>

## Architecture

MeiteiLon-2B keeps Qwen3.5-2B's network and changes what it reads. The decoder is a hybrid: in every
block of four layers, three use Gated DeltaNet, a linear-attention layer whose cost grows linearly with
the length of the text, and one uses ordinary full attention with grouped queries (8 query heads, 2
key-value heads). There are 24 layers with a hidden size of 2,048, 1.9 B parameters in all.

The change is in the vocabulary. Qwen3.5 has no Meitei Mayek tokens, so it reads the script one
UTF-8 byte at a time. MeiteiLon appends 16,384 Meitei Mayek tokens to the 248,320 it already has,
giving a 264,320-token vocabulary, and the embedding matrix, shared by input and output, grows by
the same 16,384 rows. English, code and every other language tokenize exactly as before.

## How it was built

1. **Corpus.** Meitei Mayek text from the web, Wikipedia and news; Bengali-script Manipuri
   converted to Meitei Mayek by a syllable-aware transliterator (rules, a lexicon from professional
   translations, character language-model reranking); professional English ↔ Manipuri
   translations. Nothing in it overlaps the test sets.
2. **Vocabulary.** 16,384 Meitei Mayek tokens learned on that corpus and appended to Qwen3.5's
   vocabulary. Each new token starts as the average of the byte pieces it replaces.
3. **Embedding alignment.** Only the new rows are trained, so the network learns to read and write
   them without disturbing what it already knows.
4. **Continued pretraining.** All weights, 200 million tokens: Meitei Mayek, translations, and
   English and math replayed so general knowledge is kept.
5. **Instruction tuning.** 127,592 examples for v4 (88,000 for v3): everyday conversation, instructions
   and answers in Meitei Mayek, translation in both directions, and math word problems with worked
   solutions.

Training took about ten hours on one A100 80 GB. Everything else (corpus, tokenizer,
transliterator, benchmark, a 27M-parameter model trained from scratch) runs on a CPU. The whole GPU
part is one Colab notebook: [`notebooks/mayek_gpu_pipeline.ipynb`](notebooks/mayek_gpu_pipeline.ipynb).
[docs/DETAILS.md](docs/DETAILS.md) and [docs/DATA_CARD.md](docs/DATA_CARD.md) have the full record.

## Models

| | Hugging Face |
|---|---|
| MeiteiLon-2B v4, chat, app files (GGUF) | [`Chingkheinganba/meiteilon-2b-gguf`](https://huggingface.co/Chingkheinganba/meiteilon-2b-gguf) |
| MeiteiLon-2B v3, chat | [`Chingkheinganba/qwen3.5-2b-mayek16k-sft`](https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-sft) |
| MeiteiLon-2B-Base | [`Chingkheinganba/qwen3.5-2b-mayek16k-cpt`](https://huggingface.co/Chingkheinganba/qwen3.5-2b-mayek16k-cpt) |
| MeiteiLon STT | [`Chingkheinganba/meiteilon-stt`](https://huggingface.co/Chingkheinganba/meiteilon-stt) |
| MeiteiLon TTS | [`Chingkheinganba/meiteilon-tts-web`](https://huggingface.co/Chingkheinganba/meiteilon-tts-web) |
| Mayek TinyLM, 27M | [`Chingkheinganba/mayek-tinylm-27m`](https://huggingface.co/Chingkheinganba/mayek-tinylm-27m) |

## Limitations

- It is a 2B model: it can state wrong facts fluently, especially about specific people, places
  and dates. Check anything that matters.
- Most of its instruction data was machine-translated, so its Manipuri can sound formal.
- Meitei Mayek is written in more than one spelling convention. MeiteiLon follows the professional
  one used in published translations.

## Repository

| path | contents |
|---|---|
| `mayek/` | Meitei Mayek text tools and the Bengali-script → Meitei Mayek transliterator |
| `data_pipeline/` | corpus, translation and instruction data |
| `tokenizer/` | vocabulary extension, and the misspelt-word tokens to block when generating |
| `training/` | embedding alignment, continued pretraining, instruction tuning |
| `bench/` | MayekBench |
| `voice/` | the voice assistant |
| `deploy/` | the web app (in-browser, and as a Docker server) |
| `apps/mobile/` | the iPhone and Android app (chat, translation and voice on the phone) |
| `apps/assistant/` | MeiteiLon Assistant for Android: Google Gemini answers, with MeiteiLon speech recognition and voice on the phone |
| `trackb/` | small Meitei Mayek models trained from scratch on a CPU |
| `notebooks/` | the GPU pipeline as one Colab notebook |

## License

Code: Apache-2.0. Model weights: CC BY-NC-SA 4.0, because part of the training data is licensed for
non-commercial use (ManipuriGPT corpus, Alpaca-Meiteilon) and part is share-alike (Wikipedia). The
base model, Qwen3.5-2B, is Apache-2.0.

## Acknowledgements

MeiteiLon is built on the work of others: Qwen3.5 (Alibaba Qwen team); IndicCorp v2, IndicVoices,
IN22, BPCC, Sangraha and IndicTrans2 (AI4Bharat); FLORES+ and SIB-200; SMOL (Google); FineWeb-2,
HPLT and MADLAD-400; the Manipuri Wikipedia and Wiktionary communities; MWirelabs; joyson117;
ManipuriGPT (nanskong); Alpaca-Meiteilon (saillab); GSM8K (OpenAI). Licences per source are in
[docs/DATA_CARD.md](docs/DATA_CARD.md).

## Citation

```bibtex
@misc{meiteilon_llm_2026,
  author = {Chingkheinganba Raj Kumar},
  title  = {{MeiteiLon LLM}: A 2B Open-Weights Language Model for Meitei Mayek},
  year   = {2026},
  url    = {https://github.com/chingkheinganba231005/Meitei-Mayek-LLM}
}
```
