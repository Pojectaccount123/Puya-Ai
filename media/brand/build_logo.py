"""Build the MeiteiLon AI logo files (SVG, letters converted to outlines).

    python media/brand/build_logo.py

The mark is the Meitei Mayek letter ꯃ (Mai, the first letter of Meitei) on a red disc. The wordmark is
Inter Display Bold (SIL OFL) and the letter comes from Noto Sans Meetei Mayek (SIL OFL); both are
converted to paths so the files need no fonts.
"""
from __future__ import annotations

from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
MAYEK = HERE.parent / "fonts" / "NotoSansMeeteiMayek.ttf"
INTER = Path("/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf")

RED, INK, PAPER = "#B4232A", "#141414", "#F4F1EA"
RED_ON_DARK = "#E5545A"          # same red, lifted so "AI" reads on a dark background


def fmt(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".")


def draw(ttf: TTFont, glyph: str, scale: float, tx: float, ty: float) -> str:
    """Path data of one glyph, scaled, flipped to SVG's y-down and moved to (tx, ty) = its origin."""
    pen = SVGPathPen(ttf.getGlyphSet(), ntos=fmt)
    ttf.getGlyphSet()[glyph].draw(TransformPen(pen, (scale, 0, 0, -scale, tx, ty)))
    return pen.getCommands()


def mayek_letter(cx: float, cy: float, height: float) -> str:
    """The letter ꯃ, `height` tall, centred on (cx, cy) by its outline (not its font box)."""
    f = TTFont(MAYEK)
    g = f.getBestCmap()[0xABC3]
    bp = BoundsPen(f.getGlyphSet()); f.getGlyphSet()[g].draw(bp)
    x0, y0, x1, y1 = bp.bounds
    s = height / (y1 - y0)
    return draw(f, g, s, cx - s * (x0 + x1) / 2, cy + s * (y0 + y1) / 2)


def shaped(text: str, size: float, tracking: float = -0.03):
    """[(path-builder, advance)] for `text` in Inter Display Bold, kerned, with letter-spacing `tracking` em."""
    blob = hb.Blob.from_file_path(str(INTER)); face = hb.Face(blob); font = hb.Font(face)
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
    hb.shape(font, buf, {"kern": True, "liga": False, "cv08": True})   # cv08: capital I with serifs, so "AI" cannot read as "Al"
    ttf = TTFont(INTER); order = ttf.getGlyphOrder(); upem = face.upem; s = size / upem
    out, x = [], 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        out.append((order[info.codepoint], x + pos.x_offset * s))
        x += pos.x_advance * s + tracking * size
    return ttf, out, x - tracking * size, s


def wordmark(x: float, baseline: float, size: float, color1: str, color2: str):
    """'MeiteiLon' + ' AI' as two-colour outline paths. Returns (svg, width, cap_height)."""
    ttf, glyphs, width, s = shaped("MeiteiLon AI", size)
    split = len("MeiteiLon ")                      # glyphs 0..8 are 'MeiteiLon', 9 is the space, 10.. is 'AI'
    a = "".join(draw(ttf, g, s, x + gx, baseline) for g, gx in glyphs[:split - 1])
    b = "".join(draw(ttf, g, s, x + gx, baseline) for g, gx in glyphs[split:])
    cap = ttf["OS/2"].sCapHeight * s
    return f'<path fill="{color1}" d="{a}"/><path fill="{color2}" d="{b}"/>', width, cap


def svg(w: float, h: float, body: str, title: str = "MeiteiLon AI") -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {fmt(w)} {fmt(h)}" width="{fmt(w)}" height="{fmt(h)}" '
            f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n')


def mark_body(cx: float, cy: float, d: float, disc: str = RED, letter: str = "#FFFFFF") -> str:
    return (f'<circle cx="{fmt(cx)}" cy="{fmt(cy)}" r="{fmt(d / 2)}" fill="{disc}"/>'
            f'<path fill="{letter}" d="{mayek_letter(cx, cy, d * 0.44)}"/>')


def horizontal(dark: bool) -> str:
    d, gap, pad = 160.0, 46.0, 40.0
    size = 118.0
    ink, ai = (PAPER, RED_ON_DARK) if dark else (INK, RED)
    probe, width, cap = wordmark(0, 0, size, ink, ai)
    x0 = pad + d + gap
    word, _, _ = wordmark(x0, pad + d / 2 + cap / 2, size, ink, ai)
    return svg(x0 + width + pad, d + 2 * pad, mark_body(pad + d / 2, pad + d / 2, d) + word)


def on_red() -> str:
    d, gap, pad, size = 160.0, 46.0, 40.0, 118.0
    probe, width, cap = wordmark(0, 0, size, "#FFFFFF", "#FFFFFF")
    x0 = pad + d + gap
    word, _, _ = wordmark(x0, pad + d / 2 + cap / 2, size, "#FFFFFF", "#FFFFFF")
    return svg(x0 + width + pad, d + 2 * pad, mark_body(pad + d / 2, pad + d / 2, d, disc="#FFFFFF", letter=RED) + word)


def stacked(dark: bool) -> str:
    d, gap, pad, size = 220.0, 56.0, 60.0, 100.0
    ink, ai = (PAPER, RED_ON_DARK) if dark else (INK, RED)
    _, width, cap = wordmark(0, 0, size, ink, ai)
    w = max(width, d) + 2 * pad
    word, _, _ = wordmark((w - width) / 2, pad + d + gap + cap, size, ink, ai)
    return svg(w, pad + d + gap + cap + pad, mark_body(w / 2, pad + d / 2, d) + word)


def avatar() -> str:
    """Square, full-bleed red with the letter inside the circle-crop safe zone (profile pictures)."""
    s = 1024.0
    return svg(s, s, f'<rect width="{fmt(s)}" height="{fmt(s)}" fill="{RED}"/>'
                     f'<path fill="#FFFFFF" d="{mayek_letter(s / 2, s / 2, s * 0.40)}"/>')


files = {
    "meiteilon-mark.svg": svg(512, 512, mark_body(256, 256, 512)),
    "meiteilon-logo.svg": horizontal(dark=False),
    "meiteilon-logo-dark.svg": horizontal(dark=True),
    "meiteilon-logo-on-red.svg": on_red(),
    "meiteilon-logo-stacked.svg": stacked(dark=False),
    "meiteilon-logo-stacked-dark.svg": stacked(dark=True),
    "meiteilon-avatar.svg": avatar(),
}
for name, text in files.items():
    (HERE / name).write_text(text, encoding="utf-8")
    print(name, len(text), "bytes")
