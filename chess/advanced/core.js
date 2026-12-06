/*
 * advanced/core.js · Advanced mode on top of the classic kernel (rules.js stays untouched).
 *
 * An Advanced state wraps a classic state and adds individuals:
 *   g.s        classic state (board of 'wP' strings, turn, flags, clocks)
 *   g.at[sq]   unit id standing on a square (or null)
 *   g.units    id → { id, c, t, home, cls, st:{}, kills, soul, alive, where }
 *   g.crown    { w: id, b: id }        the royal unit per side (starts as the King)
 *   g.hand / g.deck / g.trophies / g.grave / g.vortex / g.used    per side
 *
 * Actions:  { type: 'move', m }  ·  { type: 'card', card, unit }  ·  { type: 'ability', unit, ab, ... }
 *           { type: 'swap', card }  ·  { type: 'resurrect', ... }
 * Classes plug in through Adv.classes[name] = { card, moves(g,u,out), filter(g,m), abilities, onCapture ... }.
 * With no classes in play, legal moves are exactly the classic ones (see test.html).
 */
(function (root) {
  'use strict';
  const C = root.Chess.Core, other = C.other;
  const Adv = (root.Chess.Adv = {});
  const classes = (Adv.classes = {});
  const VALUE = (Adv.VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 });

  /* ---------- setup ---------- */
  function create(V, fen) {
    const s = C.parseFen(V, fen || V.startFen);
    const g = { V, s, at: new Array(V.size).fill(null), units: {}, next: 1, crown: { w: null, b: null },
      hand: { w: [], b: [] }, deck: { w: [], b: [] }, trophies: { w: [], b: [] }, grave: { w: [], b: [] },
      vortex: [], used: {}, quiet: 0, log: [] };
    for (let sq = 0; sq < V.size; sq++) {
      const p = s.board[sq];
      if (!p) continue;
      const u = spawn(g, p[0], p[1], sq);
      if (V.def(p).royal && !g.crown[p[0]]) g.crown[p[0]] = u.id;
    }
    return g;
  }
  function spawn(g, c, t, sq, home) {
    const u = { id: g.next++, c, t, home: home == null ? sq : home, cls: null, st: {}, kills: 0, soul: true, alive: true, where: 'board' };
    g.units[u.id] = u;
    g.at[sq] = u.id;
    return u;
  }

  /* ---------- copy (cheap enough for search: units copied shallowly per touched unit) ---------- */
  function clone(g) {
    const n = Object.assign({}, g);
    n.at = g.at.slice();
    n.units = {};
    for (const id in g.units) { const u = g.units[id]; n.units[id] = Object.assign({}, u, { st: Object.assign({}, u.st) }); }
    n.crown = Object.assign({}, g.crown);
    for (const k of ['hand', 'deck', 'trophies', 'grave']) n[k] = { w: g[k].w.slice(), b: g[k].b.slice() };
    n.vortex = g.vortex.slice();
    n.used = Object.assign({}, g.used);
    n.log = g.log;
    return n;
  }

  /* ---------- queries ---------- */
  const unitAt = (g, sq) => (g.at[sq] ? g.units[g.at[sq]] : null);
  const sqOf = (g, id) => g.at.indexOf(id);
  const innocent = (u) => !u.cls && u.kills === 0;
  const irredeemable = (u) => u.kills >= 2 || !u.soul || !!u.st.irredeemable;
  const crownSq = (g, c) => sqOf(g, g.crown[c]);
  function inCheck(g, c) {
    const q = crownSq(g, c);
    return q >= 0 && C.isAttacked(g.V, g.s, q, other(c));
  }

  /* ---------- moves ---------- */
  // classic pseudo moves, then each class may add moves or veto some; then the crown must be safe
  function pseudo(g) {
    const out = C.pseudoMoves(g.V, g.s);
    for (const id in g.units) {
      const u = g.units[id], K = u.cls && classes[u.cls];
      if (u.alive && u.where === 'board' && u.c === g.s.turn && K && K.moves) K.moves(g, u, out);
    }
    return out.filter((m) => {
      for (const id in g.units) {
        const u = g.units[id], K = u.cls && classes[u.cls];
        if (u.alive && u.where === 'board' && K && K.filter && !K.filter(g, u, m)) return false;
      }
      return true;
    });
  }
  const legalMoves = (g) => pseudo(g).filter((m) => !inCheck(applyMove(g, m), g.s.turn));

  function capture(g, n, sq, by) {
    const v = n.units[n.at[sq]];
    if (!v) return;
    n.at[sq] = null;
    v.alive = false;
    if (by) { by.kills++; n.trophies[by.c].push(v.id); }
    if (irredeemable(v)) { v.where = 'vortex'; n.vortex.push(v.id); }
    else { v.where = 'grave'; n.grave[v.c].push(v.id); }
    v.cls = null; v.st = {};
    for (const id in n.units) { const K = classes[n.units[id].cls]; if (K && K.onCapture) K.onCapture(n, n.units[id], v, by); }
  }

  function applyMove(g, m) {
    const n = clone(g), mover = n.units[n.at[m.from]];
    n.s = C.makeMove(g.V, g.s, m);
    if (m.captured) capture(g, n, m.capSq != null ? m.capSq : m.to, mover);
    n.at[m.from] = null;
    if (m.promo) {                                   // pawn leaves, a new innocent piece arrives on its home square record
      mover.alive = false; mover.where = 'promoted';
      spawn(n, mover.c, m.promo, m.to, mover.home);
    } else n.at[m.to] = mover.id;
    if (m.kind === 'castle') { n.at[m.rookTo] = n.at[m.rookFrom]; n.at[m.rookFrom] = null; }
    n.quiet = m.captured ? 0 : g.quiet + 1;
    return n;
  }

  /* ---------- actions ---------- */
  function act(g, a) {
    if (a.type === 'move') return applyMove(g, a.m);
    const n = clone(g), c = g.s.turn;
    if (a.type === 'card') {
      const i = n.hand[c].indexOf(a.card);
      const K = classes[a.card], u = n.units[a.unit];
      n.hand[c].splice(i, 1);
      u.cls = a.card;
      if (K.onGain) K.onGain(n, u);
    } else if (a.type === 'swap') {
      n.hand[c].splice(n.hand[c].indexOf(a.card), 1);
      drawCard(n, c);
    } else if (a.type === 'ability') {
      const u = n.units[a.unit];
      classes[u.cls].abilities[a.ab].run(n, u, a);
      if (classes[u.cls].abilities[a.ab].once) n.used[u.id + ':' + a.ab] = true;
    }
    endTurn(g, n);
    return n;
  }
  // a non-move action still passes the turn the classic way: clocks tick, ep expires
  function endTurn(g, n) {
    const s = g.s;
    n.s = Object.assign({}, n.s, { board: n.s.board === s.board ? s.board.slice() : n.s.board, turn: other(s.turn),
      flags: Object.assign({}, n.s.flags, { ep: -1 }), halfmove: s.halfmove + 1, fullmove: s.fullmove + (s.turn === 'b' ? 1 : 0) });
    n.quiet = g.quiet + 1;
  }
  // keep the classic board in step with units after an ability rearranges them
  function syncBoard(n) {
    n.s = Object.assign({}, n.s, { board: n.at.map((id) => (id ? n.units[id].c + n.units[id].t : null)) });
  }

  // every action available to the side to move; abilities and cards are filtered so the crown stays safe
  function actions(g) {
    const c = g.s.turn, out = legalMoves(g).map((m) => ({ type: 'move', m }));
    for (const card of new Set(g.hand[c])) {
      const K = classes[card];
      if (!K) continue;
      for (let sq = 0; sq < g.V.size; sq++) {
        const u = unitAt(g, sq);
        if (u && u.c === c && !u.cls && K.card.on.includes(u.t) && (!K.card.can || K.card.can(g, u))) out.push({ type: 'card', card, unit: u.id });
      }
      out.push({ type: 'swap', card });
    }
    for (const id in g.units) {
      const u = g.units[id], K = u.cls && classes[u.cls];
      if (!K || !K.abilities || !u.alive || u.c !== c) continue;
      for (const ab in K.abilities) {
        const A = K.abilities[ab];
        if (A.once && g.used[u.id + ':' + ab]) continue;
        for (const a of A.targets ? A.targets(g, u) : [{}]) out.push(Object.assign({ type: 'ability', unit: u.id, ab }, a));
      }
    }
    return out.filter((a) => a.type === 'move' || !inCheck(act(g, a), c));
  }

  /* ---------- cards ---------- */
  function shuffle(a, R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function deal(g, R = Math.random, n = 3) {
    const all = Object.keys(classes).filter((k) => classes[k].card && !classes[k].card.hidden);
    for (const c of ['w', 'b']) {
      g.deck[c] = shuffle(all.concat(all), R);
      for (let i = 0; i < n; i++) drawCard(g, c);
    }
    return g;
  }
  function drawCard(g, c) {
    if (!g.deck[c].length) return;
    const k = g.deck[c].pop();
    if (g.hand[c].length < 4) g.hand[c].push(k);
  }

  /* ---------- outcome: only checkmate of the crown ends it; draws as classic ---------- */
  function outcome(g, history) {
    const c = g.s.turn;
    if (!actions(g).length) return inCheck(g, c) ? { result: c === 'w' ? '0-1' : '1-0', reason: 'checkmate' } : { result: '1/2-1/2', reason: 'stalemate' };
    return C.outcome(g.V, g.s, history);
  }

  Object.assign(Adv, { create, spawn, clone, unitAt, sqOf, innocent, irredeemable, crownSq, inCheck, pseudo, legalMoves,
    applyMove, capture, act, actions, endTurn, syncBoard, deal, drawCard, outcome });
})(window);
