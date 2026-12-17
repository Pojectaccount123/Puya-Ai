#!/bin/sh
# After the ablations: (1) tokenizer v2 at the ablation settings, (2) the final small Mayek LM.
# Native data is capped at ~4 epochs (the scarcity ablation shows heavy repetition collapses held-out
# quality); transliterated text fills the rest of the budget.
set -e
MM=${MM_DATA:-/home/user/mm_data}
TOK=$MM/tok
COMMON="--d-model 256 --layers 6 --heads 4 --kv-heads 2 --seq 512 --batch 16 --steps 1500 --warmup 100 --lr 3e-3 --eval-every 500 --ckpt-every 250"
run() { name=$1; shift; [ -f $MM/runs/$name/result.json ] && return 0; python3 -W ignore -m trackb.train --out $MM/runs/$name "$@" > $MM/runs/$name.log 2>&1; }
mkdir -p $MM/runs
run native16k-v2 --data $TOK/qwen35-mayek16k-v2 --no-translit $COMMON
# final: d384 x 8 layers (~27M params, 13M non-embedding), 6100 x 8192 = 50M tokens,
# native x6 per transliterated pass -> ~29% native tokens = ~4 native epochs
# held until corpus v3 is decided:
# run final16k-v2 --data $TOK/qwen35-mayek16k-v2 --d-model 384 --layers 8 --heads 6 --kv-heads 2 --seq 512 \
#    --batch 16 --steps 6100 --warmup 300 --lr 2e-3 --native-epochs 6 --eval-every 500 --ckpt-every 250
