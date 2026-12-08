// PLAY After Age · Surface V2 integration and original inspector portal.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('index.html'),css=read('visual/surface-v2.css'),shell=read('visual/base-screen.js');
const game=read('app.js'),arena=read('visual/floor-a01.css');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
for(const id of ['wrap','board','pieces','hand','moves','status','actionBtn','undoBtn','banner','promo','promoChoices','tallyMe','tallyFoe','themeSeg','elo','fx','playInspectorDock','playGraveSummary','playVortexSummary']) {
 assert.equal(ids.filter(x=>x===id).length,1,'Missing or duplicated '+id);
}
assert.match(html,/href="visual\/surface-v2\.css"/);
assert.doesNotMatch(html,/href="visual\/(base-screen|pixel-language)\.css"/);
assert.match(html,/src="visual\/base-screen\.js"/);
assert.match(html,/src="visual\/floor-a01\.js"/);
assert.match(html,/src="visual\/wip\.js"/);
assert.ok(html.indexOf('src="app.js"') < html.indexOf('src="visual/base-screen.js"'));
assert.match(html,/!new URLSearchParams\(location\.search\)\.has\('classic'\)/);
assert.match(game,/wrap\.appendChild\(inspEl\)/);
const inspector={hidden:true,attrs:{},setAttribute(k,v){this.attrs[k]=v}};
let docked=null;
const dock={appendChild(node){docked=node}};
const wrap={querySelector(q){assert.equal(q,':scope > .inspect');return inspector;}};
const rootElement={classList:{contains:n=>n==='play-base'},dataset:{},removed:[],removeAttribute(n){this.removed.push(n);}};
vm.runInNewContext(shell,{document:{documentElement:rootElement,getElementById:n=>({playInspectorDock:dock,wrap})[n]||null}});
assert.equal(docked,inspector,'Must move original inspector, not create new');
assert.equal(inspector.hidden,true);
assert.equal(rootElement.dataset.playShell,'v2');
assert.equal(rootElement.dataset.theme,'dark');
assert.deepEqual(rootElement.removed,['data-details']);
assert.match(css,/#playInspectorDock > \.inspect/);
assert.match(css,/#playInspectorDock > \.inspect\[hidden\]/);
assert.match(css,/--bw: clamp\(205px/);
assert.match(css,/100dvh/);
assert.doesNotMatch(css,/animation:\s*none\s*!important/);
assert.match(arena,/#board > svg\.tiles\s*\{ display: none !important/);
assert.match(arena,/#wrap > \.marks\s*\{ display: none !important/);
console.log('PASS: V2 is the only active surface, inspector moved, engine hooks preserved.');
