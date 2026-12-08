# PLAY / After Age — single public worksite

https://play.cnud.me/play-next/

**V2 live:** a complete new surface around the existing top-down T010 chess arena, with substantial opaque, warm material areas rather than glass panels or repeated texture borders. This is a genuine redesign, not a reskin of V1.

The playable arena is always height-first sized. It retains the original 557×557 T010 art and 384×384/48px chess-grid geometry. The already drawn Vortex lies at the right edge, between board ranks 4 and 5.

Under the arena, the **actual Advanced card-hand DOM** shows the upper portions of three simple cards at a time; more than three can be scrolled horizontally. Clicking one shows its full original rules/graphics in the right-side inspector. Click it again or click outside to dismiss. The hand never overlaps the board.

The right side is one connected found-material slab. Its default shows the actual graveyard state prominently and the smaller Vortex state below. Selecting a unit or card switches the **same area** to details; controls and a small log remain underneath.

The interface develops in English; final German localization is a separate release step. The WIP popup opens on every visit. `?classic` is the fallback to Classic, and `?audit=1` offers grid/arena diagnostics.

`chess/` stays untouched. No new figure art, final cards, or new engine has been created. Original Advanced classes, AI, moves and animations still power the game.

## Verification

Run `npm test` from `play-next/` to test the original Advanced rules and the current V2 surface. Browser inspection of the complete public game, including the 3-card view, pointer controls and mobile animations, remains a separate quality gate.

Next creative milestone: jointly develop the Elfenbein/Obsidian figure families in the top-down world, rather than adding another UI prototype.
