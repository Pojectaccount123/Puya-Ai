# Data card

This card covers every dataset this project downloads, builds or evaluates on. Raw data is not
stored in the repository: it lives under `$MM_DATA` (default `/home/user/mm_data`) and is rebuilt by
the scripts named below.

## 1. Pretraining corpus v2 (`data_pipeline/build_corpus.py`)

The pipeline runs these steps in order:

1. NFC normalization and script cleanup (`mayek/script.py`).
2. For Bengali-script sources only:
   * legacy-font damage repair and ৌ restoration (`mayek/beng_repair.py`);
   * Bengali→Mayek transliteration, reranked with a lexicon and a character LM (`mayek/translit.py`).
3. Line filtering: at least 2 Mayek words, Mayek purity at least 0.6, and lines that are mostly URLs
   are dropped.
4. Exact line deduplication across the whole corpus, native sources first.
5. Decontamination against word 8-grams of every evaluation set (§4).
6. Document-hash split: 99% train, 0.5% val, 0.5% test.

| source | category | license | docs out | train chars |
|---|---|---|---:|---:|
| IndicCorp v2 `mni` | native | CC0-1.0 | 9,179 | 1.39M |
| Manipuri Wikipedia (Dec 2026 dump) | native | CC-BY-SA-4.0 | 4,319 | 3.29M |
| Manipuri Wiktionary (Dec 2026 dump) | native | CC-BY-SA-4.0 | 2,039 | 0.12M |
| FineWeb-2 `mni_Mtei` | native | ODC-By-1.0 | 137 | 0.29M |
| FineWeb-2 `mni_Mtei` (filtered-out split, re-cleaned) | native | ODC-By-1.0 | 2,756 | 1.62M |
| ManipuriGPT-Corpus v1.1, Mayek part | native | **non-commercial** (inherits CC-BY-NC) | 92,838 | 7.23M |
| ManipuriGPT-Corpus v1.0, Mayek part | native | **CC-BY-NC-4.0** | 1,817 | 0.14M |
| MWirelabs Meitei monolingual | translit | CC-BY-SA-4.0 | 1,408,110 | 209.74M |
| HPLT 2.0 `mni_Beng` | translit | CC0-1.0 | 2,465 | 8.14M |
| FineWeb-2 `mni_Beng` | translit | ODC-By-1.0 | 2,431 | 6.68M |
| ManipuriGPT-Corpus v1.1, Bengali part | translit | **non-commercial** | 39,769 | 5.55M |
| Sangraha verified `mni` | translit | CC-BY-4.0 | 877 | 3.55M |
| MADLAD-400 `mni` clean + noisy | translit | ODC-By-1.0 | 1,026 | 5.07M |

Totals: native 14.09M train characters, of which about 6.7M are commercially usable;
transliterated 238.7M train characters. Full per-source counts are in
`results/corpus_v2_stats.json`. Corpus v2 differs from v1 only in the transliterator (§1.1): about
5% of transliterated words changed, and the share of transliterated word tokens found in the native
lexicon rose by 0.7-1.0 points in every source. Pass `--no-nc` to every builder to produce a commercially clean
corpus.

Known issues:

* About half of MWirelabs is damaged by legacy-font conversion. The repair step recovers most of
  it, and lines that cannot be repaired are dropped.
* MWirelabs shard 0 is sorted alphabetically, so it is used at sentence level only.
* Transliterated text follows one spelling convention except where the native lexicon gives clear
  (2x) evidence for another spelling of the same word, while native writers use several. Treat
  transliterated text as useful but stylistically narrow.
* There is no human-verified CER for the transliterator yet. It needs the gated FLORES+ `mni_Mtei`.
  The round-trip proxy is in §1.1.
* The native-to-transliterated ratio is about 1:17. The original plan's rule that transliterated
  text should not exceed native text cannot be met, so native data is upsampled instead (see the
  Track B ablations).

### 1.1 Transliterator round-trip evaluation (`bench/translit_roundtrip.py`)

Native Mayek text is mapped to Bengali-script Manipuri as it is normally printed (`mayek/reverse.py`)
and transliterated back. The error rate measures the decisions Bengali script leaves implicit (coda
vs. onset, lonsum vs. apun, ꯏ vs. ꯢ vs. ꯌ, NUNG vs. NGOU LONSUM, final -ꯥ). "Normalized" ignores
ꯢ/ꯏ and the optional final -ꯥ after suffix consonants, both of which native writers vary on.

| set | v1 CER / WER | v2 CER / WER | v2 normalized CER / WER |
|---|---:|---:|---:|
| native test split (577 docs) | 2.16 / 12.82 | 1.52 / 8.84 | 0.77 / 4.36 |
| SMOL (863 gold sentences) | 2.99 / 17.55 | 2.01 / 12.15 | 0.74 / 4.16 |

v2 changes, each decided from native word counts: the glide য় after a vowel may become ꯌ when the
lexicon prefers it (ꯃꯈꯣꯌꯅꯥ 1,126 vs ꯃꯈꯣꯏꯅꯥ 111); ং after independent ꯏ/ꯎ is NUNG (ꯏꯪ 7,189 vs
ꯏꯡ 159 tokens); word-final -া after a lonsum-capable consonant may be dropped when the lexicon
prefers it (ꯍꯥꯏꯅ 2,440 vs ꯍꯥꯏꯅꯥ 402). Remaining errors are mostly words that native text spells
both ways (ꯑꯃ / ꯑꯃꯥ). This is a proxy: the reverse mapping is ours, so it cannot catch errors
the two directions share.

### Bridge documents (`data_pipeline/build_bridge.py`)

Train-split Manipuri Wikipedia articles that have an English interlanguage link are paired with the
lead section of the English article, Mayek first or English first. This gives 1,061 documents,
2.68M characters and 0.68M tokens, all CC-BY-SA-4.0. The pairs are comparable documents, not
translations. They are used as a small "bridge" stream (2%) in continued pretraining so the model
links the two languages.

## 2. Tokenizer extension data

The continued-BPE merges in `tokenizer/extend.py` (tokenizers v2) are learned on the corpus v2
train split: 1.02M word types; 38.7M transliterated word tokens plus 2.34M native word tokens
counted 12 times, so native Mayek is about 42% of the weight instead of 6%. Validation and test
splits are never used. On held-out native text this cuts 16K-token fertility from 1.74 to 1.62
tokens/word (SMOL: 1.86 to 1.72) with no loss on transliterated text
(`results/fertility_extended.md`).

## 3. SFT data (`data_pipeline/build_sft.py`)

| source | rows | license / terms | notes |
|---|---:|---|---|
| saillab/alpaca-meiteilon_manipuri-cleaned | 51,668 | CC-BY-NC-4.0 (Alpaca terms) | machine-translated instructions, native Mayek |
| ai4bharat/Indic-Rag-Suite `mni` | 42,044 | MIT dataset; **Llama 3.3 output terms** | paragraph QA with short reasoning, generated by Llama-3.3-70B from mni Wikipedia; 6% repetitive rows dropped. Off by default (`--allow-llama-outputs`): a model trained on it and distributed must have a name starting with "Llama" |
| GSM8K translated (`data_pipeline/build_math.py`) | pending | MIT | problems and solutions translated by an LLM teacher; number-preservation and script checks applied |

Excluded: SIB-200 "train" sentences. They are FLORES dev/devtest sentences, so training on them
would contaminate the FLORES benchmark.

Prompt wording in Meiteilon that a native speaker should review: `training/chat_format.py`
(`SYSTEM_MNI`), `data_pipeline/build_sft.py` (`T_PARAGRAPH`, `T_QUESTION`) and
`data_pipeline/build_math.py` (`BOXED_INSTR`).

## 4. Evaluation sets (MayekBench v0, `bench/build_eval_sets.py`)

| set | size | reference quality | license |
|---|---:|---|---|
| Corpus native test split | 577 docs, 0.24 MB | native | per source |
| SMOL smolsent en↔mni-Mtei | 863 pairs | **gold** (written natively in Mayek) | CC-BY-4.0 |
| FLORES-200 en↔mni dev / devtest (via IndicGenBench) | 997 / 1,012 | silver: human Bengali-script translation, transliterated by our pipeline | CC-BY-SA-4.0 |
| SIB-200 topic classification | 701 / 99 / 204 | silver (same FLORES sentences) | CC-BY-SA-4.0 |
| XorQA-In `mni` | 498 / 532 | silver questions; English passages | CC-BY-SA-4.0 |
| GSM8K-mni test | pending | LLM-translated, number-checked; needs human spot checks | MIT |

Decontamination: word 8-grams of every set above are removed from the corpus and from SFT data. A
check of the corpus against the FLORES, SIB and XorQA sets found **zero** overlapping 8-grams among
25,254.

## 5. Not yet accessible (gated on Hugging Face; need the owner to accept terms)

* `openlanguagedata/flores_plus`: official `mni_Mtei`. Needed for transliterator CER and gold FLORES
  references.
* `ai4bharat/BPCC`: en↔mni parallel data.
* `joyson117/*`: monolingual (~2 GB) and parallel corpora.
* `ai4bharat/indictrans2-*`: MIT-licensed MT models that output `mni_Mtei`. They would let math and
  instruction data be translated on CPU.
* Also: `helloboyn/flores-devtest-1012-manipuri-mni_Mtei`, `speed-tb/meetei`,
  `DayanandaThokchom/english-TO-meitei-mayek`.

## 6. Checked and not used

* `MaLA-LM/mala-monolingual-{split,filter}` `mni_Mtei` (ODC-By): Manipuri Wikipedia/Incubator pages;
  after deduplication against the native corpus only 0.13M new Mayek characters, mostly page markup.
* `cis-lmu/Glot500`: no Manipuri subset.
* `ai4bharat/sangraha`: only the verified Bengali-script `mni` part exists (used).
* CrossSum `mni`: transliterated English, not Manipuri.
