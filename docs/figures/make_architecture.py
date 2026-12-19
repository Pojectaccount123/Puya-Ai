"""Draws docs/figures/architecture.{png,pdf}: the MeiteiLon-2B model figure.

    python docs/figures/make_architecture.py

(a) vocabulary extension, (b) the Qwen3.5-2B hybrid decoder with the extended, tied embedding,
(c) the three training stages. Numbers are the real ones from the model config and the training runs.
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.patches import FancyBboxPatch, Rectangle, Circle, FancyArrowPatch

HERE = Path(__file__).resolve().parent
MAYEK = FontProperties(fname=str(HERE.parents[1] / "media" / "fonts" / "NotoSansMeeteiMayek.ttf"))

plt.rcParams.update({
    "font.family": "serif", "font.serif": ["cmr10"], "mathtext.fontset": "cm",
    "axes.unicode_minus": False, "font.size": 7, "hatch.linewidth": 0.4,
})

# classic model-figure fills
EMB, ATT, LIN, FFN, NORM = "#F7D6D2", "#FBE3BE", "#F6ECC8", "#CFE3F3", "#F1EFC2"
NEW, FROZEN, GREY = "#E8833A", "#DCE6F0", "#F3F3F3"
LW = 0.6
HATCH = "//////"

fig = plt.figure(figsize=(9.0, 4.0))
ax = fig.add_axes([0, 0, 1, 1])
ax.set_xlim(0, 108); ax.set_ylim(0, 48); ax.axis("off")


def box(x, y, w, h, text="", fc="white", ec="black", lw=LW, fs=7, r=0.5, ls="-", hatch=None, z=2, **kw):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={r}", fc=fc, ec=ec, lw=lw,
                                ls=ls, hatch=hatch, zorder=z))
    if text:
        ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs, zorder=z + 1,
                linespacing=1.15, **kw)


def rect(x, y, w, h, fc, hatch=None, lw=LW, z=2, ec="black"):
    ax.add_patch(Rectangle((x, y), w, h, fc=fc, ec=ec, lw=lw, hatch=hatch, zorder=z))


def arrow(x0, y0, x1, y1, ms=5, z=3):
    ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=ms, lw=LW, color="black",
                                 shrinkA=0, shrinkB=0, zorder=z))


def line(xs, ys, lw=LW, color="black", z=1.5):
    ax.plot(xs, ys, color=color, lw=lw, zorder=z, solid_capstyle="butt", solid_joinstyle="miter")


def plus(x, y, r=0.7):
    ax.add_patch(Circle((x, y), r, fc="white", ec="black", lw=LW, zorder=4))
    line([x - r * 0.62, x + r * 0.62], [y, y], z=5); line([x, x], [y - r * 0.62, y + r * 0.62], z=5)


def T(x, y, s, fs=7, **kw):
    ax.text(x, y, s, fontsize=fs, zorder=6, **kw)


def subcaption(x, s):
    T(x, 0.9, s, fs=8, ha="center", va="center")


# ------------------------------------------------------------------ (a) vocabulary extension
L = 1.2
T(L, 46.6, "Input", fs=6.4, color="#555", va="center")
T(L, 44.5, "ꯑꯩ ꯃꯅꯤꯄꯨꯔꯗꯒꯤ ꯂꯥꯛꯂꯤ꯫", fontproperties=MAYEK, fs=9.5, va="center")
T(L, 42.4, "`I am coming from Manipur.'", fs=6.4, va="center", style="italic", color="#444")

T(L, 39.8, "Qwen3.5 tokenizer: 51 byte-level tokens", fs=6.8, va="center")
bw, bh = 1.42, 1.15
for i in range(51):
    r, c = divmod(i, 17)
    rect(L + c * 1.72, 37.3 - r * 1.6, bw, bh, GREY, hatch=HATCH, lw=0.35)
T(L, 32.0, "+ 16,384 Meitei Mayek merges: 4 tokens", fs=6.8, va="center")
x = L
for piece, w in (("ꯑꯩ", 3.4), ("ꯃꯅꯤꯄꯨꯔꯗꯒꯤ", 10.6), ("ꯂꯥꯛꯂꯤ", 6.4), ("꯫", 2.0)):
    box(x, 28.0, w, 2.5, fc="#FCE6D4", ec=NEW, lw=0.8, r=0.3)
    T(x + w / 2, 29.25, piece, fontproperties=MAYEK, fs=8, ha="center", va="center")
    x += w + 0.6

T(L, 25.2, r"Embedding $E \in \mathbb{R}^{|V| \times d}$, shared with the output head", fs=6.8, va="center")
ex, ey, ew, eh = L, 11.4, 9.0, 10.6
split = ey + eh * 0.27
rect(ex, split, ew, ey + eh - split, FROZEN)
rect(ex, ey, ew, split - ey, NEW)
for k in range(1, 9):
    yy = split + (ey + eh - split) * k / 9
    line([ex, ex + ew], [yy, yy], lw=0.25, color="#7a8ea3", z=3)
for k in range(1, 3):
    yy = ey + (split - ey) * k / 3
    line([ex, ex + ew], [yy, yy], lw=0.25, color="#8a4a1a", z=3)
T(ex + ew / 2, ey + eh + 0.9, r"$d = 2048$", fs=6.3, ha="center", va="center")
T(ex + ew + 1.0, (split + ey + eh) / 2, "248,320 rows\n(Qwen3.5, unchanged)", fs=6.4, va="center", linespacing=1.3)
T(ex + ew + 1.0, (ey + split) / 2, "16,384 new rows", fs=6.4, va="center", color="#B4561A")
T(L, 8.4, "Each new row starts as the mean of its byte pieces:", fs=6.6, va="center")
T(L, 5.2, r"$\mathbf{e}_t = \frac{1}{k}\sum_{j=1}^{k} \mathbf{e}_{b_j}, \qquad t = b_1 b_2 \cdots b_k$", fs=8.5,
  va="center")
subcaption(16.5, "(a) Vocabulary extension")

# ------------------------------------------------------------------ (b) decoder
cx, bwid = 50.0, 15.0
x0 = cx - bwid / 2
T(cx, 3.6, "Input tokens", ha="center", va="center", fs=7)
arrow(cx, 4.3, cx, 5.2)
box(x0, 5.2, bwid, 2.0, r"Embedding $E$", fc=EMB)
arrow(cx, 7.2, cx, 8.6)

GX0, GX1 = x0 - 3.4, x0 + bwid + 5.2          # the repeated group
RX = x0 - 1.6                                   # x of the residual paths


def sublayer(y, label, fc, h):
    """pre-norm sublayer with a residual connection; y is where its input arrives. Returns the output y."""
    arrow(cx, y, cx, y + 0.6)
    box(x0 + 1.2, y + 0.6, bwid - 2.4, 1.1, "RMSNorm", fc=NORM, fs=5.8, r=0.25)
    arrow(cx, y + 1.7, cx, y + 2.3)
    box(x0, y + 2.3, bwid, h, label, fc=fc, fs=6.8)
    top = y + 2.3 + h
    py = top + 1.2
    arrow(cx, top, cx, py - 0.7)
    plus(cx, py)
    line([cx, RX, RX], [y + 0.3, y + 0.3, py])
    arrow(RX, py, cx - 0.7, py)
    return py + 0.7


y = 8.6
iy0 = y - 0.15
y = sublayer(y, "Gated DeltaNet\n(linear attention)", LIN, 2.6)
y = sublayer(y, "Feed-forward (SwiGLU)", FFN, 2.1)
iy1 = y + 0.25
y += 0.6
arrow(cx, y - 0.6, cx, y)
y = sublayer(y, "Gated attention\n(full, grouped-query)", ATT, 2.6)
y = sublayer(y, "Feed-forward (SwiGLU)", FFN, 2.1)
gy0, gy1 = 7.95, y + 0.5
box(GX0, gy0, GX1 - GX0, gy1 - gy0, fc=GREY, lw=LW, r=0.9, z=0.5)
box(x0 - 2.6, iy0, bwid + 5.4, iy1 - iy0, fc="none", ls=(0, (3, 2)), lw=0.5, r=0.6, z=0.8)
T(x0 + bwid + 3.2, (iy0 + iy1) / 2, r"$\times 3$", fs=7.5, va="center")
T(GX0 - 0.9, (gy0 + gy1) / 2, r"$\times 6$", fs=9.5, ha="right", va="center")

arrow(cx, y, cx, gy1 + 1.0)
box(x0 + 1.2, gy1 + 1.0, bwid - 2.4, 1.1, "RMSNorm", fc=NORM, fs=5.8, r=0.25)
arrow(cx, gy1 + 2.1, cx, gy1 + 2.8)
box(x0, gy1 + 2.8, bwid, 2.0, r"Output head $E^{\top}$", fc=EMB)
arrow(cx, gy1 + 4.8, cx, gy1 + 5.8)
T(cx, gy1 + 6.6, "Next-token probabilities over 264,320 tokens", ha="center", va="center", fs=6.8)

# hyper-parameters as margin notes
NX = GX1 + 0.9
for yy, s in ((13.0, "16 heads\n$d_h = 128$\nconv. kernel 4"), (19.0, "hidden 6,144"),
              (26.3, "8 query heads\n2 key-value heads\n$d_h = 256$"), (32.5, "hidden 6,144"),
              (6.2, "24 layers\n$d = 2048$\n1.9 B params")):
    T(NX, yy, s, fs=5.9, va="center", color="#333", linespacing=1.25)
subcaption(50.0, "(b) MeiteiLon-2B decoder (Qwen3.5-2B)")

# ------------------------------------------------------------------ (c) training
TX = 74.0


def mini(y, stage1):
    """[E] [decoder] [E^T]; orange = trained, hatched blue = frozen. The bottom strip of E is the new rows."""
    fc, ht = (FROZEN, HATCH) if stage1 else (NEW, None)
    for xx in (TX, TX + 11.6):
        rect(xx, y + 0.9, 2.2, 2.2, fc, hatch=ht)
        rect(xx, y, 2.2, 0.9, NEW)
    for k in range(6):
        rect(TX + 3.15 + k * 1.37, y, 1.05, 3.1, fc, hatch=ht)
    T(TX + 1.1, y - 0.8, "$E$", fs=6, ha="center", va="center")
    T(TX + 7.0, y - 0.8, "decoder", fs=6, ha="center", va="center")
    T(TX + 12.7, y - 0.8, r"$E^{\top}$", fs=6, ha="center", va="center")


def stage(y, title, lines, stage1=False):
    T(TX, y + 4.6, title, fs=7.2, va="center")
    mini(y, stage1)
    for i, s in enumerate(lines):
        T(TX + 15.3, y + 2.6 - i * 1.4, s, fs=6.3, va="center", color="#222")


stage(40.4, r"Stage 1: embedding alignment", ["new rows of $E$ only", "400 steps"], stage1=True)
arrow(TX + 7.0, 38.8, TX + 7.0, 37.2)
stage(29.8, r"Stage 2: continued pretraining", ["all weights", "200 M tokens", "sequence length 2,048"])
mix = [(10, "#5B8C5A"), (46, "#E8833A"), (2, "#8C6BB1"), (12, "#4F7CAC"), (20, "#9A9A9A"), (10, "#CFCFCF")]
bx, by, bwm = TX, 26.0, 32.0
acc = 0
for pct, col in mix:
    rect(bx + bwm * acc / 100, by, bwm * pct / 100, 1.0, col, lw=0.3, ec="white")
    acc += pct
rect(bx, by, bwm, 1.0, "none", lw=0.4, z=3)
T(bx, 24.6, "Meitei Mayek 58% (native 10, transliterated 46, bilingual 2)", fs=5.7, va="center", color="#333")
T(bx, 23.4, r"parallel English$\leftrightarrow$Manipuri 12%, English 20%, math 10%", fs=5.7, va="center", color="#333")
arrow(TX + 7.0, 22.2, TX + 7.0, 20.6)
stage(13.2, r"Stage 3: instruction tuning", ["all weights, 88 K examples", "instructions 51 K", "translation 30 K, math 6 K"])

ly = 6.6
rect(TX, ly, 1.8, 1.2, NEW)
T(TX + 2.4, ly + 0.6, "trained", fs=6.3, va="center")
rect(TX + 8.6, ly, 1.8, 1.2, FROZEN, hatch=HATCH)
T(TX + 11.0, ly + 0.6, "frozen", fs=6.3, va="center")
T(TX, 4.4, "One A100 80 GB, about 10 hours in total.", fs=6.3, va="center", color="#333")
subcaption(90.5, "(c) Training")

for xs in (34.0, 72.6):
    line([xs, xs], [2.6, 47.4], lw=0.3, color="#c4c4c4")

for ext in ("png", "pdf"):
    fig.savefig(HERE / f"architecture.{ext}", dpi=360, facecolor="white")
print("wrote", HERE / "architecture.png")
