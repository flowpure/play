# PLAY Next — workblock, 8 December 2026

## Goal

Integrate the approved T010 arena into the *actual* existing PLAY Advanced application while preserving the original interaction and interface quality. Do not generate or publish card/piece artwork without joint review.

## Concrete changes in `play-next-development`

1. **Fixed terrain occlusion:** Existing `app.js` generates an opaque SVG terrain (`#board > svg.tiles`) plus a decorative graffiti layer (`#wrap > .marks`). Both otherwise cover the approved T010 image after it loads. The opt-in T010 stylesheet now hides **only these two existing scene-art layers** when `html.play-t010` is active. The actual board cells, pieces, scars, markers and gameplay effects remain unchanged.
2. **Preserved existing interface art and interaction:** Removed the earlier generic recoloring and restyling of card faces, side panel, buttons and overall page. T010 CSS now only handles arena geometry, masking and responsive spacing. New card/UI art remains pending collaborative review.
3. **Fixed narrow viewports:** Removed the hard 210px minimum board width that caused the 557px arena to overflow a 320px phone. The resized arena now fits within the viewport.
4. **Fixed the diagnostic overlay:** It now counts 64 logical `.sq` elements rather than 65 `#board` children (the generated terrain SVG is not a square); it also checks whether the legacy SVG terrain and graffiti are hidden.
5. **Added regression coverage:** `tests/visual-integration.test.js` protects against reintroducing opaque legacy backgrounds or prematurely restyling card/side UI. `npm test` includes the new test.

## Tests executed this session

**Exact source from the development branch:**

- Executed the existing `advanced/test.html` JavaScript test routine with the actual current `rules.js`, `advanced/core.js` and `advanced/classes.js` in a JavaScript harness with a minimal document-result sink: **16 perft cases and 13 class test cases passed**.
- Separately executed eight Advanced/gameplay and geometry checks: 32 unit identities, 20 legal starting moves, `e2-e4` identity, normal capture to grave, irredeemable capture to vortex, Unicorn halo, card action/turn, and all 128 square/orientation coordinate round-trips: **8/8 passed**.
- Verified original approved T010 aligned asset SHA-256 `843d97b397584ace76f1ab6dab47426ebee0ada696a1e9ed2ed44c3a71ecb82d`; dimensions **557×557**.
- Ran Chromium with a **separate layout fixture** using the real T010 PNG and the active stage/layout coordinate rules, at **320×568, 375×667, 430×932, 768×1024, 1280×800**. All five widths passed arena position (x/y), width/height and horizontal viewport-fit checks. The fixture is **not the original complete game**.
- Verified in the connected source that the new CSS hides the legacy scenery but not figures or game scars and that geometry loads before the T010 adapter.

## What is not yet demonstrated

- A full interactive browser run of the actual assembled PLAY Next app was **not possible** in this environment; the remote site and local file/localhost navigations were blocked by the browser administrator. Chromium did successfully run a self-contained HTML layout fixture through `page.set_content`.
- Thus pointer hit-tests, game drag/drop, screenshot appearance of the original cards against T010, Grave/Vortex UI transitions, desktop/mobile actual game side panel, and undo are **not certified in-browser** yet.
- No new UI/piece/card visual assets are approved or published.
- The public `main` branch has not received any of these T010 visual changes.

## Immediate next work

1. Open a local checkout of `play-next-development`; serve the repo and load `/play-next/?audit=1`; dismiss the English WIP notice.
2. Inspect T010 with *actual* Advanced cards, pieces and counters, both orientations. Capture side-by-side screenshots with `/chess/?advanced` for review.
3. Fix any true overlap or hit-target issues found **without** changing the rules, figurines, or card designs.
4. Request guidance only for the first approved figure family when the on-screen spatial constraints are verified.
5. Rename the public folder slug later when a final name is chosen; Git branch name is not the public URL.

## Release policy

Keep `main/chess/` untouched. Keep T010 imagery and visual changes solely on `play-next-development` until the user expressly approves the new presentation. Public `play-next/` continues to run the existing Advanced game, with the friendly English WIP notice.
