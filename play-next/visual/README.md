# After Age — visual layers

A01 floor: assets/arena/a01/board.png, 384 × 384 native pixels (64 squares, 48 × 48 each). The source tiles and placement are stored alongside it. The original T010 image and adapter are retired. The scene surround and physical Vortex art will be separate future assets. Existing game rules, pieces, card actions, grave/vortex state and animations are unchanged.

- floor-a01.js / floor-a01.css: load the exact floor behind gameplay.
- geometry.js: coordinate contract; both orientations.
- surface-v2.css and right-surface-01.css/js: existing interface, not redesigned.
- audit.js: optional grid diagnostics.
- wip.js: English WIP notice.

The original chess/ project is independent.
