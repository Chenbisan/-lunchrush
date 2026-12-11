# Lunch Rush: project guide

The why behind the project: vision, design intent, decisions and how we work. Read this before contributing.

Elsewhere:
- **[README.md](README.md):** running, building, adding a restaurant, versioning.
- **[GitHub Issues](https://github.com/Chenbisan/-lunchrush/issues):** every bug, cleanup and feature. The single to-do list.
- **[CHANGELOG.md](CHANGELOG.md):** what shipped, written for players.

---

## Vision

A cooking **management** game in the browser, in the family of PlateUp! and Ugoku Sushi Bar, built around one question: **could you survive the lunch rush working at a real restaurant?** Each restaurant is modelled on a real chain's actual workflow (stations, order of assembly, the house shortcuts regulars use, where the bottleneck is), so playing it feels like a real shift.

**Story:** you play **Yina**, a professional restaurant gap filler. When a restaurant gets slammed at lunch, it hires her for the rush, 11 AM to 2 PM, to keep the line moving. Each restaurant is a new gig; the in-game clock runs 11:00 to 2:00.

Made for one player in particular: casual-friendly, desktop browser (WASD + mouse), a shift is a few minutes of real time. Hobby project: no ads, no accounts, no monetization, near-zero running costs.

**Status:** alpha (`0.1.xa`). One restaurant (Cali Mike's), one shift, placeholder art.

## Restaurants

| In game | Modelled on | Core loop |
|---|---|---|
| **Cali Mike's** | A slice-to-order sub shop | Take order → bread → slicer (meat, cheese) → toppings, "Cali Way" → wrap → serve |

Each restaurant is **pure data** (`src/game/restaurants/*.ts`): ingredients, menu, house style, shift tuning. The engine runs any of them. Names, menu items and look are our own; only the workflow is borrowed from the real thing. No real logos, trademarks, slogans or trade dress.

## Design pillars

1. **Real workflow, not real complexity.** Keep each station's real job (slicing is slow and one-at-a-time, so it's the bottleneck), drop the tedium.
2. **Juggling is the game.** Parallel prep boards and timed stations (slicer, wrap) reward starting the next thing while one runs.
3. **Readable under pressure.** The ticket is the checklist: every ingredient ticks off as it lands, and mistakes show in red before you serve.
4. **Tap-first.** Every action is one tap; it must fit and play well on a phone. Keyboard shortcuts on desktop.
5. **Fair and tested.** Every shift is seeded, and a scripted player proves it's survivable (and not trivial) before it ships.

## Key decisions (and why)

| Decision | Why |
|---|---|
| **Web app: TypeScript + Vite, no framework, no game engine** | Runs anywhere with a link, nothing to install. The game is buttons and timers; plain DOM with a tiny `h()` helper is enough. Same stack as Codebreaker's Club. |
| **Static site on GitHub Pages** | Free hosting, no server. Pushing to `main` deploys via GitHub Actions. |
| **Engine is pure logic (`src/game/`), UI is a thin view (`src/client/`)** | Rules are testable without a browser, and a scripted player can play whole shifts in tests. |
| **Seeded RNG per shift** | Reproducible shifts for tests and balancing; later, a "daily shift" everyone plays the same way. |
| **Buttons fire on press (pointerdown)** | Feels instant on phones, and taps aren't lost when the screen redraws mid-tap. |
| **Placeholder art: emoji and CSS** | Ship the game loop first. Real art follows the preview-before-generating rule. |

## Scoring

- Start at 4 stars. **Walkout** −0.5, **turned away** (line full) −0.25, **wrong order** −0.3 (they still pay, no tip). **Perfect order** +0.1 if served with more than half their patience left, otherwise +0.05. Max 5.
- Close with **3 stars or more** to survive. Below **1** the manager sends you home early.
- Tip on a perfect order: 8–25% of the price, scaled by remaining patience.

## How we work

- **Branches and deploys.** `main` is production: every push to `main` runs typecheck, tests and build, then deploys to GitHub Pages (`.github/workflows/pages.yml`).
- **Track work in GitHub Issues.** Reference the issue in the fixing commit (`Fixes #12`).
- **Version every published update.** `MAJOR.MINOR.PATCH` plus a stage letter (`a` alpha, `b` beta, none = release). Bump `APP_VERSION` in `src/client/version.ts` and add a matching entry at the top of `CHANGELOG.md`; a test fails the build if they disagree.
- **Changelog voice.** For players: what changed and why they'd care, short bullets, bold lead-ins, "Fixed:" for fixes.
- **Tests.** Engine behaviour gets a test. Balance changes must keep the survivability tests green.
- **Keep it lean.** Prefer the platform and our own small helpers over dependencies.
