# Tokenizer fertility on native Meetei Mayek

Sample: 2363 lines, 41785 words.

| tokenizer | vocab | tok/word | chars/tok | bytes/tok | top-2000 words as 1 token | partial-UTF-8 tokens |
|---|---:|---:|---:|---:|---:|---:|
| (ours) Qwen3.5-2B-mayek32k | 280,077 | 1.60 | 3.76 | 9.83 | 71.0% | 4.1% |
| (ours) Qwen3.5-2B-mayek24k | 272,077 | 1.65 | 3.64 | 9.52 | 64.2% | 4.2% |
| (ours) Qwen3.5-2B-mayek16k | 264,077 | 1.73 | 3.47 | 9.06 | 55.9% | 4.3% |
| (ours) Qwen3.5-2B-mayek8k | 256,077 | 1.91 | 3.14 | 8.21 | 42.9% | 4.7% |
| sarvamai/sarvam-30b | 262,144 | 2.01 | 2.99 | 7.81 | 31.9% | 0.1% |
| (ours) Qwen3.5-2B-mayek4k | 252,077 | 2.15 | 2.80 | 7.31 | 28.9% | 6.6% |
| google/gemma-4-E2B | 262,144 | 11.02 | 0.55 | 1.42 | 0.0% | 70.2% |
| Qwen/Qwen3.5-2B | 248,077 | 14.66 | 0.41 | 1.07 | 0.0% | 99.0% |
