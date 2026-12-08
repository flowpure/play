// PLAY Next · real Advanced-rule smoke test on the copied engine (Node, no packages).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const context = vm.createContext({ console, setTimeout, clearTimeout });
context.window = context;
for (const name of ['rules.js', 'advanced/core.js', 'advanced/classes.js']) {
  vm.runInContext(fs.readFileSync(path.join(root,name), 'utf8'), context, {filename:name});
}
const V = context.Chess.build(context.Chess.Classic);
const C = context.Chess.Core, A = context.Chess.Adv;
const sq = name => C.parseSq(V,name);

let g = A.create(V);
assert.equal(Object.keys(g.units).length,32,'all 32 figures keep identities');
assert.equal(new Set(Object.keys(g.units)).size,32);
assert.equal(A.actions(g).filter(a => a.type==='move').length,20,'20 opening moves');
const pawn = A.unitAt(g,sq('e2'));
const move = A.actions(g).find(a=>a.type==='move' && a.m.from===sq('e2') && a.m.to===sq('e4'));
assert.ok(move,'e2-e4 is legal');
g=A.act(g,move);
assert.equal(A.unitAt(g,sq('e4')).id,pawn.id,'identity survives move');
assert.equal(A.unitAt(g,sq('e2')),null);
assert.equal(g.s.turn,'b');

const captureFen = '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1';
function capturePosition(){
  const state=A.create(V,captureFen);
  const move=A.actions(state).find(a=>a.type==='move' && a.m.from===sq('d1') && a.m.to===sq('d5'));
  assert.ok(move,'rook captures on d5');
  return {state,move};
}
{
  const {state,move}=capturePosition(), victim=A.unitAt(state,sq('d5'));
  const next=A.act(state,move);
  assert.equal(next.grave.b.includes(victim.id),true,'ordinary captured unit goes to grave');
  assert.equal(next.vortex.includes(victim.id),false);
  assert.equal(next.trophies.w.includes(victim.id),true);
  assert.equal(next.s.board[sq('d5')],'wR');
}
{
  const {state,move}=capturePosition(), victim=A.unitAt(state,sq('d5'));
  victim.kills=2; // deliberately make the victim irredeemable
  const next=A.act(state,move);
  assert.equal(next.vortex.includes(victim.id),true,'irredeemable victim enters vortex');
  assert.equal(next.grave.b.includes(victim.id),false,'vortex is not grave');
}
{
  const state=A.create(V,captureFen), victim=A.unitAt(state,sq('d5'));
  victim.cls='Unicorn';
  A.classes.Unicorn.onGain(state,victim);
  state.classy=true;
  const move=A.actions(state).find(a=>a.type==='move' && a.m.from===sq('d1') && a.m.to===sq('d5'));
  assert.ok(move,'unicorn can be struck');
  const next=A.act(state,move);
  assert.equal(next.units[victim.id].st.halo,1,'first attack removes unicorn halo');
  assert.equal(next.s.board[sq('d1')],'wR','attacker bounces back');
}
{
  const state=A.create(V);
  state.hand.w=['Unicorn'];
  const options=A.actions(state).filter(a=>a.type==='card');
  assert.equal(options.length,2,'two legal card targets');
  const after=A.act(state,options[0]);
  assert.equal(after.units[options[0].unit].cls,'Unicorn');
  assert.equal(after.s.turn,'b','card costs a turn');
}
console.log('PASS: Advanced moves, unit IDs, card actions, grave, vortex and Unicorn halo.');
