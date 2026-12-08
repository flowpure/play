// PLAY Next · entrypoint regression checks. Run with Node (no dependencies).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const advanced = fs.readFileSync(path.join(root, 'advanced/core.js'), 'utf8');
const wip = fs.readFileSync(path.join(root, 'visual/wip.js'), 'utf8');

// No URL rewriting: the UI and the game state must agree on their mode.
assert.doesNotMatch(html, /history\.replaceState/);
assert.match(html, /!new URLSearchParams\(location\.search\)\.has\('classic'\)\) document\.write/);
assert.match(app, /const ADV = !new URLSearchParams\(location\.search\)\.has\('classic'\)/);
assert.match(advanced, /root\.Chess\.Adv =/);
assert.ok(html.indexOf('advanced/core.js') < html.indexOf('<script src="app.js"></script>'));
assert.ok(html.includes('visual/geometry.js'));
assert.ok(html.indexOf('visual/geometry.js') < html.indexOf('visual/floor-a01.js'));
assert.ok(html.includes('visual/wip.js'));

const modes = [
  ['', true], ['?advanced', true], ['?try', true],
  ['?classic', false], ['?classic&advanced', false], ['?classic&try', false]
];
for (const [query, expected] of modes) {
  const advancedMode = !new URLSearchParams(query).has('classic');
  assert.equal(advancedMode, expected, 'Unexpected mode for ' + query);
}

// The WIP popup must not persist acknowledgment across visits.
assert.match(wip, /dialog\.showModal\(\)/);
assert.match(wip, /okay\.addEventListener\('click'/);
assert.doesNotMatch(wip, /(?:localStorage|sessionStorage)\s*\.\s*(?:getItem|setItem)\s*\(/);
console.log('PASS: Advanced entry, Classic opt-out, visual loading and every-visit WIP notice.');
