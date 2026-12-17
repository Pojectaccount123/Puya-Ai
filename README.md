# Meitei Mayek LLM

The goal is an open, natively **Meetei Mayek** (ꯃꯤꯇꯩ ꯃꯌꯦꯛ) reasoning language model for Manipuri
(Meiteilon), built so that most of the work runs on CPU and the GPU stages are short and turnkey.

> Status: active development. Measured results are in [`results/`](results/) and the critical review
> of the original plan is in [`docs/PLAN_REVIEW.md`](docs/PLAN_REVIEW.md).

## Key findings so far

* **Every mainstream open tokenizer falls back to raw bytes on Mayek.** Qwen3/3.5/4, gpt‑oss,
  Mistral‑3, SmolLM3, Granite, OLMo all spend about 14.7 tokens per word, 3 tokens per character.
  The only open model with native Mayek tokens is **Sarvam‑30B/105B** (2.0 tokens/word).
  Details: [`results/fertility_base_tokenizers.md`](results/fertility_base_tokenizers.md).
* **Native Meetei Mayek text is scarce.** Most digital Manipuri is in Bengali script, so a
  syllable‑aware **Bengali→Mayek transliterator** (`mayek/translit.py`) is a core component. It
  handles lonsum codas, onset clusters and the NUNG/NGOU‑LONSUM rule, which existing converters get
  wrong.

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
