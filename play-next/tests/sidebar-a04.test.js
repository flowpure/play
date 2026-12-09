// A04 approved graphic bytes, exact native dimensions, same gameplay DOM.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const hashes={
  "action-disabled.png": "00eb948327cb239d1b044b941276eb9d61ba2eb5",
  "action-hover.png": "b4eb2fbaf87a8694fde1ea1ffea0dd2126183760",
  "action-normal.png": "c71b04233adb7fc97846738245fc776aeaee8b55",
  "action-pressed.png": "b2f216e76709b020fe4b1424d3b17b31667a181b",
  "detail.png": "460570ca6e117bfc4e367e5e06f8e130b832e32e",
  "graveyard.png": "e88c403e328454c8a77cc564d2192d4a54b48243",
  "move-log.png": "6c58df22996c30e471dc70f992e7999af37e76b8",
  "nav-disabled.png": "e6a8f8e2613af6c35c149a92e5871dcc52e48fc4",
  "nav-hover.png": "66195fe47cf4b285c177b5f573a4d6031685f4a1",
  "nav-normal.png": "7f354d0678b79310fc9244523281e2e13854d6d2",
  "nav-pressed.png": "8d06d1a11c531f4e61ec5491d87ea2af367764c9",
  "shell.png": "3ee93c75dcca42c4ed065c6915d5109a8f201e84",
  "vortex-register.png": "eb2a8adfc6a37b6140f37bcaab6c6381ee17edeb"
};
for(const [name,sha] of Object.entries(hashes)){
 const b=fs.readFileSync(path.join(root,'assets/ui/a04',name));
 const dims=name.startsWith('nav-')?[50,17]:name.startsWith('action-')?[104,20]:({'shell.png':[240,360],'graveyard.png':[216,176],'vortex-register.png':[216,64],'detail.png':[216,246],'move-log.png':[216,22]})[name];
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],dims);
 assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\\0'.replace('\\0','\0')).update(b).digest('hex'),sha);
}
const html=read('index.html'),css=read('visual/sidebar-a04.css'),js=read('visual/sidebar-a04.js');
assert.match(html,/assets\/ui\/a04\/shell\.png/);
assert.match(html,/href="visual\/sidebar-a04\.css"/);
assert.match(html,/src="visual\/sidebar-a04\.js"/);
assert.doesNotMatch(html,/right-surface-01\./);
for(const id of ['playDefaultOverview','playGraveSummary','playVortexSummary','playInspectorClose','moves','undoBtn','actionBtn']) assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1);
assert.match(css,/\.is-detail > \.play-a04-detail/);
assert.match(css,/pointer-events:none/);
assert.match(css,/image-rendering:pixelated/);
new Function(js);
console.log('PASS: all 13 approved A04 PNGs, native dimensions and existing game hooks.');
