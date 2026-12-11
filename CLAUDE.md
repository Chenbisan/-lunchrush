# Notes for AI assistants

Read [PROJECT.md](PROJECT.md) first (vision, decisions, workflow), then [README.md](README.md) (how to run, build and add a restaurant). Track all work in [GitHub Issues](https://github.com/Chenbisan/-lunchrush/issues); don't keep separate to-do lists in markdown.

House rules:
- Every published update: bump `APP_VERSION` in `src/client/version.ts` and add a player-facing entry at the top of `CHANGELOG.md` (`MAJOR.MINOR.PATCH` + `a`/`b` stage letter).
- Pushing to `main` deploys to GitHub Pages. Reference the issue in the fixing commit (`Fixes #N`).
- Run `npm run typecheck` and `npm test` before pushing. Game rules live in `src/game/` (pure TypeScript, no DOM) and get tests. A new restaurant or a balance change must keep the survivability tests in `tests/engine.test.ts` passing: a steady scripted player (`tests/bot.ts`) survives every seed, a very slow one mostly doesn't.
- Restaurants are modelled on real ones (workflow, station layout, how a rush feels) but use **our own names, menu item names and look**: no real logos, trademarks, slogans or trade dress.
- Keep it lean: no new dependencies or frameworks unless clearly worth it.
- **Preview before generating art.** For any art change, first show a free mockup and get approval. Never iterate on paid image generation without the owner seeing the direction. No text baked into generated images. Log every generated image.
- Never commit, echo or ask for API keys. Keys live in the cloud environment's network secrets.

## Graphify (codebase knowledge graph)

This repo uses [graphify](https://github.com/Graphify-Labs/graphify) (PyPI `graphifyy`, Apache-2.0) so assistants can query the code's structure instead of re-reading files.

- **Install if `/graphify` isn't available** (Python 3.11+ and [uv](https://docs.astral.sh/uv/)): `uv tool install graphifyy`, then `graphify install --platform claude`.
- **Claude Code cloud sessions:** if the session's environment has no graphify setup script, propose adding this one with `update_environment` (the owner approves it once; every later session on that environment gets graphify):
  ```bash
  # graphify: knowledge-graph skill for Claude Code (https://github.com/Graphify-Labs/graphify)
  export PATH="$HOME/.local/bin:$PATH"
  command -v uv >/dev/null || pip install --quiet uv || true
  uv tool install --quiet --upgrade graphifyy || true
  graphify install --platform claude || true
  ```
  If the environment already has a setup script, append these lines rather than replacing it.
- **Use it:** build or refresh the graph with `/graphify .` (output goes to `graphify-out/`, which is git-ignored here). For architecture or "where/how does X work" questions, try `/graphify query "…"`, `/graphify path "A" "B"` or `/graphify explain "X"` before broad file reads.
- Code is parsed locally; docs, PDFs and images are read by Claude and use model tokens. Graphify Cloud (the paid hosted version it advertises) isn't needed.
