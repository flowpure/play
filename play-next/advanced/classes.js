/*
 * advanced/classes.js · first slice: Archess (queen), Unicorn (knight), Fortress (rook).
 * Each class: { name, card: { on, lines, keys }, onGain, moves, filter, abilities, noBallistics }.
 * Card text: {Term} marks a keyword (explained next to the board), **x** is bold. keys = the keyword footer.
 */
(function (root) {
  'use strict';
  const A = root.Chess.Adv, ALL = root.Chess.vocab.ALL;
  const near = (V, a, b) => a !== b && Math.abs(V.x(a) - V.x(b)) <= 1 && Math.abs(V.y(a) - V.y(b)) <= 1;
  const immune = (g, u) => { const K = A.classes[u.cls]; return !!(K && K.noBallistics && K.noBallistics(g, u)); };

  A.classes.Archess = {
    name: 'Archess',
    card: { on: ['Q'], lines: ['Shoot the first piece in any line, at any range. The queen stays put.', 'Any piece in between blocks the shot.', 'Never hits a {Royal} piece.'], keys: ['Ballistics', 'Once'] },
    abilities: {
      shoot: {
        once: true, label: 'Shoot', hint: 'Pick a target the arrow can reach, then tap it.',
        // first piece in each of the 8 lines; it must be an enemy, not royal, not immune
        targets(g, u) {
          const V = g.V, from = A.sqOf(g, u.id), out = [];
          for (const [dx, dy] of ALL) {
            let x = V.x(from), y = V.y(from);
            for (;;) {
              x += dx; y += dy;
              if (!V.inside(x, y)) break;
              const sq = V.sq(x, y), t = A.unitAt(g, sq);
              if (!t) continue;
              if (t.c !== u.c && t.id !== g.crown[t.c] && !immune(g, t)) out.push({ target: sq });
              break;
            }
          }
          return out;
        },
        run(g, u, a) { A.strike(g, a.target, u); A.syncBoard(g); },
      },
    },
  };

  A.classes.Unicorn = {
    name: 'Unicorn', icon: 'U',                     // its own figure: the knight with a horn
    card: { on: ['N'], lines: ['Survives the first {Strike}: the halo breaks and the attacker bounces back.', 'Ignores all {Effects}.', 'Worth 6 as an enemy {Trophy}.'], keys: ['Passive', 'Blessed', 'Enchanted'] },
    onGain(g, u) { u.st.halo = 2; u.st.enchanted = true; },
  };

  A.classes.Fortress = {
    name: 'Fortress',
    card: { on: ['R'], lines: ['**Guard** (starts here): stands still, can’t capture or give check.', '**Guard**: no enemy may enter the 8 squares around it. Only knights can take it. Immune to {Ballistics}.', '**Free**: moves like a rook.'], keys: ['Mode'] },
    onGain(g, u) { u.st.guard = true; },
    noBallistics: (g, u) => !!u.st.guard,
    filter(g, u, m) {
      if (!u.st.guard) return true;
      const sq = A.sqOf(g, u.id);
      if (m.from === sq || m.rookFrom === sq) return false;           // stands still, never castles
      if (m.to === sq && m.piece[1] !== 'N') return false;            // only a knight can storm it
      if (m.piece[0] !== u.c && (near(g.V, sq, m.to) || (m.rookTo != null && near(g.V, sq, m.rookTo)))) return false;
      return true;
    },
    abilities: {
      mode: { label: (u) => (u.st.guard ? 'Free' : 'Guard'), hint: (u) => (u.st.guard ? 'Open the ring and move like a rook again. Tap the Fortress to confirm.' : 'Close the ring around it again. Tap the Fortress to confirm.'), run(g, u) { u.st.guard = !u.st.guard; } },
    },
  };
})(window);
