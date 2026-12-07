# PLAY Next — Development and release rules

## Product language

**English is the source language** for all visible game UI: card names, abilities, tooltips, navigation, dialogs, status messages, and accessibility labels. German is a **final localization pass**, not a parallel workstream during visual development. Keep user-facing copy in one place where possible; avoid mixing German fragments into gameplay code.

## Public vs development

- **main / play-next/**: Public early-access version. A small English modal appears on every page entry and can be dismissed with the **Okay** button; it never stores dismissal.
- **play-next-development / play-next/**: Working version. Advanced is the default, with `?classic` as a deliberate opt-out.
- **main / chess/**: Existing live game. Never modify as part of PLAY Next.
- **Art approval**: No newly generated/reconstructed arena, figures, cards, or UI art is promoted to `main` until we review and approve it together.
- A Git branch is **not a private preview host**. To test its contents in the browser, use a local checkout, downloaded build, or a separately authorized preview deployment. The GitHub Pages site still serves `main`.

## Visual source of truth

- **T010** is the approved scene reference. Do not invent a replacement background.
- 8×8 tiles, exactly 48×48 native pixels each; board 384×384 native pixels.
- The currently aligned 557×557 image uses a board origin of x=84, y=89. Verify rather than silently changing these dimensions.
- Render in unified geometry at native size, scale pixel-perfectly with nearest-neighbor.
- Extend the original UI and existing game feedback; do not rebuild simpler parallel interfaces.
- Piece and tombstone demo art is not approved.
- Animation pacing belongs to individual effects; 220 ms per frame is **not** a baseline.

## Active workblock — T010 / Advanced board integration

1. **Done:** The approved aligned T010 source asset is installed in this development branch only.
2. Build an art layer around the existing board element, without changing `Chess.Core` / `Chess.Adv` state.
3. Verify both orientations: a1/h8, cell mapping, pointer hit targets, drag and click.
4. Verify card choice, class gain, ability target, grave, vortex, and undo on the same board.
5. Verify desktop and phone layouts with the surrounding arena extending beyond the playable cells.
6. Make a side-by-side visual review **before** any merge.

## Release gate

- [ ] Existing Classic and Advanced rule tests pass (`advanced/test.html`).
- [ ] PLAY Next uses Advanced mode on a clean URL.
- [ ] `?classic` intentionally loads the original Classic mode.
- [ ] One complete playable Advanced scenario checked manually in a browser.
- [ ] 8×8 cell alignment checked visually at 1× and 2× and with board flip.
- [ ] No broken links, assets, console errors, or hidden controls on small screens.
- [ ] Artwork approved by both collaborators.
- [ ] No files changed outside `play-next/` in the release changeset.
- [ ] Review and explicit decision before changes reach `main`.
