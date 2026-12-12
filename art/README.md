# Art

Generated with `tools/gen_image.py` (Gemini image models, dev-time only). Every image is logged with an estimated cost in `generation-log.jsonl`.

- `prompts/style-cartoon.txt`, `prompts/style-painted.txt`: style prefixes under test. Prompts start from the chosen style.
- `style-tests/`: the same subjects (Yina + sub shop props sheet, storefront) in both styles, to pick a direction.

Rules: preview the direction with a free mockup first; no text in images (the game draws signs and labels); Yina is described in words only, never from a photo.

## Layered shop art

The shop is painted as separate layers, not one full-room image, so the art matches the walkable floor plan and each station can glow when Yina faces it.

- `tools/mockup-layers.ts` draws the real floor plan (`src/game/shop/layout.ts`) in the 3/4 camera as colour blocks. Run: `NODE_PATH=$(npm root -g) node tools/mockup-layers.ts`.
- Review: `docs/mockups/layers-labeled.png` (whole room) and `docs/mockups/layers-sheet.png` (every layer).
- Generator references (no text): `art/refs/layers-ref.png` and one crop per layer in `art/refs/layers/`. Use only these for layout; use earlier paintings for style only, never layout (the generator copies their mistakes).

### Generating a layer

`python3 -I tools/layers.py gen <id>` builds the prompt from `art/prompts/layer-template.txt` + `art/prompts/layers.json`, sends the magenta-padded mockup crop as image 1 and `art/refs/style-crop.png` as image 2, and keeps every attempt in `art/layers/raw/`. `python3 -I tools/layers.py key <id>` cuts the latest attempt out, sizes it to the floor plan and scores the outline against the mockup (IoU ≥ 0.85 = good). Review sheets land in `art/layers/review/`; `tools/mockup-layers.ts` drops finished layers into `docs/mockups/layers-preview.png`.

Prompting lessons so far:
- Never send an earlier painting as a layout reference: the model copies it, mistakes included.
- Ask for a flat magenta (#FF00FF) background and say nothing on the prop may be magenta. Glass needs an opaque back or interior, or the background shows through.
- Name the projection in plain words: "straight-on projection of classic 2D top-down RPG furniture: horizontal edges horizontal, vertical edges vertical, no isometric angle, side faces never shown." "60 degrees down" alone gave an isometric fountain.
- A plain block in the mockup gets a guessed shape. Put the sub-parts in the mockup (machine on counter, nozzle strip, cup stack) and name them by colour in the description.
