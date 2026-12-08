// PLAY Next · native pixel geometry and approved T010 image integrity.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const G = require('../visual/geometry.js');
const { grid } = G;

assert.deepEqual([grid.files,grid.ranks,grid.tile,grid.boardPixels],[8,8,48,384]);
assert.deepEqual([grid.arenaPixels,grid.boardX,grid.boardY],[557,84,89]);

const asset = fs.readFileSync(path.join(__dirname,'../assets/arena/t010-aligned.png'));
assert.equal(asset.subarray(0,8).toString('hex'),'89504e470d0a1a0a','not a PNG');
assert.equal(asset.readUInt32BE(16),557,'arena width');
assert.equal(asset.readUInt32BE(20),557,'arena height');
assert.equal(crypto.createHash('sha256').update(asset).digest('hex'),
  '843d97b397584ace76f1ab6dab47426ebee0ada696a1e9ed2ed44c3a71ecb82d',
  'T010 does not match the approved source image');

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
assert.deepEqual(G.arenaRect({left:84,top:89,width:384,height:384}),
  {left:0,top:0,width:557,height:557});
console.log('PASS: 128 coordinate roundtrips (both orientations), pixel size, T010 SHA-256.');
