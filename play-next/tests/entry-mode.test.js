// PLAY Next entry-mode regression test. Run: node play-next/tests/entry-mode.test.js
// No browser, build system or external dependencies required.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const match = html.match(/<script>\s*(\/\/ PLAY Next: Advanced is the default[\s\S]*?)<\/script>/);
assert.ok(match, 'PLAY Next entrypoint mode-switch script exists');
const script = match[1];
assert.ok(html.indexOf('PLAY Next: Advanced is the default') < html.indexOf('advanced/core.js'), 'mode must be set before Advanced scripts load');
assert.match(html, /advanced\/core\.js/);
assert.match(html, /advanced\/classes\.js/);

function run(search, expectAdvanced) {
  const location = { pathname: '/play-next/', search, hash: '' };
  const history = {
    state: null,
    replaceState(_state, _unused, relativeUrl) {
      const url = new URL(relativeUrl, 'https://play.cnud.me');
      location.pathname = url.pathname;
      location.search = url.search;
      location.hash = url.hash;
    }
  };
  vm.runInNewContext(script, { URLSearchParams, location, history });
  const result = new URLSearchParams(location.search).has('advanced');
  assert.equal(result, expectAdvanced, `URL ${search || '/play-next/'} should launch ${expectAdvanced ? 'Advanced' : 'Classic'}`);
}

run('', true);
run('?advanced', true);
run('?classic', false);
run('?classic&advanced', false);
run('?skin=classic', true);
run('?advanced&skin=classic', true);
console.log('PASS: PLAY Next Advanced-default entry modes (6 scenarios).');
