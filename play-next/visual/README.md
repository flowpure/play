# PLAY / After Age · visual V2

One publicly accessible WIP: https://play.cnud.me/play-next/

- `surface-v2.css`: **the sole active outer style**. Opaque material blocks, readable text, organic stepped-feeling silhouettes, dominant graveyard, smaller vortex, height-first board and simple three-card heads.
- `base-screen.js`: only relocates the already-existing Advanced inspector DOM node into the side surface; not a new game renderer.
- `t010.css` / `t010.js`: existing approved top-down arena, with the original illustrated Vortex at board-right, centered between ranks 4 and 5. Original game squares and FX stay active.
- `geometry.js`: native 557px art, 384px interactive board, offset 84/89, both orientations.
- `wip.js`: English notice on each visit; no stored dismissal.
- `audit.js`: optional alignment diagnostics under `?audit=1`.
- `../assets/fonts/`: self-hosted OFL title fonts; body uses readable system text.

The V1 outer styles and unused metal/paper/void frame tiles were retired, rather than kept stacked under V2. No changes were made to the original `chess/` project. Real browser review is still required to approve visual quality and complete playability.
