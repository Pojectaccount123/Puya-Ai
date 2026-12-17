# Meitei Mayek LLM

The goal is an open, natively **Meetei Mayek** (ꯃꯤꯇꯩ ꯃꯌꯦꯛ) reasoning language model for Manipuri
(Meiteilon), built so that most of the work runs on CPU and the GPU stages are short and turnkey.

> Status: active development. Measured results are in [`results/`](results/) and the critical review
> of the original plan is in [`docs/PLAN_REVIEW.md`](docs/PLAN_REVIEW.md).

## Key findings so far

* **Every mainstream open tokenizer falls back to raw bytes on Mayek.** Qwen3/3.5/4, gpt‑oss,
  Mistral‑3, SmolLM3, Granite and OLMo all spend about 14.7 tokens per word, 3 tokens per character.
  The only open model with native Mayek tokens is **Sarvam‑30B/105B** (2.0 tokens/word).
  Details: [`results/fertility_base_tokenizers.md`](results/fertility_base_tokenizers.md).
* **Our Mayek vocabulary extension fixes this without touching other languages.** Continued‑BPE
  merges appended to Qwen3.5's tokenizer bring held-out native Mayek down to **1.62 tokens/word
  with 16K new tokens** (1.50 with 32K; even 4K new tokens beat Sarvam's native vocabulary). Merges
  are learned with native text upweighted 12x, which saves 7% of tokens on native text compared
  with raw counts at no cost on transliterated text. English, code, Hindi, Bengali and
  Chinese tokenize exactly as before, and special‑token ids are unchanged.
  Details: [`results/fertility_extended.md`](results/fertility_extended.md).
* **The extension helps before any training.** With mean‑initialised new embeddings, Qwen3.5‑0.8B
  goes from 2.07 to 1.51 bits per byte on held‑out native Mayek (SMOL: 2.19 to 1.50) while
  reading 10x fewer tokens. Details: [`results/bench_lm_bpb.jsonl`](results/bench_lm_bpb.jsonl).
* **Native Meetei Mayek text is scarce**: 14M characters after cleaning, against 240M characters of
  Bengali‑script Manipuri. A syllable‑aware **Bengali→Mayek transliterator** (`mayek/translit.py`)
  with legacy‑font repair is therefore a core component. It handles lonsum codas, onset clusters
  and the NUNG/NGOU‑LONSUM rule, which existing converters get wrong, and lets a native‑text
  lexicon pick the spelling where native writers vary. Round trip native → Bengali → Mayek:
  **1.5% CER on native text, 2.0% on SMOL** (0.8% / 0.7% ignoring optional spelling variants).
  Details: [`docs/DATA_CARD.md`](docs/DATA_CARD.md) §1.1.
* **MayekBench v0** is built from openly available sets: SMOL (gold Mayek), FLORES‑200, SIB‑200 and
  XorQA‑In (converted to Mayek). The training data has no 8‑gram overlap with any of them.
  Details: [`docs/DATA_CARD.md`](docs/DATA_CARD.md).

## Pipeline

| step | where | script |
|---|---|---|
| corpus (clean, repair, transliterate, dedup, decontaminate, split) | CPU | `data_pipeline/build_corpus.py` |
| tokenizer extension + fertility | CPU | `tokenizer/extend.py`, `tokenizer/fertility.py` |
| small from‑scratch models and ablations | CPU | `trackb/` (`run_ablations.sh`) |
| extended‑embedding model init | CPU | `training/extend_model.py` |
| pre‑tokenized CPT mixture (+ English/math replay) | CPU | `training/pretokenize.py` |
| SFT mixture / Mayek math set | CPU (+ LLM teacher for translation) | `data_pipeline/build_sft.py`, `data_pipeline/build_math.py` |
| embeddings‑only stage, full CPT | GPU | `training/cpt.py` |
| SFT, GRPO with verifiable rewards | GPU | `training/sft.py`, `training/grpo.py` |
| evaluation | CPU/GPU | `bench/lm_bpb.py`, `bench/run_bench.py` |
| all GPU stages, one click each | Colab | [`notebooks/mayek_gpu_pipeline.ipynb`](notebooks/mayek_gpu_pipeline.ipynb) |

Every GPU script has been run end to end on CPU with a tiny model of the same architecture
(Qwen3.5 hybrid Gated DeltaNet), including checkpoint resume.

## Repository layout

| path | contents |
|---|---|
| `mayek/` | Unicode utilities, normalization, script purity, Bengali→Mayek transliterator |
| `data_pipeline/` | download, cleaning, deduplication, decontamination, tagged corpus build |
| `tokenizer/` | fertility measurement, Mayek vocabulary extension, embedding initialization |
| `trackb/` | small from‑scratch Mayek language models (CPU‑trainable) for ablations |
| `bench/` | MayekBench: script, language modelling, comprehension, math, perturbation tests |
| `training/` | GPU stages: continued pretraining, SFT, GRPO with verifiers |
| `notebooks/` | one‑click Colab notebooks for the GPU stages |
| `docs/` | plan review, data card, results log |

## Quick start

```bash
pip install -r requirements.txt
python -c "from mayek.translit import beng_to_mayek; print(beng_to_mayek('মণিপুরগী লৈবাক'))"
# -> ꯃꯅꯤꯄꯨꯔꯒꯤ ꯂꯩꯕꯥꯛ
```

## License

Code: Apache‑2.0. Every data source keeps its own license; see `docs/DATA_CARD.md`.
