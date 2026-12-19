# MeiteiLon LLM: technical details

The goal is an open, natively **Meetei Mayek** (ꯃꯤꯇꯩ ꯃꯌꯦꯛ) reasoning language model for Manipuri
(Meiteilon), built so that most of the work runs on CPU and the GPU stages are short and turnkey.

> The technical record behind MeiteiLon LLM; the overview is in the [README](../README.md). Measured results are in [`results/`](../results/) and the critical review
> of the original plan is in [`docs/PLAN_REVIEW.md`](PLAN_REVIEW.md).

## Key findings so far

* **Every mainstream open tokenizer falls back to raw bytes on Mayek.** Qwen3/3.5/4, gpt‑oss,
  Mistral‑3, SmolLM3, Granite and OLMo spend 15-17 tokens per word on held-out Mayek, about 3
  tokens per character. The only open model with native Mayek tokens is **Sarvam‑30B/105B**
  (2.0-2.3 tokens/word).
  Details: [`results/fertility_base_tokenizers.md`](../results/fertility_base_tokenizers.md).
* **Our Mayek vocabulary extension fixes this without touching other languages.** We append
  continued‑BPE merges to Qwen3.5's tokenizer, learned with human-written Mayek upweighted 12x.
  With **16K new tokens**, held-out text takes **1.62-1.74 tokens/word**: SMOL 1.65, FLORES+ 1.74,
  web Mayek 1.62. From 8K new tokens on it beats Sarvam's native vocabulary on every test set.
  English, code, Hindi, Bengali and Chinese tokenize exactly as before, and special‑token ids are
  unchanged.
  Details: [`results/fertility_extended.md`](../results/fertility_extended.md).
* **The extension helps before any training.** With mean‑initialised new embeddings, Qwen3.5‑0.8B
  goes from 2.07 to 1.54 bits per byte on held‑out web Mayek (SMOL: 2.19 to 1.46) while reading 10x
  fewer tokens. Details: [`results/bench_lm_bpb.jsonl`](../results/bench_lm_bpb.jsonl).
* **Mayek text written directly by people is scarce.** After cleaning there are 14M characters of
  web Mayek and 10M of professional translations (BPCC), against 395M characters of Bengali‑script
  Manipuri. A syllable‑aware **Bengali→Mayek transliterator** (`mayek/translit.py`) with
  legacy‑font repair is therefore a core component. It handles lonsum codas, onset clusters and
  the NUNG/NGOU‑LONSUM rule.
* **Spelling conventions differ, and we measured them.** Against the expert FLORES+ `mni_Mtei`
  transliteration, the transliterator reaches **3.6% CER** with its rules alone. Professional
  translators writing directly in Mayek (BPCC, SMOL, FLORES+ dev) share a different, consistent
  convention, for example dropping the final -ꯥ (ꯑꯃ, ꯍꯥꯏꯅ). Web Mayek is mixed and often matches
  naive Bengali conversion. Corpus v3 reranks spellings with a lexicon built from professional
  translations: **SMOL round trip 0.6% CER**, FLORES+ 4.6%.
  Details: [`docs/DATA_CARD.md`](DATA_CARD.md) §1.1.
* **Transliterated text is what makes scarce native data usable.** In small from-scratch models
  with only 0.5M native tokens, training on native text alone overfits: held-out native reaches
  1.08 bits/byte and SMOL 1.52. Mixing in transliterated text brings these to 0.72 and 0.92.
  Native data is therefore capped at about 4 epochs, and transliterated text fills the budget.
  Details: `trackb/`, [`results/trackb_ablations.md`](../results/trackb_ablations.md).
* **A 27M-parameter model trained here on CPU already models Mayek far better than Qwen3.5‑0.8B.**
  Mayek TinyLM (d=384, 8 layers, 50M tokens on corpus v3) reaches 0.80 bits/byte on gold FLORES+,
  0.77 on IN22‑Gen and 0.82 on SMOL, against 1.92–2.42 for Qwen3.5‑0.8B‑Base on the same text. It
  loads as a standard `Qwen3ForCausalLM` and serves as the data scorer and the baseline the large
  model must beat. Details: [`results/tinylm_final.md`](../results/tinylm_final.md).
* **MayekBench v0** uses FLORES+ `mni_Mtei` (gold), SMOL (gold), IN22‑Gen and IN22‑Conv (gold),
  the BPCC held-out pairs, SIB‑200 (gold where FLORES+ covers it), XorQA‑In and GSM8K translated
  with IndicTrans2 (1,142 problems). The training data has no 8‑gram overlap with any of them
  (17 IN22 items whose English is also in BPCC train are left out).
  Details: [`docs/DATA_CARD.md`](DATA_CARD.md).

## Pipeline

| step | where | script |
|---|---|---|
| corpus (clean, repair, transliterate, dedup, decontaminate, split) | CPU | `data_pipeline/build_corpus.py` |
| tokenizer extension + fertility | CPU | `tokenizer/extend.py`, `tokenizer/fertility.py` |
| small from‑scratch models and ablations, final TinyLM, export to `transformers` | CPU | `trackb/` (`run_ablations.sh`, `run_final.sh`, `export_hf.py`) |
| extended‑embedding model init | CPU | `training/extend_model.py` |
| pre‑tokenized CPT mixture (+ English/math replay) | CPU | `training/pretokenize.py` |
| parallel data (BPCC, decontaminated) | CPU | `data_pipeline/build_parallel.py` |
| SFT mixture / Mayek math set | CPU (IndicTrans2 1B translation) | `data_pipeline/build_sft.py`, `data_pipeline/build_math.py`, `data_pipeline/translate_it2.py` |
| embeddings‑only stage, full CPT | GPU | `training/cpt.py` |
| SFT, GRPO with verifiable rewards | GPU | `training/sft.py`, `training/grpo.py` |
| evaluation | CPU/GPU | `bench/lm_bpb.py`, `bench/run_bench.py` |
| all GPU stages, one click each | Colab | [`notebooks/mayek_gpu_pipeline.ipynb`](../notebooks/mayek_gpu_pipeline.ipynb) |

Every GPU script has been run end to end on CPU with a tiny model of the same architecture
(Qwen3.5 hybrid Gated DeltaNet), including checkpoint resume.

## Repository layout

| path | contents |
|---|---|
| `mayek/` | Unicode utilities, normalization, script purity, Bengali→Mayek transliterator |
| `data_pipeline/` | download, cleaning, deduplication, decontamination, tagged corpus build |
| `tokenizer/` | fertility measurement, Mayek vocabulary extension, embedding initialization |
| `trackb/` | small from‑scratch Mayek language models (CPU‑trainable): ablations, the final TinyLM, export to a standard Qwen3 model |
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
