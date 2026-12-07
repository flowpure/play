# PLAY Next — end-of-day handoff (7 December 2026)

## Product constraints

- Existing PLAY Advanced mechanics and UI are the baseline. Do not remake a simplified chess app.
- Source text and final game UI **English first**; German translation after content is stable.
- The visual direction is the approved T010 After-Age top-down pixel-art scene.
- The **original** aligned T010 image is staged in this branch and must be approved in-game before it is merged to the public branch.
- Final figure art, cards, and UI visuals require collaborative review. Do not present technical placeholder sprites as final art.
- Do not change files under `chess/`. Keep the public site's existing artwork untouched until approval.

## Completed this workblock

1. **Advanced is now the default at public `/play-next/`**, with `?classic` as a working opt-out in the source; only the copied Play Next entry/game files changed, not the existing `/chess/` page.
2. **Friendly English WIP modal** remains on every page visit; no stored acknowledgment; only Okay closes it.
3. **Geometry contract:** `visual/geometry.js` defines 8×8 tiles, 48px each, a 384px board and the 557px T010 image with offset (84, 89), for both board orientations.
4. **T010 adapter:** `visual/t010.js` uses that shared geometry. It checks the original image size and falls back to the existing board if the image is missing or malformed.
5. **Pixel display:** the visual CSS places the scene at native proportional coordinates and prioritizes nearest-neighbour scaling.
6. **Optional game diagnostics:** `?audit=1` shows grid lines and a live, non-interactive layout report inside the development build.
7. **Regression test files:** `tests/entry-mode.test.js`, `tests/geometry.test.js`, `tests/advanced-core.test.js`. Run with `npm test` from `play-next/` (no install or build step).
8. The aligned T010 image used here was compared with the source asset: **identical SHA-256** `843d97b397584ace76f1ab6dab47426ebee0ada696a1e9ed2ed44c3a71ecb82d`. Native dimensions 557×557; coordinate arithmetic independently verified for all 128 square/orientation combinations.
9. **Public art remains unchanged:** `main` does not contain T010, and its visual adapter requires an explicit preview flag; the dev branch contains the real asset.

## Still open, not represented as passed

- The Node tests were added and syntax/logic reviewed, but **not executed against a local checkout of the full GitHub repository** in this environment.
- A full Chrome/Firefox/Safari hands-on test of the actual Advanced UI has not been completed because browser network access to the site was blocked in the execution environment.
- Validate a white and a black game, legal move selection, drag, capture, promotion, card use, class ability, grave, vortex, undo, restart, and screen reader access.
- Check responsive geometry at desktop, 768px, 430px, and 375px widths; run `?audit=1`; check both orientations.
- Review actual image+cards+figures visual cohesion before public release.

## How to test the development branch locally

1. In GitHub, select **play-next-development** and download the ZIP of that branch.
2. Unzip it, open a terminal at the repository root, and run `python3 -m http.server 8000`.
3. Open `http://localhost:8000/play-next/`. Advanced is the default.
4. Use `http://localhost:8000/play-next/?audit=1` to see the geometric diagnostics; dismiss the WIP notice with Okay.
5. Run `cd play-next && npm test` in another terminal. No `npm install` is needed.
6. Compare against `http://localhost:8000/chess/?advanced` for functionality.
7. Do not merge any visual changes before joint approval.

## Naming / hosting note

**Git branch name and public URL path are independent.** Renaming `play-next-development` later does not change `play.cnud.me/play-next/`. The URL segment comes from the folder `play-next/` on the Pages publishing branch.

When the final public name has been chosen:
1. Rename the development branch via GitHub Branches as needed, and update any local checkouts and scripts. No open pull requests were found at this handoff.
2. Copy/move `play-next/` into the chosen directory **in the intended release branch**, preserving relative links and assets.
3. Check all URLs, favicon, app references, and the original `/chess/` link before publishing.
4. Decide whether the former `/play-next/` path should redirect or become unavailable; remove the old directory if an old public path is not wanted. No final slug has been chosen yet.

## Next actual block

**Advanced visual integration review**, in the development branch:
- inspect T010 board positioning in a real browser,
- capture screenshots of both orientations and the card layout,
- correct any actual occlusion/scale/hit-test problems without editing the engine,
- only then create and review first final-quality figure and card assets with the user.
