/*
 * engine.js · The Automaton. Alpha-beta search that only uses Chess.Core,
 * so it plays whatever pieces and rules the active layers define.
 *
 *   Engine.chooseMove(V, state, elo, history) -> { move, info }
 *   Engine.strength(elo) -> { depth, time, sigma, margin, blunder }
 *
 * Strength by Elo: shallower search, noisier move scores, and the odd careless
 * move at low ratings. Ratings are approximate, not FIDE-calibrated.
 */
(function (root) {
  'use strict';
  const { Core } = root.Chess;
  const MATE = 100000, INF = 1e9, STOP = {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* square tables for classic pieces (White's view, top row = far rank). Unknown pieces fall back to centralisation. */
  const PST = {
    P: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    N: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    B: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    R: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    Q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    K: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
    Kend: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
  };

  function strength(elo) {
    const e = clamp(Math.round(elo), 100, 3000);
    const sigma = Math.max(0, (2400 - e) * 0.12);
    return {
      elo: e,
      depth: e < 700 ? 1 : e < 1000 ? 2 : e < 1350 ? 3 : e < 1750 ? 4 : e < 2100 ? 5 : 6,
      time: Math.round(clamp(250 + (e - 400) * 0.9, 200, 2600)),
      sigma,
      margin: sigma * 2.5 + 5,
      blunder: clamp((1300 - e) / 2200, 0, 0.5),
    };
  }

  function evaluate(V, s) {
    const std = V.width === 8 && V.height === 8;
    const cx = (V.width - 1) / 2, cy = (V.height - 1) / 2;
    const idx = (sq, c) => (c === 'w' ? (V.height - 1 - V.y(sq)) * V.width + V.x(sq) : V.y(sq) * V.width + V.x(sq));
    let score = 0, heavy = 0;
    const kings = [];
    for (let sq = 0; sq < V.size; sq++) {
      const p = s.board[sq];
      if (!p) continue;
      const d = V.def(p), t = p[1], sign = p[0] === 'w' ? 1 : -1;
      if (d.royal) { kings.push(sq); continue; }
      if (!d.pawn) heavy += d.value;
      let v = d.value;
      if (std && PST[t]) v += PST[t][idx(sq, p[0])];
      else v -= 4 * (Math.abs(V.x(sq) - cx) + Math.abs(V.y(sq) - cy));
      score += sign * v;
    }
    for (const sq of kings) {
      const p = s.board[sq];
      if (std && p[1] === 'K') score += (p[0] === 'w' ? 1 : -1) * PST[heavy < 2600 ? 'Kend' : 'K'][idx(sq, p[0])];
    }
    return s.turn === 'w' ? score : -score;
  }

  function order(V, moves) {
    for (const m of moves) {
      m._o = (m.captured ? 10 * V.def(m.captured).value - V.def(m.piece).value / 10 + 1000 : 0) + (m.promo ? V.pieces[m.promo].value : 0);
    }
    return moves.sort((a, b) => b._o - a._o);
  }

  function Search(V, deadline) {
    let nodes = 0;
    const tick = () => { if ((++nodes & 511) === 0 && Date.now() > deadline) throw STOP; };

    function qs(s, alpha, beta, qd) {
      tick();
      const stand = evaluate(V, s);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (qd >= 6) return alpha;
      for (const m of order(V, Core.pseudoMoves(V, s).filter((m) => m.captured || m.promo))) {
        const n = Core.makeMove(V, s, m);
        if (Core.inCheck(V, n, s.turn)) continue;
        const sc = -qs(n, -beta, -alpha, qd + 1);
        if (sc >= beta) return sc;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    }

    function negamax(s, depth, alpha, beta, ply) {
      tick();
      if (depth <= 0) return qs(s, alpha, beta, 0);
      if (s.halfmove >= 100) return 0;
      let legal = 0;
      for (const m of order(V, Core.pseudoMoves(V, s))) {
        const n = Core.makeMove(V, s, m);
        if (Core.inCheck(V, n, s.turn)) continue;
        legal++;
        const sc = -negamax(n, depth - 1, -beta, -alpha, ply + 1);
        if (sc >= beta) return sc;
        if (sc > alpha) alpha = sc;
      }
      if (!legal) return Core.inCheck(V, s, s.turn) ? -MATE + ply : 0;
      return alpha;
    }

    return { negamax, nodes: () => nodes };
  }

  function gauss() {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function chooseMove(V, s, elo, history) {
    const p = strength(elo);
    const legal = Core.legalMoves(V, s);
    if (!legal.length) return { move: null, info: {} };
    if (legal.length === 1) return { move: legal[0], info: { forced: true } };
    if (Math.random() < p.blunder) return { move: legal[Math.floor(Math.random() * legal.length)], info: { careless: true } };

    const seen = new Set(history || []);
    const kids = legal.map((m) => { const n = Core.makeMove(V, s, m); return { m, n, rep: seen.has(Core.positionKey(V, n)) }; });
    const S = Search(V, Date.now() + p.time);
    let scored = kids.map((k) => ({ m: k.m, score: 0 }));
    let reached = 0;

    for (let d = 1; d <= p.depth; d++) {
      try {
        const prev = new Map(scored.map((x) => [x.m, x.score]));
        kids.sort((a, b) => prev.get(b.m) - prev.get(a.m));
        let best = -INF;
        const out = [];
        for (const k of kids) {
          const floor = best === -INF ? -INF : best - p.margin;
          const sc = k.rep ? 0 : -S.negamax(k.n, d - 1, -INF, -floor, 1);
          out.push({ m: k.m, score: sc });
          if (sc > best) best = sc;
        }
        scored = out;
        reached = d;
      } catch (e) {
        if (e !== STOP) throw e;
        break;
      }
    }

    const best = Math.max(...scored.map((x) => x.score));
    let pick = scored.find((x) => x.score === best);
    if (!(best > MATE - 1000 && p.elo >= 900)) {
      let top = -INF;
      for (const c of scored) {
        if (c.score < best - p.margin) continue;
        const noisy = c.score + gauss() * p.sigma;
        if (noisy > top) { top = noisy; pick = c; }
      }
    }
    return { move: pick.m, info: { depth: reached, score: pick.score, nodes: S.nodes() } };
  }

  root.Chess.Engine = { chooseMove, strength, evaluate };
})(window);
