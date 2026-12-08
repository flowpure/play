// PLAY Next · static rendering contract checks.
// These protect the approved arena against accidental occlusion by legacy
// generated terrain. Browser screenshots and interactions are separate tests.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(dir,p),'utf8');
const app = read('app.js'), html = read('index.html');
const css = read('visual/t010.css'), adapter = read('visual/t010.js');
const audit = read('visual/audit.js');
assert.match(app, /tilesEl\.setAttribute\('class', 'tiles'\)/,'Original renderer generates the stone overlay');
assert.match(app, /boardEl\.prepend\(tilesEl\)/,'SVG terrain enters board');
assert.match(app, /marks\.className = 'marks'/,'Original renderer generates graffiti');
assert.match(app, /boardEl\.after\(marks\)/,'Graffiti enters board wrap');
assert.match(css, /html\.play-t010 #board > svg\.tiles\s*\{\s*display:\s*none\s*!important/,'T010 must hide the old opaque terrain');
assert.match(css, /html\.play-t010 #wrap > \.marks\s*\{\s*display:\s*none\s*!important/,'T010 must hide the old graffiti');
assert.doesNotMatch(css, /\.play-t010 #pieces\s*\{[^}]*display:\s*none/,'Figures must stay visible');
assert.doesNotMatch(css, /\.play-t010 \.scars\s*\{[^}]*display:\s*none/,'Battle scars must stay visible');
assert.doesNotMatch(css, /html\\.play-t010 \\.hand \\.card/, 'Card visuals must remain original until jointly approved');
assert.doesNotMatch(css, /html\\.play-t010 \\.side\\s*\\{[^}]*background:/, 'Do not apply generic side-panel restyling');

assert.match(css, /image-rendering:\s*pixelated/,'Nearest-neighbor scaling must be active');
assert.match(adapter, /img\.naturalWidth !== grid\.arenaPixels/,'Image size must be validated');
assert.match(adapter, /img\.addEventListener\('error'/,'Original board must remain fallback on missing asset');
assert.match(html, /src="visual\/geometry\.js"/);
assert.match(html, /src="visual\/t010\.js"/);
assert.ok(html.indexOf('visual/geometry.js') < html.indexOf('visual/t010.js'),'Geometry must load before adapter');
assert.match(audit, /querySelectorAll\(':scope > \.sq'\)\.length === 64/,'Tiles SVG is not a logical cell');
assert.match(audit, /legacy tile SVG hidden/);
assert.match(audit, /legacy graffiti hidden/);

// Mathematical upper bound for complete arena fit inside a narrow viewport.
// The width of the background is 557/384 times the width of the board.
for (const viewport of [320, 360, 375, 430]) {
  const maxBoard = (viewport - 32) / (557 / 384);
  assert.ok(maxBoard > 160,'At least 160px board remains possible at '+viewport+'px');
}
assert.match(css, /max\(160px, min\(440px,/,'Narrow screen must not enforce a 210px minimum');
console.log('PASS: T010 visible, gameplay layers preserved, valid fallback, and small-screen sizing.');
