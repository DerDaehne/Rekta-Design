#!/usr/bin/env python3
"""Builds the font files Rekta ships from the upstream Figtree variable font.

    python3 scripts/make-fonts.py <Figtree[wght].ttf>

Needs fontTools and brotli (nix shell nixpkgs#python3Packages.fonttools nixpkgs#python3Packages.brotli).
The unicode ranges are scripts/font-ranges.json, which the build reads for rekta.fonts.css too.
The source must match the pinned SHA-256 (NOTICE names where it comes from). Writes
  site/fonts/figtree/figtree-latin-wght.woff2, figtree-latin-ext-wght.woff2   the web's variable files, weights 300 to 700
  core/fonts/figtree-{300,400,500,600}.ttf                                    rekta-core's static Latin instances, no hinting
Every OpenType feature the font has stays in (tnum, pnum, ss01, ss02).
"""
import hashlib, json, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

SOURCE_SHA256 = "26ad3db9b31ff7dde67a91ff515d022d2f495cd506590699cf264f0bfe6fb714"
RANGES = json.loads((Path(__file__).resolve().parent / "font-ranges.json").read_text())
CORE_WEIGHTS = (300, 400, 500, 600)
root = Path(__file__).resolve().parent.parent


def build(source, unicodes, out, wght, flavor=None, hinting=True):
    """Subsets first: fontTools' subsetter fails on a font that was instanced before."""
    font = TTFont(source, recalcTimestamp=False)
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.hinting = hinting
    s = subset.Subsetter(opts)
    s.populate(unicodes=subset.parse_unicodes(unicodes))
    s.subset(font)
    font = instancer.instantiateVariableFont(font, {"wght": wght}, updateFontNames=False)
    font.flavor = flavor
    out.parent.mkdir(parents=True, exist_ok=True)
    font.save(out)
    print(out.relative_to(root), out.stat().st_size)


def main(source):
    if hashlib.sha256(Path(source).read_bytes()).hexdigest() != SOURCE_SHA256:
        sys.exit(f"SOURCE_MISMATCH: {source} is not the pinned Figtree[wght].ttf; fetch it as NOTICE says")
    for name, unicodes in RANGES.items():
        build(source, unicodes, root / "site/fonts/figtree" / f"figtree-{name}-wght.woff2", (300, 700), flavor="woff2")
    for weight in CORE_WEIGHTS:
        build(source, RANGES["latin"], root / "core/fonts" / f"figtree-{weight}.ttf", weight, hinting=False)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: make-fonts.py <Figtree[wght].ttf>")
    main(sys.argv[1])
