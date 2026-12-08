# PLAY · visual integration

There is one active worksite: `https://play.cnud.me/play-next/`. The GitHub Pages site serves `main`.

- `t010-aligned.png` is the approved source image.
- `geometry.js` owns the 557px scene / 384px board alignment and both orientations.
- `t010.js` loads T010 with validation and keeps the existing game as fallback.
- `t010.css` replaces **only** the original generated stone terrain and graffiti; it retains the existing game's cards, buttons, figures, effects and controls.
- `audit.js` is optional and appears with `?audit=1`; it does not change move logic.
- `wip.js` shows the small English notice at each page entry.
- `?classic` is the explicit Classic gameplay fallback.

Mobile layout is secondary for now; motion and effects must be tested rather than disabled when mobile is improved.

Never change `/chess/` for this project. New figure, card and UI visual choices remain subject to joint review. When the game is finished, rename the public directory and remove the WIP notice as part of the final release.
