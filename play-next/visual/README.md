# Visual adapter — T010 integration

PLAY Next keeps the entire existing chess application. The visual integration is separate.

- `geometry.js` — immutable geometry contract (557px scene, 384px board, 84/89 offset). Provides coordinate conversions in both orientations; does not change the engine.
- `t010.js` — verifies and inserts the exact approved PNG, falling back to the original board on asset errors.
- `t010.css` — positions the arena behind the live board with nearest-neighbour scaling and applies **development-only** visual adjustments.
- `audit.js` — opt-in diagnostics on `?audit=1`. Adds 8×8 debug lines and checks board/arena rectangles. Never modifies move state or pointer targets.
- `wip.js` and `wip.css` — friendly English early-access modal shown once per page visit, dismissible only via **Okay**.

No artwork is generated here. The original game's class, card, effect, AI and input code is preserved.

## Safe review

On a local checkout, serve the repo root with `python3 -m http.server 8000` and open:
- `http://localhost:8000/play-next/` — Advanced with T010 (development branch only)
- `http://localhost:8000/play-next/?audit=1` — T010 plus debug grid
- `http://localhost:8000/play-next/?classic` — original Classic fallback
- `http://localhost:8000/play-next/advanced/test.html` — existing Advanced perft/class tests

The GitHub Pages site serves `main`, **not** the development branch. Do not publish or merge the new artwork without joint approval.
