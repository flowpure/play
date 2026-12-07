/*
 * opponent.js · who plays against you.
 *
 * Classic layer: Stockfish if engine/stockfish.js is present (free, runs in the
 * player's browser, no server). Otherwise, and in the Anarchy layer, The Automaton.
 *
 * Elo mapping (slider 100 to 3000):
 *   >= 1320  Stockfish's own UCI_LimitStrength + UCI_Elo (its calibrated range)
 *   <  1320  Skill Level 0, shallow depth, plus a growing share of casual moves
 */
(function (root) {
  'use strict';
  const { Core, Engine } = root.Chess;
  const PATH = 'engine/stockfish.js';

  let worker = null, status = 'checking', name = 'Stockfish', onLine = null;
  const subs = [];
  const notify = () => subs.forEach((f) => f(status));

  function boot() {
    try { worker = new Worker(PATH); } catch (e) { status = 'none'; return notify(); }
    const fail = () => { if (status === 'ready') return; status = 'none'; try { worker.terminate(); } catch (e) {} notify(); };
    const timer = setTimeout(fail, 6000);
    worker.onerror = () => { clearTimeout(timer); fail(); };
    worker.onmessage = (e) => {
      const line = String(e.data);
      if (line.startsWith('id name ')) name = line.slice(8).split(' ').slice(0, 2).join(' ');
      if (line === 'uciok') { clearTimeout(timer); status = 'ready'; worker.postMessage('isready'); notify(); }
      if (line.startsWith('bestmove')) {
        if (skip > 0) { skip--; return; } // answer to a search we cancelled
        busy = false;
      }
      if (onLine) onLine(line);
    };
    worker.postMessage('uci');
  }

  let busy = false, skip = 0;
  const send = (c) => worker.postMessage(c);
  const uses = (layer) => status === 'ready' && layer === 'classic';
  function cancel() {
    onLine = null;
    if (busy) { send('stop'); skip++; busy = false; }
  }

  function fromUci(V, s, u) {
    const from = Core.parseSq(V, u.slice(0, 2)), to = Core.parseSq(V, u.slice(2, 4));
    const promo = u[4] ? u[4].toUpperCase() : undefined;
    return Core.legalMoves(V, s).find((m) => m.from === from && m.to === to && m.promo === promo) || null;
  }

  function stockfish(V, s, elo) {
    const legal = Core.legalMoves(V, s);
    if (elo < 1320 && Math.random() < ((1320 - elo) / 1220) * 0.35) {
      return Promise.resolve(legal[Math.floor(Math.random() * legal.length)]);
    }
    return new Promise((resolve) => {
      cancel();
      busy = true;
      onLine = (line) => {
        if (!line.startsWith('bestmove')) return;
        onLine = null;
        resolve(fromUci(V, s, line.split(' ')[1]) || legal[0]);
      };
      if (elo >= 1320) {
        send('setoption name Skill Level value 20');
        send('setoption name UCI_LimitStrength value true');
        send(`setoption name UCI_Elo value ${Math.min(3190, Math.round(elo))}`);
      } else {
        send('setoption name UCI_LimitStrength value false');
        send('setoption name Skill Level value 0');
      }
      send('position fen ' + Core.toFen(V, s));
      send(elo >= 1320 ? 'go movetime 700' : `go depth ${elo < 500 ? 1 : elo < 800 ? 2 : elo < 1100 ? 4 : 6}`);
    });
  }

  function automaton(V, s, elo, history) {
    return new Promise((resolve) => setTimeout(() => resolve(Engine.chooseMove(V, s, elo, history).move), 30));
  }

  root.Chess.Opponent = {
    choose: (V, s, elo, history, layer) => (uses(layer) ? stockfish(V, s, elo) : automaton(V, s, elo, history)),
    newGame: (layer) => { if (uses(layer)) { cancel(); send('ucinewgame'); } },
    cancel: () => { if (status === 'ready') cancel(); },
    label: (layer) => (uses(layer) ? name : 'Built-in (add Stockfish for full strength)'),
    subscribe: (f) => subs.push(f),
  };

  boot();
})(window);
