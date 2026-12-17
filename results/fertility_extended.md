# Tokenizer fertility on native Meetei Mayek

Sample: 2363 lines, 41785 words (SMOL 863 + 1500 random IndicCorpV2 lines; the IndicCorp lines
overlap the training corpus, so the clean held-out comparison below is the one to quote).

Tokenizers v2: merges learned on corpus v2 with native word counts weighted x12 (native is ~6% of
the words but is the target script); v1 used raw counts on corpus v1. Transliterated validation text
is unaffected (16K: 1.636 -> 1.629 tokens/word).

Tokens/word on held-out text only (`fertility_v1_v2_clean.json`):

| new tokens | native-test v1 | native-test v2 | SMOL v1 | SMOL v2 |
|---:|---:|---:|---:|---:|
| 4K | 2.164 | 1.981 | 2.312 | 2.171 |
| 8K | 1.920 | 1.766 | 2.062 | 1.917 |
| 16K | 1.742 | 1.615 | 1.857 | 1.715 |
| 24K | 1.656 | 1.544 | 1.760 | 1.616 |
| 32K | 1.602 | 1.502 | 1.679 | 1.561 |

All tokenizers on the mixed sample (v2):

| tokenizer | vocab | tok/word | chars/tok | bytes/tok | top-2000 words as 1 token | partial-UTF-8 tokens |
|---|---:|---:|---:|---:|---:|---:|
| (ours) Qwen3.5-2B-mayek32k | 280,077 | 1.50 | 4.00 | 10.46 | 88.2% | 4.3% |
| (ours) Qwen3.5-2B-mayek24k | 272,077 | 1.54 | 3.91 | 10.21 | 83.8% | 4.3% |
| (ours) Qwen3.5-2B-mayek16k | 264,077 | 1.61 | 3.74 | 9.76 | 73.8% | 4.4% |
| (ours) Qwen3.5-2B-mayek8k | 256,077 | 1.75 | 3.44 | 8.98 | 55.8% | 4.8% |
| (ours) Qwen3.5-2B-mayek4k | 252,077 | 1.95 | 3.07 | 8.04 | 36.7% | 6.0% |
| sarvamai/sarvam-30b | 262,144 | 2.01 | 2.99 | 7.81 | 31.9% | 0.1% |
| google/gemma-4-E2B-it | 262,144 | 11.02 | 0.55 | 1.42 | 0.0% | 70.2% |
| Qwen/Qwen3.5-2B | 248,077 | 14.66 | 0.41 | 1.07 | 0.0% | 99.0% |
