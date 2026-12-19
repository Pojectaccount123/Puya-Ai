# MeiteiLon AI brand

The mark is the Meitei Mayek letter ꯃ (Mai, the first letter of Meitei) in white on a red disc. The
wordmark is set in Inter Display Bold, with the serif capital I so that "AI" cannot be read as "Al".
Both are drawn as outlines, so the SVGs need no fonts.

| file | use |
|---|---|
| `meiteilon-logo.svg` / `.png` | main logo, on light backgrounds |
| `meiteilon-logo-dark.svg` / `.png` | on dark backgrounds |
| `meiteilon-logo-on-red.svg` / `.png` | on the brand red |
| `meiteilon-logo-stacked*.svg` / `.png` | square-ish spaces, light and dark |
| `meiteilon-mark.svg`, `meiteilon-mark-512.png` | the mark alone |
| `meiteilon-avatar.svg`, `meiteilon-avatar-1024.png` | profile pictures (the letter sits inside the circle-crop safe zone) |
| `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png` | website icons |
| `sheet.png` | everything on one page |

Colours: red `#B4232A`, ink `#141414`, paper `#F4F1EA`; on dark backgrounds the "AI" uses `#E5545A`.
The voice assistant adds amber `#F0B44C`.

Keep clear space around the logo equal to the height of the mark's letter, and do not recolour,
stretch or rotate it. Rebuild with `python media/brand/build_logo.py` and
`node media/brand/render_brand.cjs`. The letter comes from Noto Sans Meetei Mayek and the wordmark from
Inter, both under the SIL Open Font License.
