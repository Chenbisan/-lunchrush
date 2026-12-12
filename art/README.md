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
