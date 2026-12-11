# Lunch Rush

A cooking management game in the browser: can you survive the lunch rush at a real restaurant?

**New here? Start with [PROJECT.md](PROJECT.md)** for the vision, decisions and workflow. Work is tracked in [GitHub Issues](https://github.com/Chenbisan/-lunchrush/issues).

First up: **Cali Mike's**, a sub shop where every sub's meat and cheese is sliced to order.

## Run it

A static site: no server. Requires Node 22+.

```bash
npm install
```

```bash
npm run dev        # http://localhost:5173
```

```bash
npm test           # vitest: orders, building and scoring, shift pacing, survivability
```

```bash
npm run build      # static site in dist/
```

Pushing to `main` runs `.github/workflows/pages.yml`: typecheck, test, build, deploy to GitHub Pages (Settings → Pages → Source must be **GitHub Actions**).

## Layout

| Path | What |
|---|---|
| `src/game/types.ts` | Restaurant, menu, order and shift-tuning types |
| `src/game/engine.ts` | The shift: arrivals, patience, slicer, boards, actions, scoring. Pure logic, no DOM |
| `src/game/restaurants/` | One file per restaurant (pure data) plus `index.ts`, the title-screen list |
| `src/client/ui/shift.ts` | The shift screen: counter, boards, stations |
| `src/client/ui/screens.ts` | Title and results screens, best-shift storage |
| `tests/bot.ts` | Scripted player used by the survivability tests |

## Adding a restaurant

1. Copy `src/game/restaurants/caliMikes.ts`, set its ingredients, menu, house style and `shift` tuning. Use our own names: no real brand names, logos or slogans.
2. Add it to `src/game/restaurants/index.ts`.
3. Add survivability tests like the Cali Mike's ones in `tests/engine.test.ts`. Tune `shift` until a steady bot survives every seed and a slow one mostly doesn't.
4. If its workflow needs a new kind of station (a grill, a fryer, a drink line), add it to the engine with tests first.

## Versioning

The version shows bottom-left on the title screen and opens the changelog. With every published update, bump `APP_VERSION` in `src/client/version.ts` and add a matching `## <version> — <YYYY-MM-DD>` entry at the top of `CHANGELOG.md`. `tests/version.test.ts` fails the build if they disagree.

## Controls

Tap everything. On desktop: **Space** take order · **1**/**2** pick a board · **W** wrap · **S** serve · **P** or **Esc** pause. Switching tabs pauses the shift.
