// PLAY After Age · visual V2 contracts and real graveyard state adapter.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const css=read('visual/surface-v2.css'),html=read('index.html'),app=read('app.js');
assert.match(css,/@font-face/);
assert.match(css,/image-rendering:pixelated/);
assert.match(css,/--scene-w: calc\(var\(--bw\) \* 1\.451041667\)/);
assert.match(css,/100dvh/);
assert.match(css,/grid-auto-columns:calc\(\(100% - 16px\) \/ 3\)/);
assert.match(css,/scroll-snap-type:x proximity/);
assert.match(css,/overflow-x:auto/);
assert.match(css,/#playDefaultOverview/);
assert.match(css,/#playInspectorDock > \.inspect/);
assert.match(css,/background:#e7d0ac/);
assert.match(css,/background:#33505a/);
assert.doesNotMatch(css,/animation:\s*none\s*!important/);
assert.doesNotMatch(css,/assets\/ui\//,'Old tile surface must be gone');
assert.match(html,/href="visual\/surface-v2\.css"/);
for(const id of ['playDefaultOverview','playGraveSummary','playVortexSummary','playInspectorClose'])assert.match(html,new RegExp('id="'+id+'"'));
for(const [w,h] of [[1024,768],[1280,800],[1440,900],[1600,900]]) {
 const bw=Math.max(205,Math.min(630,(h-172)/1.451041667,(w-365)/1.451041667));
 const scene=bw*1.451041667;
 assert.ok(scene+295+24<=w,'Sidebar space at '+w);
 assert.ok(scene+91+25+6+38+7+20<=h,'Game fits in height '+h);
}
const start=app.indexOf('  function renderPlayBaseOverview()'),end=app.indexOf('\n  function renderGraves()',start);
assert.ok(start>0&&end>start,'Original game must drive the grave UI');
let adv={units:{1:{id:1,c:'w',t:'N'},2:{id:2,c:'b',t:'P'},3:{id:3,c:'b',t:'Q'}},grave:{w:[1],b:[2]},vortex:[3]};
const grave={dataset:{},innerHTML:''},vortex={dataset:{},innerHTML:''};
const ctx={ADV:{},G:{player:'w'},$:id=>({playGraveSummary:grave,playVortexSummary:vortex})[id],
 shown:()=>({adv}),PNAME:{N:'Knight',P:'Pawn',Q:'Queen'},pieceImg:n=>'<img data-figure="'+n+'">'};
const script=app.slice(start,end)+'\nrenderPlayBaseOverview();';
vm.runInNewContext(script,ctx);
assert.match(grave.innerHTML,/data-figure="wN"/);
assert.match(grave.innerHTML,/data-figure="bP"/);
assert.match(vortex.innerHTML,/data-figure="bQ"/);
adv={units:adv.units,grave:{w:[],b:[]},vortex:[]};
vm.runInNewContext(script,ctx);
assert.match(grave.innerHTML,/0 \/ FALLEN/);
assert.match(vortex.innerHTML,/VOID IS EMPTY/);
assert.match(app,/function closePlayDetails\(\)/);
assert.match(app,/fanEl\.addEventListener\('click'/);
console.log('PASS: solid materials, 3-card inspection row, adaptive board, real grave and Vortex state.');
