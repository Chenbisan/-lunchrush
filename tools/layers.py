#!/usr/bin/env python3
"""Prepare, generate and check painted shop layers (dev-time only).

Each layer has a text-free layout crop in art/refs/layers/<id>.png (from
tools/mockup-layers.ts) and a description in art/prompts/layers.json.

  python3 -I tools/layers.py prep <id>...   # magenta-padded ref + prompt; prints the gen command
  python3 -I tools/layers.py gen <id>...    # prep, then generate one image each (paid, logged)
  python3 -I tools/layers.py key <id>...    # cut out the latest raw image, size it, score it

`key` keys out the magenta background, trims, resizes to the layer's in-game size and
scores the silhouette against the mockup (IoU, 1.0 = identical outline). It writes the
game sprite to art/layers/<id>.png and a side-by-side check to art/layers/review/<id>.png.
"""
import json, math, pathlib, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
REFS = ROOT / "art" / "refs" / "layers"
PROMPTS = ROOT / "art" / "prompts"
RAW = ROOT / "art" / "layers" / "raw"
OUT = ROOT / "art" / "layers"
REVIEW = OUT / "review"
MAGENTA = (255, 0, 255)
ASPECTS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]
PAD = 16  # tools/mockup-layers.ts pads each crop by this many px


def spec(lid: str) -> dict:
    return json.loads((PROMPTS / "layers.json").read_text())[lid]


def mockup_alpha(lid: str) -> Image.Image:
    """The layer's outline at in-game size (crop padding removed)."""
    im = Image.open(REFS / f"{lid}.png").convert("RGBA")
    return im.crop((PAD, PAD, im.width - PAD, im.height - PAD)).getchannel("A").point(lambda a: 255 if a > 0 else 0)


def nearest_aspect(w: int, h: int) -> str:
    r = w / h
    return min(ASPECTS, key=lambda a: abs(math.log(r / (int(a.split(":")[0]) / int(a.split(":")[1])))))


def prep(lid: str) -> tuple[pathlib.Path, pathlib.Path, str]:
    s = spec(lid)
    crop = Image.open(REFS / f"{lid}.png").convert("RGBA")
    crop = crop.crop((PAD, PAD, crop.width - PAD, crop.height - PAD))
    aspect = nearest_aspect(*crop.size)
    aw, ah = (int(x) for x in aspect.split(":"))
    # Canvas of the output aspect, long edge 1024, prop filling ~84% of it.
    cw, ch = (1024, round(1024 * ah / aw)) if aw >= ah else (round(1024 * aw / ah), 1024)
    k = min(cw * 0.84 / crop.width, ch * 0.84 / crop.height)
    big = crop.resize((round(crop.width * k), round(crop.height * k)), Image.NEAREST)
    canvas = Image.new("RGB", (cw, ch), MAGENTA)
    canvas.paste(big, ((cw - big.width) // 2, (ch - big.height) // 2), big)
    ref = REFS / f"{lid}-gen.png"
    canvas.save(ref)
    tpl = (PROMPTS / "layer-template.txt").read_text()
    prompt = tpl.format(STYLE=(PROMPTS / "style.txt").read_text().strip(), TITLE=s["title"], DESCRIBE=s["describe"], VIEW=s["view"])
    pf = PROMPTS / "layers" / f"{lid}.txt"
    pf.parent.mkdir(parents=True, exist_ok=True)
    pf.write_text(prompt)
    return ref, pf, aspect


def gen(lid: str):
    ref, pf, aspect = prep(lid)
    out = RAW / f"{lid}.png"
    n = 1
    while out.exists():  # keep every attempt
        n += 1
        out = RAW / f"{lid}-v{n}.png"
    style_ref = ROOT / json.loads((PROMPTS / "layers.json").read_text())["_style_ref"]
    cmd = [sys.executable, "-I", str(ROOT / "tools" / "gen_image.py"), "--prompt-file", str(pf), "--out", str(out),
           "--aspect", aspect, "--ref", str(ref), "--ref", str(style_ref)]
    subprocess.run(cmd, check=True)


def latest_raw(lid: str) -> pathlib.Path:
    cands = sorted(RAW.glob(f"{lid}.png")) + sorted(RAW.glob(f"{lid}-v*.png"), key=lambda p: int(p.stem.split("-v")[-1]))
    if not cands:
        sys.exit(f"no raw image for {lid}")
    return cands[-1]


def key(lid: str):
    raw = latest_raw(lid)
    im = Image.open(raw).convert("RGB")
    # Distance from magenta: green channel high or red/blue low means "not background".
    r, g, b = im.split()
    dist = ImageChops.lighter(g, ImageChops.lighter(ImageChops.invert(r), ImageChops.invert(b)))
    alpha = dist.point(lambda d: 0 if d < 60 else 255 if d > 120 else int((d - 60) * 255 / 60))
    alpha = alpha.filter(ImageFilter.MedianFilter(3))
    rgba = im.copy()
    rgba.putalpha(alpha)
    # Despill: pull leftover magenta out of the soft edge.
    px = rgba.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            pr, pg, pb, pa = px[x, y]
            if 0 < pa < 255 or (pa and pr > pg + 40 and pb > pg + 40):
                m = min(pr, pb)
                if m > pg:
                    px[x, y] = (pr - (m - pg) // 2, pg, pb - (m - pg) // 2, pa)
    box = alpha.point(lambda a: 255 if a > 128 else 0).getbbox()
    if not box:
        sys.exit(f"{raw.name}: nothing left after keying")
    target = mockup_alpha(lid)
    sprite = rgba.crop(box).resize(target.size, Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    sprite.save(OUT / f"{lid}.png")

    got = sprite.getchannel("A").point(lambda a: 255 if a > 128 else 0)
    inter = ImageChops.multiply(got, target).histogram()[255]
    union = ImageChops.lighter(got, target).histogram()[255]
    iou = inter / union if union else 0
    bw, bh = box[2] - box[0], box[3] - box[1]
    aspect_err = (bw / bh) / (target.width / target.height) - 1

    # Review: mockup | painted | outline overlay (mockup outline in orange over the painting).
    REVIEW.mkdir(parents=True, exist_ok=True)
    mock = Image.open(REFS / f"{lid}.png").convert("RGBA").crop((PAD, PAD, target.width + PAD, target.height + PAD))
    over = sprite.copy()
    edge = target.filter(ImageFilter.FIND_EDGES).point(lambda a: 255 if a else 0).filter(ImageFilter.MaxFilter(3))
    over.paste((255, 122, 61, 255), (0, 0), edge)
    gap = 24
    sheet = Image.new("RGBA", (target.width * 3 + gap * 4, target.height + gap * 2), (246, 241, 231, 255))
    for i, part in enumerate([mock, sprite, over]):
        sheet.alpha_composite(part, (gap + i * (target.width + gap), gap))
    sheet.save(REVIEW / f"{lid}.png")
    verdict = "good" if iou >= 0.85 and abs(aspect_err) < 0.15 else "check" if iou >= 0.7 else "redo"
    print(f"{lid}: {raw.name}  IoU {iou:.2f}  raw aspect off by {aspect_err:+.0%}  -> {verdict}")


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("prep", "gen", "key"):
        sys.exit(__doc__)
    for lid in sys.argv[2:]:
        if sys.argv[1] == "prep":
            ref, pf, aspect = prep(lid)
            print(f"{lid}: {aspect}  ref {ref.relative_to(ROOT)}  prompt {pf.relative_to(ROOT)}")
        else:
            {"gen": gen, "key": key}[sys.argv[1]](lid)
