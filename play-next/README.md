# PLAY · work in progress

**One active test/build page:** https://play.cnud.me/play-next/

PLAY now has an **After Age Base Screen V1**: compact desktop composition, T010 terrain, the original interactive Advanced card fan, a fixed relic console for the existing card/unit inspector, match history and real game controls. No new final figure art has been introduced. The original chess logic, abilities and animations remain in place.

- Every visit shows a friendly English work-in-progress note; use **Okay** to continue.
- `?classic` opens Classic chess instead of the Advanced mechanics.
- `?audit=1` shows an optional coordinate/debug overlay to check the T010 board geometry. It does not change gameplay.
- The arena is 557×557 original pixels; board at x=84, y=89, 8×8 tiles, 48px each.
- The existing game under `/chess/` is unchanged.

## Next visual tasks

1. Visually review **Base Screen V1** on the live page: panel proportions, actual card inspector, fan hover, readability and T010/figure cohesion.
2. Refine only necessary layout details (desktop first), then begin joint design of the final Elfenbein/Obsidian figure family.
3. Jointly develop and approve final Elfenbein/Obsidian figures, card art and UI details.
4. Address mobile layout and **visible animations** deliberately, without removing effects.
5. On completion, choose the final public name/path, build a polished start interface, remove the WIP notice, and localize the English UI into German.

The public path `/play-next/` is provisional and independent of any Git branch name. We are now working **directly under `play-next/` on `main`**; the older development branch is not the active workflow.

## Checks

From `play-next/` run `npm test` (Node.js; no build step or npm install required). The optional `advanced/test.html` includes the existing engine regression scenarios.

**Status:** The exact copied Advanced engine has passed rule/identity/card/capture/vortex checks. The T010 geometry has passed the isolated Chromium layout check. A complete browser playthrough of the actual combined site is still needed before treating it as finished.
