"""Makes the small Playfair files in app/fonts from Google's latin file.

Splits it in two without touching the outlines, both axes or the kerning:
  playfair-core.woff2        letters, accents, digits and signs the site uses (preloaded)
  playfair-latin-rest.woff2  the other characters, fetched only when a page shows one
Dropped: OpenType features a browser only applies on request and the site never
requests (fractions, lining/proportional figures). `tnum` stays (tabular-nums).

Needs `pip install fonttools brotli`. Usage: python3 scripts/build-fonts.py <google-latin.woff2>
The printed ranges belong in app/layout.tsx (core) and app/fonts.css (rest).
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FEATURES = ["calt", "ccmp", "liga", "locl", "rlig", "tnum", "kern", "mark", "mkmk"]
CORE = set(range(0x20, 0x7F)) | {
    ord(c) for c in "ÀÂÄÇÈÉÊËÎÏÔÖÙÛÜàáâäçèéêëíîïñóôöùúûüŒœÆæß" "\u00a0«»·•×©®°–—‘’“”„…€½²−"
}
OUT = Path(__file__).resolve().parent.parent / "app" / "fonts"


def css_ranges(codes):
    codes, parts = sorted(codes), []
    start = prev = codes[0]
    for c in codes[1:] + [None]:
        if c is not None and c == prev + 1:
            prev = c
            continue
        parts.append(f"U+{start:04X}" + (f"-{prev:04X}" if prev > start else ""))
        start = prev = c
    return ", ".join(parts)


def build(source, name, codes):
    font = TTFont(source)
    options = subset.Options()
    options.layout_features = FEATURES
    options.name_IDs = ["*"]  # copyright and licence (SIL OFL 1.1) stay in the file
    options.notdef_outline = True
    # Without the glyph names Chrome on a Mac draws the text a hair lighter than
    # with Google's file; they cost about 1 KB.
    options.glyph_names = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(OUT / name)
    print(name, (OUT / name).stat().st_size, "bytes\n ", css_ranges(codes))


source = sys.argv[1]
available = set(TTFont(source).getBestCmap())
build(source, "playfair-core.woff2", CORE & available)
build(source, "playfair-latin-rest.woff2", available - CORE)
