// PLAY After Age · Base Screen V1 regression tests (no external packages).
// Run: node tests/base-screen.test.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('index.html');
const css = read('visual/base-screen.css');
const shell = read('visual/base-screen.js');
const game = read('app.js');
const arena = read('visual/t010.css');

// The original game's exact interactive hooks must all remain unique.
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
for (const name of [
  'wrap','board','pieces','hand','moves','status','actionBtn','undoBtn',
  'banner','promo','promoChoices','tallyMe','tallyFoe','themeSeg','elo','fx',
  'playInspectorDock'
]) {
  assert.equal(ids.filter(id => id === name).length, 1, 'Expected exactly one ' + name);
}
assert.match(html, /class="side play-sidebar"/);
assert.match(html, /class="play-hand-bay"/);
assert.match(html, /play-topbar/);
assert.match(html, /href="visual\/base-screen.css"/);
assert.match(html, /src="visual\/base-screen.js"/);
assert.match(html, /src="visual\/t010.js"/);
assert.match(html, /src="visual\/wip.js"/);
assert.ok(html.indexOf('src="app.js"') < html.indexOf('src="visual/base-screen.js"'));
assert.match(html, /!new URLSearchParams\(location\.search\)\.has\('classic'\)/);
assert.match(game, /wrap\.appendChild\(inspEl\)/);

// The original inspector is moved, not copied or re-rendered.
const moved = {
  className: 'inspect', hidden: true, attrs: {},
  setAttribute(name, value) { this.attrs[name] = value; }
};
let appended = null;
const dock = { appendChild(node) { appended = node; } };
const wrap = { querySelector(selector) {
  assert.equal(selector, ':scope > .inspect'); return moved;
} };
const rootElement = {
  classList: { contains(name) { return name === 'play-base'; } },
  dataset: {}, removed: [],
  removeAttribute(name) { this.removed.push(name); }
};
const document = {
  documentElement: rootElement,
  getElementById(name) { return ({ playInspectorDock: dock, wrap })[name] || null; }
};
vm.runInNewContext(shell, { document });
assert.equal(appended, moved, 'The same inspector node is docked');
assert.equal(moved.hidden, true, 'An initially hidden inspector stays hidden');
assert.equal(rootElement.dataset.theme, 'dark');
assert.equal(rootElement.dataset.playShell, 'v1');
assert.deepEqual(rootElement.removed, ['data-details']);

// Layout fixes and background substitution must not disable play animation.
assert.match(css, /#playInspectorDock > \.inspect/);
assert.match(css, /#playInspectorDock > \.inspect\[hidden\]/);
assert.match(css, /--bw: clamp\(310px/);
assert.match(css, /calc\(\(100vw - 338px\) \/ 1\.451\)/);
assert.doesNotMatch(css, /animation:\s*none\s*!important/);
assert.match(arena, /#board > svg\.tiles\s*\{ display: none !important/);
assert.match(arena, /#wrap > \.marks\s*\{ display: none !important/);
assert.match(html, /id="playInspectorDock"/);
console.log('PASS: complete base shell, unique engine hooks, original inspector portal, animation and T010 contracts.');
