// PLAY Next · native pixel geometry and approved A01 image integrity.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const G = require('../visual/geometry.js');
const { grid } = G;

assert.deepEqual([grid.files,grid.ranks,grid.tile,grid.boardPixels],[8,8,48,384]);
assert.deepEqual([grid.arenaPixels,grid.boardX,grid.boardY],[384,0,0]);

const asset = fs.readFileSync(path.join(__dirname,'../assets/arena/a01/board.png'));
assert.equal(asset.subarray(0,8).toString('hex'),'89504e470d0a1a0a','not a PNG');
assert.equal(asset.readUInt32BE(16),384,'arena width');
assert.equal(asset.readUInt32BE(20),384,'arena height');
assert.equal(crypto.createHash('sha256').update(asset).digest('hex'),
  '67d2b27f1fdd8434773652592a4e7f42105c7936a3d47968a9402531b92de188',
  'A01 does not match the approved source image');

for(let file=0;file<8;file++) for(let rank=0;rank<8;rank++) {
  for(const flipped of [false,true]) {
    const cell=G.screenCell(file,rank,flipped);
    assert.ok(cell && cell.column>=0 && cell.column<8 && cell.row>=0 && cell.row<8);
    const rect={left:0,top:0,width:384,height:384};
    const back=G.cellFromPoint((cell.column+.5)*48,(cell.row+.5)*48,rect,flipped);
    assert.deepEqual(back,{file,rank},'coordinate roundtrip: '+file+'/'+rank+'/'+flipped);
  }
}
assert.deepEqual(G.screenCell(0,0,false),{column:0,row:7});
assert.deepEqual(G.screenCell(7,7,true),{column:0,row:7});
for(const p of [[-1,0],[384,0],[100,-1],[100,384]]) {
  assert.equal(G.cellFromPoint(p[0],p[1],{left:0,top:0,width:384,height:384},false),null);
}
assert.deepEqual(G.arenaRect({left:0,top:0,width:384,height:384}),
  {left:0,top:0,width:384,height:384});
const layout = JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/arena/a01/layout.json'),'utf8'));
assert.equal(layout.length,8);
for (let row=0; row<8; row++) {
  assert.equal(layout[row].length,8);
  for(let col=0; col<8; col++){
    const name=layout[row][col];
    assert.match(name, (row+col)%2===0 ? /^light_0[1-8]$/ : /^dark_0[1-8]$/);
    const tile=fs.readFileSync(path.join(__dirname,'../assets/arena/a01/tiles/'+name+'.png'));
    assert.equal(tile.readUInt32BE(16),48);
    assert.equal(tile.readUInt32BE(20),48);
  }
}
console.log('PASS: 128 coordinate roundtrips (both orientations), pixel size, A01 SHA-256.');
