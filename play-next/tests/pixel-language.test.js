// PLAY After Age · Pixel materials, board sizing and live graveyard data.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const css = read('visual/pixel-language.css');
const html = read('index.html');
const app = read('app.js');
const png = p => fs.readFileSync(path.join(root,p));

for (const name of ['metal','paper','void']) {
  const b = png('assets/ui/'+name+'-tile.png');
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Invalid '+name+' image');
  assert.equal(b.readUInt32BE(16),64);
  assert.equal(b.readUInt32BE(20),64);
  let p=8,idat=[];
  while(p<b.length) {
    const n=b.readUInt32BE(p),t=b.subarray(p+4,p+8).toString('ascii');
    if(t==='IDAT')idat.push(b.subarray(p+8,p+8+n));
    p+=12+n;
  }
  assert.equal(zlib.inflateSync(Buffer.concat(idat)).length,64*(1+4*64),'Unpack '+name);
}
const frame = png('assets/ui/relic-frame.png');
assert.equal(frame.readUInt32BE(16),48);
assert.equal(frame.readUInt32BE(20),48);

for (const font of ['pixelify-sans.ttf','silkscreen-regular.ttf','silkscreen-bold.ttf']) {
  const b=png('assets/fonts/'+font);
  assert.equal(b.readUInt32BE(0),0x00010000,'TrueType '+font);
}
assert.match(read('assets/fonts/LICENSE-PixelifySans.txt'),/SIL OPEN FONT LICENSE/);
assert.match(read('assets/fonts/LICENSE-Silkscreen.txt'),/SIL OPEN FONT LICENSE/);
assert.match(css, /@font-face/);
assert.match(css, /image-rendering: pixelated/);
assert.match(css, /--scene-w: calc\(var\(--bw\) \* 1\.451041667\);/);
assert.match(css, /100dvh/);
assert.match(css, /play-grave-summary/);
assert.match(css, /play-vortex-summary/);
assert.match(html, /href="visual\/pixel-language\.css"/);
for (const id of ['playDefaultOverview','playGraveSummary','playVortexSummary','playInspectorClose']) {
  assert.match(html,new RegExp('id="'+id+'"'));
}

// Execute the actual live sidebar controller with a two-side chess snapshot.
const start=app.indexOf('  function renderPlayBaseOverview()');
const end=app.indexOf('\n  function renderGraves()',start);
assert.ok(start>0&&end>start,'Live state controller must exist');
const script=app.slice(start,end)+'\nrenderPlayBaseOverview();';
const grave={dataset:{},innerHTML:''},vortex={dataset:{},innerHTML:''};
let adv={
 units:{1:{id:1,c:'w',t:'N'},2:{id:2,c:'b',t:'P'},3:{id:3,c:'b',t:'Q'}},
 grave:{w:[1],b:[2]},vortex:[3]
};
const context={
 ADV:{},G:{player:'w'},
 $:id=>({playGraveSummary:grave,playVortexSummary:vortex})[id],
 shown:()=>({adv}),
 PNAME:{N:'Knight',P:'Pawn',Q:'Queen'},
 pieceImg:name=>'<img data-figure="'+name+'">'
};
vm.runInNewContext(script,context);
assert.match(grave.innerHTML,/data-play-grave="tallyMe"/);
assert.match(grave.innerHTML,/data-figure="wN"/);
assert.match(grave.innerHTML,/data-figure="bP"/);
assert.match(vortex.innerHTML,/data-figure="bQ"/);
adv={units:adv.units,grave:{w:[],b:[]},vortex:[]};
vm.runInNewContext(script,context);
assert.match(grave.innerHTML,/0 \/ FALLEN/);
assert.match(vortex.innerHTML,/VOID IS EMPTY/);

assert.match(app,/function closePlayDetails\(\)/);
assert.match(app,/playClose\.addEventListener\('click'/);
assert.match(app,/renderInspect\(\);\s*drag =/);
assert.doesNotMatch(css,/animation:\s*none\s*!important/);
console.log('PASS: original pixel PNGs, local OFL fonts, height-first board and live grave/vortex interactions.');
