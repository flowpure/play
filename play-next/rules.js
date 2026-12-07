/*
 * rules.js · the entire rulebook, as data.
 *
 * Board: flat array, piece = colour + letter ('wP', 'bK', 'wX' ...).
 * A piece is described by how it moves:
 *   { leap:  [[dx,dy],...] }  one step       { slide: [[dx,dy],...] }  until blocked
 *   + optional moveOnly / captureOnly.  dy is always "forward" for the mover.
 * A piece with royal:true may never be left attacked (check, mate).
 *
 * Everything else is a rule: a plain object with any of these hooks
 *   setup(state, fen, V)      generate(state, moves, V)   expand(state, move, V)
 *   apply(prev, next, m, V)   outcome(state, V, history)  key(state, V)
 *
 * Layers stack on top of Classic:  Chess.build(Chess.Classic, Chess.layers.anarchy)
 * A layer can add pieces, add rules, or remove rules by id (without: ['castling']).
 */
(function (root) {
  'use strict';
  const Chess = (root.Chess = root.Chess || {});
  Chess.layers = Chess.layers || {};

  const other = (c) => (c === 'w' ? 'b' : 'w');
  const forward = (c) => (c === 'w' ? 1 : -1);
  const draw = (reason) => ({ result: '1/2-1/2', reason });

  /* ---------- movement vocabulary ---------- */
  const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const ALL = ORTHO.concat(DIAG);

  /* ---------- classic pieces ---------- */
  const pieces = {
    P: { name: 'Pawn', value: 100, pawn: true, resetsClock: true,
         moves: [{ leap: [[0, 1]], moveOnly: true }, { leap: [[-1, 1], [1, 1]], captureOnly: true }] },
    N: { name: 'Knight', value: 320, moves: [{ leap: KNIGHT }] },
    B: { name: 'Bishop', value: 330, moves: [{ slide: DIAG }] },
    R: { name: 'Rook', value: 500, moves: [{ slide: ORTHO }] },
    Q: { name: 'Queen', value: 900, moves: [{ slide: ALL }] },
    K: { name: 'King', value: 0, royal: true, moves: [{ leap: ALL }] },
  };

  /* ---------- classic rules ---------- */
  const sqName = (V, s) => V.files[V.x(s)] + (V.y(s) + 1);
  const parseSq = (V, n) => V.sq(V.files.indexOf(n[0]), parseInt(n.slice(1), 10) - 1);

  const doubleStep = {
    id: 'doubleStep', label: 'Pawn double step',
    generate(s, moves, V) {
      const c = s.turn, f = forward(c), y = c === 'w' ? 1 : V.height - 2;
      for (let x = 0; x < V.width; x++) {
        const from = V.sq(x, y), mid = V.sq(x, y + f), to = V.sq(x, y + 2 * f);
        if (s.board[from] === c + 'P' && !s.board[mid] && !s.board[to]) {
          moves.push({ from, to, piece: c + 'P', captured: null, kind: 'double', epSq: mid });
        }
      }
    },
  };

  const enPassant = {
    id: 'enPassant', label: 'En passant',
    setup(s, f, V) { s.flags.ep = f[3] && f[3] !== '-' ? parseSq(V, f[3]) : -1; },
    generate(s, moves, V) {
      const ep = s.flags.ep;
      if (ep < 0) return;
      const c = s.turn, y = V.y(ep) - forward(c), capSq = V.sq(V.x(ep), y);
      if (s.board[capSq] !== other(c) + 'P') return;
      for (const dx of [-1, 1]) {
        const x = V.x(ep) + dx;
        if (x < 0 || x >= V.width) continue;
        const from = V.sq(x, y);
        if (s.board[from] === c + 'P') moves.push({ from, to: ep, piece: c + 'P', captured: other(c) + 'P', capSq, kind: 'ep' });
      }
    },
    apply(prev, next, m) { next.flags.ep = m.kind === 'double' ? m.epSq : -1; },
    key(s) { return 'e' + s.flags.ep; },
  };

  const promotion = {
    id: 'promotion', label: 'Promotion', choices: ['Q', 'R', 'B', 'N'],
    expand(s, m, V) {
      if (!V.def(m.piece).pawn) return null;
      if (V.y(m.to) !== (m.piece[0] === 'w' ? V.height - 1 : 0)) return null;
      return this.choices.map((p) => Object.assign({}, m, { promo: p }));
    },
  };

  const castling = {
    id: 'castling', label: 'Castling',
    table: [
      { right: 'K', c: 'w', k: 'e1', kt: 'g1', r: 'h1', rt: 'f1', empty: ['f1', 'g1'], safe: ['e1', 'f1', 'g1'] },
      { right: 'Q', c: 'w', k: 'e1', kt: 'c1', r: 'a1', rt: 'd1', empty: ['b1', 'c1', 'd1'], safe: ['e1', 'd1', 'c1'] },
      { right: 'k', c: 'b', k: 'e8', kt: 'g8', r: 'h8', rt: 'f8', empty: ['f8', 'g8'], safe: ['e8', 'f8', 'g8'] },
      { right: 'q', c: 'b', k: 'e8', kt: 'c8', r: 'a8', rt: 'd8', empty: ['b8', 'c8', 'd8'], safe: ['e8', 'd8', 'c8'] },
    ],
    prep(V) {
      if (this._t) return this._t;
      const q = (n) => parseSq(V, n);
      return (this._t = this.table.map((e) => ({
        right: e.right, c: e.c, k: q(e.k), kt: q(e.kt), r: q(e.r), rt: q(e.rt), empty: e.empty.map(q), safe: e.safe.map(q),
      })));
    },
    setup(s, f) {
      const t = f[2] || '-';
      s.flags.castle = { K: t.includes('K'), Q: t.includes('Q'), k: t.includes('k'), q: t.includes('q') };
    },
    generate(s, moves, V) {
      for (const e of this.prep(V)) {
        if (e.c !== s.turn || !s.flags.castle[e.right]) continue;
        if (s.board[e.k] !== e.c + 'K' || s.board[e.r] !== e.c + 'R') continue;
        if (e.empty.some((q) => s.board[q])) continue;
        if (e.safe.some((q) => isAttacked(V, s, q, other(e.c)))) continue;
        moves.push({ from: e.k, to: e.kt, piece: e.c + 'K', captured: null, kind: 'castle', rookFrom: e.r, rookTo: e.rt });
      }
    },
    apply(prev, next, m, V) {
      if (m.kind === 'castle') { next.board[m.rookTo] = next.board[m.rookFrom]; next.board[m.rookFrom] = null; }
      const cr = (next.flags.castle = Object.assign({}, prev.flags.castle));
      for (const e of this.prep(V)) if (m.from === e.k || m.from === e.r || m.to === e.r) cr[e.right] = false;
    },
    key(s) { const c = s.flags.castle; return (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : ''); },
  };

  const fiftyMove = {
    id: 'fiftyMove', label: 'Fifty-move rule',
    outcome(s) { return s.halfmove >= 100 ? draw('the fifty-move rule') : null; },
  };

  const repetition = {
    id: 'repetition', label: 'Threefold repetition',
    outcome(s, V, h) {
      if (!h || !h.length) return null;
      const k = h[h.length - 1];
      return h.filter((x) => x === k).length >= 3 ? draw('repetition') : null;
    },
  };

  const insufficient = {
    id: 'insufficient', label: 'Insufficient material',
    outcome(s, V) {
      const rest = s.board.filter((p) => p && !V.def(p).royal).map((p) => p[1]);
      return !rest.length || (rest.length === 1 && 'BN'.includes(rest[0])) ? draw('insufficient material') : null;
    },
  };

  const Classic = {
    id: 'classic',
    name: 'Classic',
    width: 8,
    height: 8,
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    pieces,
    rules: [doubleStep, enPassant, promotion, castling, fiftyMove, repetition, insufficient],
  };

  /* ---------- compose a playable variant from layers ---------- */
  function build(base, ...layers) {
    const V = { width: base.width, height: base.height, startFen: base.startFen, pieces: Object.assign({}, base.pieces), rules: base.rules.slice() };
    for (const L of layers) {
      if (!L) continue;
      Object.assign(V.pieces, L.pieces || {});
      if (L.without) V.rules = V.rules.filter((r) => !L.without.includes(r.id));
      V.rules = V.rules.concat(L.rules || []);
      if (L.startFen) V.startFen = L.startFen;
    }
    V.id = [base.id].concat(layers.filter(Boolean).map((l) => l.id)).join('+');
    V.size = V.width * V.height;
    V.types = Object.keys(V.pieces);
    V.files = 'abcdefghijklmnop'.slice(0, V.width);
    V.sq = (x, y) => y * V.width + x;
    V.x = (s) => s % V.width;
    V.y = (s) => Math.floor(s / V.width);
    V.inside = (x, y) => x >= 0 && y >= 0 && x < V.width && y < V.height;
    V.def = (p) => V.pieces[p[1]];
    return V;
  }

  /* ---------- kernel ---------- */
  function parseFen(V, fen) {
    const f = fen.trim().split(/\s+/);
    const board = new Array(V.size).fill(null);
    f[0].split('/').forEach((row, i) => {
      const y = V.height - 1 - i;
      let x = 0;
      for (const m of row.match(/\d+|./g)) {
        if (/\d/.test(m)) { x += +m; continue; }
        board[V.sq(x++, y)] = (m === m.toUpperCase() ? 'w' : 'b') + m.toUpperCase();
      }
    });
    const s = { board, turn: f[1] === 'b' ? 'b' : 'w', flags: {}, halfmove: +f[4] || 0, fullmove: +f[5] || 1 };
    for (const r of V.rules) if (r.setup) r.setup(s, f, V);
    return s;
  }

  function pieceMoves(V, s, from, piece, out) {
    const c = piece[0], fw = forward(c), x0 = V.x(from), y0 = V.y(from);
    for (const d of V.def(piece).moves) {
      for (const [dx, dy] of d.slide || d.leap) {
        let x = x0, y = y0;
        for (;;) {
          x += dx; y += dy * fw;
          if (!V.inside(x, y)) break;
          const to = V.sq(x, y), t = s.board[to];
          if (!t) { if (!d.captureOnly) out.push({ from, to, piece, captured: null }); }
          else { if (t[0] !== c && !d.moveOnly) out.push({ from, to, piece, captured: t }); break; }
          if (!d.slide) break;
        }
      }
    }
  }

  function pseudoMoves(V, s) {
    const raw = [];
    for (let sq = 0; sq < V.size; sq++) {
      const p = s.board[sq];
      if (p && p[0] === s.turn) pieceMoves(V, s, sq, p, raw);
    }
    for (const r of V.rules) if (r.generate) r.generate(s, raw, V);
    const out = [];
    for (const m of raw) {
      let exp = null;
      for (const r of V.rules) if (r.expand && (exp = r.expand(s, m, V))) break;
      if (exp) out.push(...exp); else out.push(m);
    }
    return out;
  }

  function makeMove(V, s, m) {
    const n = { board: s.board.slice(), turn: other(s.turn), flags: Object.assign({}, s.flags),
                halfmove: s.halfmove + 1, fullmove: s.fullmove + (s.turn === 'b' ? 1 : 0) };
    if (m.capSq != null) n.board[m.capSq] = null;
    n.board[m.from] = null;
    n.board[m.to] = m.promo ? m.piece[0] + m.promo : m.piece;
    if (m.captured || V.def(m.piece).resetsClock) n.halfmove = 0;
    for (const r of V.rules) if (r.apply) r.apply(s, n, m, V);
    return n;
  }

  function isAttacked(V, s, sq, by) {
    const fw = forward(by), x0 = V.x(sq), y0 = V.y(sq);
    for (const t of V.types) {
      for (const d of V.pieces[t].moves) {
        if (d.moveOnly) continue;
        for (const [dx, dy] of d.slide || d.leap) {
          let x = x0, y = y0;
          for (;;) {
            x -= dx; y -= dy * fw;
            if (!V.inside(x, y)) break;
            const p = s.board[V.sq(x, y)];
            if (p) { if (p === by + t) return true; break; }
            if (!d.slide) break;
          }
        }
      }
    }
    return false;
  }

  const royals = (V, s, c) => s.board.reduce((a, p, i) => (p && p[0] === c && V.def(p).royal ? a.concat(i) : a), []);
  const inCheck = (V, s, c) => royals(V, s, c).some((q) => isAttacked(V, s, q, other(c)));
  const legalMoves = (V, s) => pseudoMoves(V, s).filter((m) => !inCheck(V, makeMove(V, s, m), s.turn));

  function positionKey(V, s) {
    let k = s.board.map((p) => p || '..').join('') + s.turn;
    for (const r of V.rules) if (r.key) k += '|' + r.key(s, V);
    return k;
  }

  function outcome(V, s, history) {
    if (!legalMoves(V, s).length) {
      return inCheck(V, s, s.turn)
        ? { result: s.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate' }
        : draw('stalemate');
    }
    for (const r of V.rules) { const o = r.outcome && r.outcome(s, V, history); if (o) return o; }
    return null;
  }

  function toSan(V, s, m, legal) {
    let san;
    if (m.kind === 'castle') san = V.x(m.rookFrom) > V.x(m.from) ? 'O-O' : 'O-O-O';
    else {
      const cap = m.captured ? 'x' : '';
      if (V.def(m.piece).pawn) san = (cap ? V.files[V.x(m.from)] + 'x' : '') + sqName(V, m.to);
      else {
        const amb = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
        let dis = '';
        if (amb.length) {
          const f = V.files[V.x(m.from)], r = String(V.y(m.from) + 1);
          dis = !amb.some((o) => V.x(o.from) === V.x(m.from)) ? f : !amb.some((o) => V.y(o.from) === V.y(m.from)) ? r : f + r;
        }
        san = m.piece[1] + dis + cap + sqName(V, m.to);
      }
      if (m.promo) san += '=' + m.promo;
    }
    const n = makeMove(V, s, m);
    if (inCheck(V, n, n.turn)) san += legalMoves(V, n).length ? '+' : '#';
    return san;
  }

  function toFen(V, s) {
    const rows = [];
    for (let y = V.height - 1; y >= 0; y--) {
      let row = '', run = 0;
      for (let x = 0; x < V.width; x++) {
        const p = s.board[V.sq(x, y)];
        if (!p) { run++; continue; }
        if (run) { row += run; run = 0; }
        row += p[0] === 'w' ? p[1] : p[1].toLowerCase();
      }
      rows.push(row + (run || ''));
    }
    const c = s.flags.castle || {};
    const cs = (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '') || '-';
    const ep = s.flags.ep >= 0 ? sqName(V, s.flags.ep) : '-';
    return `${rows.join('/')} ${s.turn} ${cs} ${ep} ${s.halfmove} ${s.fullmove}`;
  }

  Chess.Classic = Classic;
  Chess.build = build;
  Chess.vocab = { ORTHO, DIAG, KNIGHT, ALL };
  Chess.Core = { other, forward, sqName, parseSq, parseFen, toFen, pseudoMoves, legalMoves, makeMove,
                 isAttacked, inCheck, royals, positionKey, outcome, toSan };
})(window);
