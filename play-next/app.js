/*
 * app.js · board, pieces, input, animation, game flow.
 * Rule-agnostic: it reads boards from Chess.Core and diffs them, so any future
 * rule that moves, adds or removes pieces animates for free.
 */
(function () {
  'use strict';
  const { Core, Opponent } = window.Chess;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem('play.chess.' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('play.chess.' + k, v); } catch (e) { /* no storage */ } },
  };
  const MS = 180;                              // slide time
  const SPRING = 'cubic-bezier(.34,1.4,.5,1)';

  /* pieces/wP.svg, pieces/bK.svg … (Cburnett set) */
  const pieceImg = (p) => `<img class="pc" src="pieces/${p}.svg" alt="" draggable="false">`;
  // advanced: a piece is a container (image + its look), so a class change moves, scales and tilts with the figure
  const boardPiece = (p) => (ADV ? `<span class="pc"><img class="pi" src="pieces/${p}.svg" alt="" draggable="false"></span>` : pieceImg(p));
  'wb'.split('').forEach((c) => 'PNBRQK'.split('').forEach((t) => { new Image().src = `pieces/${c}${t}.svg`; }));

  /* ---------- state ---------- */
  const V = Chess.build(Chess.Classic);
  let G = null;
  let flipped = false, selected = -1, drag = null, aimSq = -1, hoverSq = -1;
  let elo = +store.get('elo') || 1200;

  const boardEl = $('board'), layerEl = $('pieces'), wrap = $('wrap');
  // coordinates live in the board's ink frame, light on dark
  const frameEl = document.createElement('div');
  frameEl.className = 'frame';
  frameEl.setAttribute('aria-hidden', 'true');
  wrap.insertBefore(frameEl, wrap.firstChild);
  let frameKey = '';
  function renderFrame() {
    const key = String(flipped);
    if (key === frameKey) return;
    frameKey = key;
    let h = '';
    for (let x = 0; x < V.width; x++) { const [c] = cellPos(V.sq(x, 0)); h += `<i class="f" style="left:${((c + 0.5) / V.width) * 100}%">${V.files[x]}</i>`; }
    for (let y = 0; y < V.height; y++) { const [, r] = cellPos(V.sq(0, y)); h += `<i class="r" style="top:${((r + 0.5) / V.height) * 100}%">${y + 1}</i>`; }
    frameEl.innerHTML = h;
  }

  const els = new Map(); // square -> { el, p }

  /* the position on screen: live, or a point in the game you're browsing */
  const live = () => G.view === G.moves.length;
  const shown = () => (live()
    ? { state: G.state, last: G.last, adv: G.adv }
    : { state: G.snaps[G.view].state, last: G.view ? G.moves[G.view - 1].m : null, adv: G.snaps[G.view].adv });

  /* PLAY Next defaults to Advanced: pieces retain identity, classes, cards and abilities. */
  const ADV = !new URLSearchParams(location.search).has('classic') && window.Chess.Adv ? window.Chess.Adv : null;
  if (ADV) root.classList.add('adv');
  let pick = null;                              // { kind: 'card', card } or { kind: 'shoot', unit, acts }
  const checked = (s, a) => (a ? ADV.inCheck(a, s.turn) : Core.inCheck(V, s, s.turn));
  const royalSq = (s, a, c) => (a ? ADV.crownSq(a, c) : Core.royals(V, s, c)[0]);

  /* ---------- geometry ---------- */
  const cellPos = (sq) => (flipped ? [V.width - 1 - V.x(sq), V.y(sq)] : [V.x(sq), V.height - 1 - V.y(sq)]);
  function sqAt(cx, cy) {
    const r = boardEl.getBoundingClientRect();
    const c = Math.floor(((cx - r.left) / r.width) * V.width), row = Math.floor(((cy - r.top) / r.height) * V.height);
    if (c < 0 || row < 0 || c >= V.width || row >= V.height) return -1;
    return flipped ? V.sq(V.width - 1 - c, row) : V.sq(c, V.height - 1 - row);
  }
  const place = (el, sq) => { const [c, r] = cellPos(sq); el.style.transform = `translate(${c * 100}%, ${r * 100}%)`; };
  const sized = (el) => { el.style.width = 100 / V.width + '%'; el.style.height = 100 / V.height + '%'; return el; };
  const isTarget = (from, to) => G.legal.some((m) => m.from === from && m.to === to);

  /* ---------- squares ---------- */
  boardEl.style.gridTemplateColumns = `repeat(${V.width}, minmax(0, 1fr))`;
  boardEl.style.gridTemplateRows = `repeat(${V.height}, minmax(0, 1fr))`;
  const cells = [];
  for (let i = 0; i < V.size; i++) {
    const d = document.createElement("div");
    boardEl.appendChild(d); cells.push(d);
  }

  function renderSquares() {
    const { state: s, last, adv } = shown();
    const checkSq = checked(s, adv) ? royalSq(s, adv, s.turn) : -1;
    const targets = selected >= 0 && live() && !pick ? G.legal.filter((m) => m.from === selected) : [];
    const picks = advPicks();
    cells.forEach((el, i) => {
      const r = Math.floor(i / V.width), c = i % V.width;
      const sq = flipped ? V.sq(V.width - 1 - c, r) : V.sq(c, V.height - 1 - r);
      const x = V.x(sq), y = V.y(sq);
      let cls = 'sq ' + ((x + y) % 2 === 0 ? 'd' : 'l');
      if (last && (last.from === sq || last.to === sq)) cls += ' last';
      if (sq === checkSq) cls += ' check';
      const t = targets.find((m) => m.to === sq);
      if (t && !t.captured) cls += ' dot' + (sq === aimSq ? ' aim' : '');
      else if (t && t.kind === 'ep') cls += ' ep' + (sq === aimSq ? ' aim' : '');   // en passant: the square you land on gets a ring
      if (picks.has(sq) && !picks.get(sq)) cls += ' pick';                    // card target: an empty-looking ring
      if (el.className !== cls) el.className = cls;
      const label = (c === 0 ? `<i class="rk">${y + 1}</i>` : '') + (r === V.height - 1 ? `<i class="fl">${V.files[x]}</i>` : '');
      if (el.dataset.label !== label) { el.innerHTML = label; el.dataset.label = label; }
    });
    dodgeStickers();
    // capturable pieces pulse themselves (en passant: the pawn that would be taken)
    const prey = new Map();
    for (const m of targets) if (m.captured) prey.set(m.capSq != null ? m.capSq : m.to, m.to === aimSq);
    for (const [sq, foe] of picks) if (foe) prey.set(sq, sq === aimSq);       // arrow targets pulse like prey
    for (const [sq, o] of els) {
      o.el.classList.toggle('elig', picks.has(sq) && !picks.get(sq));          // pieces a card can go on
      const on = prey.has(sq);
      o.el.classList.toggle('prey', on);
      o.el.classList.toggle('aim', on && prey.get(sq));
      o.el.classList.toggle('b', o.p[0] === 'b');
      o.el.classList.toggle('sel', sq === selected && live() && !(drag && drag.active));
      // hovering one of your own pieces (not the selected one) lifts it to the aimed size, like a capture target
      o.el.classList.toggle('hov', sq === hoverSq && sq !== selected && o.p[0] === G.player && canMove() && !drag);
    }
    wrap.classList.toggle('can', !!canMove());
    wrap.classList.toggle('past', !live());
    syncPulses();
    renderMarks();
    renderZone();
    renderAim();
    renderGraves();
    renderInspect();
    renderFrame();
  }

  function setAim(sq) {
    const a = selected >= 0 && sq >= 0 && isTarget(selected, sq) ? sq : -1;
    if (a !== aimSq) { aimSq = a; renderSquares(); }
  }

  const anim = (el, frames, opts) => (el && el.animate ? el.animate(frames, opts) : null);

  /* ---------- motion ---------- */
  // Timing follows the golden ratio: a drop is a slide ÷ φ, and a slide grows by at most φ^¼ (≈ +13 %)
  // from the shortest move to corner-to-corner, scaled by √distance (how a hand actually moves).
  const PHI = (1 + Math.sqrt(5)) / 2;
  const DROP = Math.round(MS / PHI);                                  // 111 ms
  const FAR = Math.sqrt(Math.hypot(V.width - 1, V.height - 1));
  function slideTime(from, to) {
    const d = Math.hypot(V.x(to) - V.x(from), V.y(to) - V.y(from));
    const t = Math.max(0, (Math.sqrt(d) - 1) / (FAR - 1));
    return Math.round(MS * Math.pow(PHI, 0.25 * t));                  // 180 … 203 ms
  }

  // paper-cut shadows: short and nearly sharp; they only grow (and soften a touch) with height
  const FLAT = 'drop-shadow(0 0 0 rgba(0,0,0,0))';
  const TOUCH = 'drop-shadow(0 2px .5px rgba(0,0,0,.2))';
  const LIFT = 'drop-shadow(0 5px 1px rgba(0,0,0,.22))';
  const DOWN = 'cubic-bezier(.55,0,1,.6)';        // accelerating into the board

  /* a real piece: barely off the board, straight across, down with a crisp click */
  function glide(pc, T) {
    const k = (ms) => ms / (T + 30);
    anim(pc, [
      { transform: 'none', filter: FLAT },
      { transform: 'translateY(-2.5%) scale(1.015)', filter: TOUCH, offset: k(40) },
      { transform: 'translateY(-2.5%) scale(1.015)', filter: TOUCH, offset: k(T - 30), easing: DOWN },
      { transform: 'translateY(.4%) scale(1.01, .985)', filter: FLAT, offset: k(T) },
      { transform: 'none', filter: FLAT },
    ], { duration: T + 30, easing: 'linear' });
  }

  function setDown(pc) {
    anim(pc, [
      { transform: 'translateY(-4%) scale(1.14)', filter: LIFT, easing: DOWN },
      { transform: 'translateY(.4%) scale(1.01, .985)', filter: FLAT, offset: 0.7 },
      { transform: 'none', filter: FLAT },
    ], { duration: DROP });
  }

  /* ---------- capture: the target steps aside, the attacker swings its base and flicks it off ---------- */
  const SIDE = 11;                  // % of a square each piece shifts so they stand side by side
  const WIND = 60, FLICK = 42, BACK = 90;
  function kick(pc, dir, approach, dragged) {
    // pivot near the head; the base swings back (wind-up) and then flicks towards the target
    const T = approach + WIND + FLICK + BACK, k = (ms) => ms / T;
    const off = `translateX(${-dir * SIDE}%)`;
    pc.style.transformOrigin = '50% 18%';
    const a = anim(pc, [
      { transform: dragged ? 'translateY(-4%) scale(1.14)' : 'none', filter: dragged ? LIFT : FLAT },
      { transform: dragged ? `${off} translateY(-2%)` : 'translateY(-2.5%) scale(1.015)', filter: TOUCH, offset: k(dragged ? approach * 0.5 : 40) },
      { transform: `${off} translateY(-1%)`, filter: TOUCH, offset: k(approach - 20), easing: DOWN },
      { transform: off, filter: FLAT, offset: k(approach) },
      { transform: `${off} rotate(${dir * 13}deg)`, filter: FLAT, offset: k(approach + WIND), easing: 'cubic-bezier(.5,0,.2,1)' },
      { transform: `${off} rotate(${-dir * 17}deg)`, filter: FLAT, offset: k(approach + WIND + FLICK) },
      { transform: 'none', filter: FLAT },
    ], { duration: T, easing: 'ease-out' });
    if (a) a.onfinish = () => { pc.style.transformOrigin = ''; };
    return approach + WIND + FLICK * 0.7;                              // moment of contact
  }

  function fly(o, sq, dir, approach, hit) {
    // expects the kick: steps aside on its square during the approach, holds, then flies to the near edge
    const [c] = cellPos(sq);
    const x = dir * (dir < 0 ? c + 1.4 : V.width - c + 0.4) * 100;
    const spin = dir * (28 + Math.random() * 14);
    const T = hit + 400, k = (ms) => ms / T;
    o.el.style.zIndex = 6;
    anim(o.el.firstElementChild, [
      { transform: 'none', opacity: 1 },
      { transform: `translateX(${dir * SIDE}%) rotate(${dir * 2}deg)`, opacity: 1, offset: k(approach), easing: 'linear' },
      { transform: `translateX(${dir * SIDE}%) rotate(${dir * 2}deg)`, opacity: 1, offset: k(hit), easing: 'cubic-bezier(.15,.85,.35,1)' },
      { transform: `translate(${x * 0.55}%, -32%) rotate(${spin * 0.6}deg)`, opacity: 1, offset: k(hit + 200) },
      { transform: `translate(${x}%, -10%) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: T, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
  }

  /* ---------- combo effects: one look ----------
     Flat cut-out layers: a dark ink outline, a base colour, a lighter top layer, a short hard shadow.
     All 2D; depth comes only from stacked layers and their shadows. */
  const INK = '#141416';
  const CUT = 'drop-shadow(0 var(--cut) 0 rgba(0,0,0,.26))';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const f1 = (v) => v.toFixed(1);

  // effects spawned at a moment; a takeback or new game cancels anything not yet born
  function later(at, fn) {
    const g = G, epoch = critEpoch;
    setTimeout(() => { if (G === g && epoch === critEpoch) fn(); }, at);
  }
  function cellFx(cls, sq, under) {
    const el = sized(document.createElement('div'));
    el.className = 'cfx ' + cls;
    place(el, sq);
    if (under) layerEl.insertBefore(el, layerEl.firstChild); else layerEl.appendChild(el);
    return el;
  }
  const squarePx = () => boardEl.getBoundingClientRect().width / V.width;
  // outline = square ÷ φ⁷, cut-out shadow = outline × φ; kept in step with the board size
  let lineW = 2.5;
  const inkSize = () => {
    const s = squarePx(); if (!s) return;
    const ink = s / Math.pow(PHI, 7);
    lineW = ink;
    root.style.setProperty("--line", ink.toFixed(2) + "px");
    root.style.setProperty("--cut", (ink * PHI).toFixed(2) + "px");
  };
  inkSize();
  if (window.ResizeObserver) new ResizeObserver(inkSize).observe(boardEl); else addEventListener("resize", inkSize);

  // a closed wobbly blob through jittered points, smoothed through midpoints; some points reach out as lobes
  function blobPath(cx, cy, r, n, wob, reach, R = Math.random) {
    const rr = (a, b) => a + R() * (b - a);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + rr(-0.3, 0.3)) / n) * Math.PI * 2;
      let k = 1 + rr(-wob, wob);
      if (R() < reach) k *= rr(1.25, 1.65);
      pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
    }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const m = mid(pts[n - 1], pts[0]);
    let d = `M${f1(m[0])} ${f1(m[1])}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = mid(p, pts[(i + 1) % n]);
      d += `Q${f1(p[0])} ${f1(p[1])} ${f1(q[0])} ${f1(q[1])}`;
    }
    return d + 'Z';
  }
  const blobPathR = (R, cx, cy, r, n, wob) => blobPath(cx, cy, r, n, wob, 0.2, R);

  // an ink splat: thick uneven body, a lighter top layer, a glossy fleck, droplets thrown around it.
  // px = how wide it will be drawn; the outline follows its size (≈ 3.5 % of it) but never exceeds the standard line,
  // so a tiny stain gets a fine edge instead of looking like an empty frame
  const INKS = { blue: ['#00a3ff', '#5fd3ff'], pink: ['#ff2e9a', '#ff8ccb'], gold: ['#ffc400', '#ffe46b'] };
  function splat(color, drops, reach, px = squarePx(), R = Math.random) {
    const [base, top] = INKS[color], u = 200 / Math.max(px, 1), rr = (a, b) => a + R() * (b - a);
    const body = Math.min(lineW, px * 0.035) * u, fine = body * 0.75;
    let dots = '';
    for (let i = 0; i < drops; i++) {
      const a = rr(0, Math.PI * 2), r = rr(54, 90), s = rr(4.5, 10);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const edge = (s * 2) / u >= 4 ? `stroke="${INK}" style="stroke-width:${f1(fine)};vector-effect:none"` : '';
      dots += `<path class="drop" data-x="${f1(-x * 0.65)}" data-y="${f1(-y * 0.65)}" d="${blobPath(x, y, s, 7, 0.18, 0, R)}" fill="${base}" ${edge}/>`;
    }
    return `<svg class="splat" viewBox="-100 -100 200 200" overflow="visible">${dots}`
      + `<path d="${blobPath(0, 0, 40, 13, 0.14, reach, R)}" fill="${base}" stroke="${INK}" stroke-linejoin="round" style="stroke-width:${f1(body)};vector-effect:none"/>`
      + `<path d="${blobPath(-6, -7, 24, 9, 0.16, 0.15, R)}" fill="${top}"/>`
      + `<ellipse cx="-15" cy="-17" rx="7.5" ry="4.2" fill="#fff" opacity=".85" transform="rotate(-28 -15 -17)"/></svg>`;
  }

  // thick liquid: oozes out with a little overshoot, sits, then sinks into the dark and fades
  function ooze(svg, D, hold) {
    anim(svg, [
      { transform: 'scale(.14, .1)', filter: `${CUT} brightness(1.15)` },
      { transform: 'scale(1.07, 1.03)', filter: `${CUT} brightness(1.05)`, offset: 0.09, easing: 'cubic-bezier(.3,0,.4,1)' },
      { transform: 'scale(.98, 1.01)', filter: `${CUT} brightness(1)`, offset: 0.15 },
      { transform: 'scale(1)', filter: `${CUT} brightness(1)`, offset: 0.2 },
      { transform: 'scale(1.01)', filter: `${CUT} brightness(1)`, offset: hold, easing: 'ease-in' },
      { transform: 'scale(1.03)', filter: `${CUT} brightness(.28)`, offset: 0.86 },
      { transform: 'scale(1.03)', filter: `${CUT} brightness(.1)`, opacity: 0 },
    ], { duration: D, easing: 'ease-out', fill: 'forwards' });
    svg.querySelectorAll('.drop').forEach((d) => anim(d, [
      { transform: `translate(${d.dataset.x}px, ${d.dataset.y}px) scale(.3)` },
      { transform: 'none', offset: 0.12, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: 'none' },
    ], { duration: D * 0.9, easing: 'cubic-bezier(.15,.8,.3,1)', fill: 'forwards' }));
  }

  /* ---------- combo level 2: the attacker hops up and slams the piece into the board; blue ink floods out ---------- */
  const RISE = 95, HANG = 45, FALL = 55, HIGH = 'drop-shadow(0 12px 2px rgba(0,0,0,.18))';
  function slam(pc, approach, dragged) {
    const hit = approach + RISE + HANG + FALL, T = hit + 190, k = (ms) => ms / T;
    pc.style.transformOrigin = '50% 87%';
    const a = anim(pc, [
      { transform: dragged ? 'translateY(-4%) scale(1.14)' : 'none', filter: dragged ? LIFT : FLAT },
      { transform: 'translateY(-14%) scale(1.06)', filter: LIFT, offset: k(approach), easing: 'cubic-bezier(.2,.7,.3,1)' },
      { transform: 'translateY(-34%) scale(1.12)', filter: HIGH, offset: k(approach + RISE) },
      { transform: 'translateY(-36%) scale(1.13)', filter: HIGH, offset: k(approach + RISE + HANG), easing: 'cubic-bezier(.7,0,1,.4)' },
      { transform: 'translateY(2%) scale(1.14, .84)', filter: FLAT, offset: k(hit), easing: 'cubic-bezier(.3,1.5,.5,1)' },
      { transform: 'translateY(-1%) scale(.97, 1.04)', filter: FLAT, offset: k(hit + 90) },
      { transform: 'none', filter: FLAT },
    ], { duration: T, easing: 'linear' });
    if (a) a.onfinish = () => { pc.style.transformOrigin = ''; };
    return hit;
  }

  function stomped(o, hit) {
    const pc = o.el.firstElementChild, T = hit + 260, k = (ms) => ms / T;
    pc.style.transformOrigin = '50% 87%';
    anim(pc, [
      { transform: 'none', filter: 'brightness(1)', opacity: 1 },
      { transform: 'none', filter: 'brightness(1)', opacity: 1, offset: k(hit), easing: 'cubic-bezier(.2,.9,.3,1)' },
      { transform: 'scale(1.32, .16)', filter: 'brightness(.6)', opacity: 1, offset: k(hit + 70) },
      { transform: 'scale(1.4, .08)', filter: 'brightness(.4)', opacity: 0 },
    ], { duration: T, easing: 'linear', fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
  }

  function splash(sq, at) {
    later(at, () => {
      const el = cellFx('pool', sq, true);
      el.innerHTML = splat('blue', 7, 0.35, squarePx() * 1.7);
      ooze(el.firstChild, 1800, 0.55);
      setTimeout(() => el.remove(), 1840);
    });
  }

  /* ---------- combo level 3: the attacker turns a spray can into a torch; the piece catches fire,
     burns from its base up and crumbles into ash ---------- */
  const HOLD = 26;                 // % of a square the attacker keeps back while it sprays
  const STEP = 16;                 // % the target staggers aside
  const SPRAY = 230;               // can up → flame reaches the target
  function torch(pc, dir, approach, dragged) {
    const ign = approach + SPRAY, T = ign + 640, k = (ms) => ms / T;
    const back = (p) => `translateX(${-dir * p}%)`;
    anim(pc, [
      { transform: dragged ? 'translateY(-4%) scale(1.14)' : 'none', filter: dragged ? LIFT : FLAT },
      { transform: `${back(HOLD)} translateY(-2.5%)`, filter: TOUCH, offset: k(Math.max(0, approach - 20)), easing: DOWN },
      { transform: back(HOLD), filter: FLAT, offset: k(approach) },
      { transform: `${back(HOLD)} rotate(${-dir * 4}deg)`, filter: FLAT, offset: k(approach + 90) },
      { transform: `${back(HOLD + 3)} rotate(${-dir * 7}deg)`, filter: FLAT, offset: k(ign + 60) },
      { transform: `${back(HOLD + 1)} rotate(${-dir * 5}deg)`, filter: FLAT, offset: k(ign + 300) },
      { transform: back(HOLD), filter: FLAT, offset: k(ign + 440) },
      { transform: 'none', filter: TOUCH, offset: k(ign + 600) },
      { transform: 'none', filter: FLAT },
    ], { duration: T, easing: 'ease-out' });
    return ign;
  }

  const CAN = `<svg class="can" viewBox="0 0 20 40" overflow="visible">
    <rect x="8" y="0" width="4" height="4.5" rx="1" fill="${INK}"/>
    <path d="M4 11 Q4 4 10 4 Q16 4 16 11 Z" fill="#f4f4f6" stroke="${INK}" stroke-width="2"/>
    <rect x="2" y="10" width="16" height="28" rx="4" fill="#ffd60a" stroke="${INK}" stroke-width="2.2"/>
    <rect x="2" y="16" width="16" height="6" fill="${INK}"/>
    <rect x="5" y="24" width="2.6" height="11" rx="1.3" fill="#fff6b0"/></svg>`;
  const JET = `<svg class="jet" viewBox="0 0 100 40" preserveAspectRatio="none" overflow="visible">
    <path d="M0 20 C30 9 62 1 100 5 C91 20 91 20 100 35 C62 39 30 31 0 20Z" fill="#ff5a1f" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M5 20 C30 13 58 8 90 11 C84 20 84 20 90 29 C58 32 30 27 5 20Z" fill="#ffb020"/>
    <path d="M9 20 C30 16 50 14 72 16 C68 20 68 20 72 24 C50 26 30 24 9 20Z" fill="#fff3a3"/></svg>`;

  function sprayFx(sq, dir, approach) {
    later(approach, () => {
      const el = cellFx('torch', sq);
      el.innerHTML = `<div class="mir" style="transform: scaleX(${dir})">${CAN}${JET}</div>`;
      const can = el.querySelector('.can'), jet = el.querySelector('.jet');
      const D = SPRAY + 520;
      anim(can, [
        { transform: 'rotate(20deg) scale(0)', opacity: 1 },
        { transform: 'rotate(74deg) scale(1.1)', offset: 0.12, easing: 'cubic-bezier(.3,1.5,.5,1)' },
        { transform: 'rotate(68deg) scale(1)', offset: 0.2 },
        { transform: 'rotate(66deg) translate(2%, 1%)', offset: 0.45 },
        { transform: 'rotate(70deg) translate(-2%, 0)', offset: 0.6 },
        { transform: 'rotate(68deg) scale(1)', opacity: 1, offset: 0.84 },
        { transform: 'rotate(30deg) scale(0)', opacity: 0 },
      ], { duration: D, easing: 'ease-out', fill: 'forwards' });
      const flick = [];
      for (let t = 0.3; t < 0.78; t += 0.06) flick.push({ transform: `rotate(14deg) scale(${f1(rnd(.9, 1.06) * 10) / 10}, ${f1(rnd(.75, 1.15) * 10) / 10})`, offset: t });
      anim(jet, [
        { transform: 'rotate(14deg) scale(0, .4)', opacity: 1 },
        { transform: 'rotate(14deg) scale(0, .4)', offset: 0.18, easing: 'cubic-bezier(.2,.9,.3,1)' },
        { transform: 'rotate(14deg) scale(1.05, 1)', offset: 0.3 },
        ...flick,
        { transform: 'rotate(14deg) scale(.9, .9)', opacity: 1, offset: 0.82 },
        { transform: 'rotate(14deg) scale(0, .3)', opacity: 0 },
      ], { duration: D, easing: 'linear', fill: 'forwards' });
      setTimeout(() => el.remove(), D + 30);
    });
  }

  function burn(o, dir, approach, hit) {
    const pc = o.el.firstElementChild, B = 720, T = hit + B, k = (ms) => ms / T;
    const off = `translateX(${dir * STEP}%)`;
    o.el.style.zIndex = 6;
    anim(pc, [
      { transform: 'none', clipPath: 'inset(0 0 12% 0)', filter: 'brightness(1) sepia(0)' },
      { transform: off, clipPath: 'inset(0 0 12% 0)', filter: 'brightness(1) sepia(0)', offset: k(approach) },
      { transform: `${off} rotate(${dir * 6}deg)`, clipPath: 'inset(0 0 12% 0)', filter: 'brightness(1.1) sepia(.3)', offset: k(hit + 60) },
      { transform: off, clipPath: 'inset(0 0 12% 0)', filter: 'brightness(.9) sepia(.5)', offset: k(hit + 140), easing: 'cubic-bezier(.4,0,.7,1)' },
      { transform: off, clipPath: 'inset(0 0 91% 0)', filter: 'brightness(.5) sepia(.8)' },
    ], { duration: T, easing: 'linear', fill: 'forwards' });
    const rise = (el, from) => anim(el, [
      { bottom: from, opacity: 0 },
      { bottom: from, opacity: 1, offset: 0.08 },
      { bottom: from, opacity: 1, offset: 0.2, easing: 'cubic-bezier(.4,0,.7,1)' },
      { bottom: '84%', opacity: 1, offset: 0.92 },
      { bottom: '90%', opacity: 0 },
    ], { duration: B, delay: hit, easing: 'linear', fill: 'both' });
    // the glowing front, cut to the piece's own shape
    const front = document.createElement('div');
    front.className = 'front';
    front.style.transform = off;
    front.style.webkitMaskImage = front.style.maskImage = `url(pieces/${o.p}.svg)`;
    front.innerHTML = '<b></b>';
    o.el.appendChild(front);
    rise(front.firstChild, '12%');
    // flames ride the front: cut-out tongues, each flickering on its own beat
    const blaze = document.createElement('div');
    blaze.className = 'blaze';
    blaze.style.transform = off;
    for (let n = 0; n < 5; n++) {
      const t = document.createElement('b');
      t.style.left = 24 + n * 13 + rnd(-3, 3) + '%';
      t.style.setProperty('--h', f1(rnd(0.8, 1.25)));
      t.style.animationDelay = -rnd(0, 0.3).toFixed(2) + 's';
      blaze.appendChild(t);
    }
    o.el.appendChild(blaze);
    rise(blaze, '8%');
    // ash falls to the floor and settles in a little heap; a few sparks rise
    const ash = document.createElement('div');
    ash.className = 'ash';
    ash.style.transform = off;
    o.el.appendChild(ash);
    later(hit + 140, () => {
      const L = B - 140;
      for (let n = 0; n < 16; n++) {
        const t = n / 16, h = 12 + 76 * t, d = document.createElement('i');
        d.style.left = rnd(30, 70) + '%';
        d.style.bottom = h + '%';
        d.style.width = d.style.height = rnd(4, 7.5) + '%';
        d.style.background = Math.random() < 0.3 ? '#8a8a90' : '#3b3b40';
        ash.appendChild(d);
        anim(d, [
          { transform: 'translate(-50%, 0)', bottom: h + '%', opacity: 0 },
          { transform: 'translate(-50%, 0)', bottom: h + '%', opacity: 1, offset: 0.08 },
          { transform: `translate(${-50 + rnd(-140, 140)}%, 0) rotate(${rnd(-90, 90)}deg)`, bottom: rnd(11, 15) + '%', opacity: 1, offset: 0.6, easing: 'ease-out' },
          { transform: `translate(${-50 + rnd(-160, 160)}%, 0) rotate(${rnd(-90, 90)}deg)`, bottom: '12%', opacity: 0 },
        ], { duration: 900, delay: L * t * 0.9, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'both' });
      }
      for (let n = 0; n < 6; n++) {
        const s = document.createElement('i');
        s.className = 'spark';
        s.style.left = rnd(32, 68) + '%';
        s.style.bottom = 12 + 70 * (n / 6) + '%';
        ash.appendChild(s);
        anim(s, [
          { transform: 'translate(-50%, 0) scale(1)', opacity: 0 },
          { transform: 'translate(-50%, -40%) scale(1)', opacity: 1, offset: 0.15 },
          { transform: `translate(${-50 + rnd(-200, 200)}%, ${-rnd(500, 900)}%) scale(.4)`, opacity: 0 },
        ], { duration: 620, delay: L * (n / 6) * 0.9, easing: 'ease-out', fill: 'both' });
      }
      const heap = document.createElement('u');
      ash.appendChild(heap);
      anim(heap, [
        { transform: 'translateX(-50%) scale(.2, .2)', opacity: 0 },
        { transform: 'translateX(-50%) scale(1)', opacity: 1, offset: 0.45 },
        { transform: 'translateX(-50%) scale(1)', opacity: 1, offset: 0.8 },
        { transform: 'translateX(-50%) scale(1.1, .6)', opacity: 0 },
      ], { duration: L + 700, easing: 'ease-out', fill: 'both' });
    });
    setTimeout(() => o.el.remove(), T + 760);
  }

  /* ---------- combo level 4+: an ink bomb · the board shakes, neighbours get knocked and splattered ---------- */
  const TOSS = 130, FLIGHT = 220, FUSE = 440;
  function bomber(pc, dir, approach, dragged) {
    const toss = approach + TOSS, land = toss + FLIGHT, boom = land + FUSE, T = boom + 560, k = (ms) => ms / T;
    const off = (p) => `translateX(${-dir * p}%)`;
    anim(pc, [
      { transform: dragged ? 'translateY(-4%) scale(1.14)' : 'none', filter: dragged ? LIFT : FLAT },
      { transform: `${off(16)} translateY(-2.5%)`, filter: TOUCH, offset: k(Math.max(0, approach - 20)), easing: DOWN },
      { transform: off(16), filter: FLAT, offset: k(approach) },
      { transform: `${off(19)} rotate(${-dir * 10}deg)`, filter: FLAT, offset: k(approach + TOSS * 0.6) },
      { transform: `${off(14)} rotate(${dir * 8}deg)`, filter: FLAT, offset: k(toss) },
      { transform: `${off(28)} translateY(-13%)`, filter: LIFT, offset: k(toss + FLIGHT * 0.5), easing: 'ease-in' },
      { transform: off(36), filter: FLAT, offset: k(land) },
      { transform: `${off(37)} translateY(1%) scale(1.06, .92)`, filter: FLAT, offset: k(land + 110) },
      { transform: `${off(37)} translateY(1%) scale(1.04, .94)`, filter: FLAT, offset: k(boom) },
      { transform: `${off(54)} translateY(-7%) rotate(${-dir * 15}deg)`, filter: LIFT, offset: k(boom + 110), easing: 'cubic-bezier(.3,1.3,.5,1)' },
      { transform: 'none', filter: FLAT },
    ], { duration: T, easing: 'ease-out' });
    return { toss, land, boom };
  }

  const BOMB = `<svg class="bomb" viewBox="0 0 40 44" overflow="visible">
    <path d="M25 11 Q30 2 37 5" fill="none" stroke="#8b6b4e" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="13" y="8" width="11" height="7" rx="1.5" fill="#ff2e9a" stroke="${INK}" stroke-width="2"/>
    <circle cx="18.5" cy="27" r="15" fill="#26262b" stroke="${INK}" stroke-width="2.2"/>
    <path d="M9 22 Q11 15 18 14" fill="none" stroke="#ff8ccb" stroke-width="3" stroke-linecap="round"/>
    <g class="fuse"><path d="M37 -1 L38.6 3.2 L43 3.6 L39.4 6.2 L40.6 10.5 L37 8 L33.4 10.5 L34.6 6.2 L31 3.6 L35.4 3.2Z" fill="#ffd60a" stroke="${INK}" stroke-width="1.4"/></g></svg>`;

  function bombFx(sq, dir, t) {
    later(t.toss, () => {
      const el = cellFx('bombs', sq);
      el.innerHTML = BOMB;
      const b = el.firstChild, x = (p) => 50 + dir * (p - 50) + '%';
      anim(b, [
        { left: x(30), top: '52%', transform: 'translate(-50%, -100%) rotate(0deg) scale(.6)' },
        { left: x(44), top: '18%', transform: `translate(-50%, -100%) rotate(${dir * 160}deg) scale(1)`, offset: 0.5, easing: 'ease-in' },
        { left: x(56), top: '92%', transform: `translate(-50%, -100%) rotate(${dir * 340}deg) scale(1)` },
      ], { duration: FLIGHT, easing: 'ease-out', fill: 'forwards' });
      // lands, settles, swells faster and faster as the fuse runs out
      const swell = [
        { left: x(56), top: '92%', transform: `translate(-50%, -100%) rotate(${dir * 340}deg) scale(1.08, .9)` },
        { left: x(57), top: '86%', transform: `translate(-50%, -100%) rotate(${dir * 352}deg)`, offset: 0.12 },
        { left: x(57), top: '92%', transform: `translate(-50%, -100%) rotate(${dir * 360}deg)`, offset: 0.22 },
      ];
      for (const [o, s] of [[0.45, 1.1], [0.55, 1], [0.7, 1.16], [0.78, 1], [0.88, 1.24], [0.94, 1.02]]) {
        swell.push({ left: x(57), top: '92%', transform: `translate(-50%, -100%) rotate(${dir * 360}deg) scale(${s})`, offset: o });
      }
      swell.push({ left: x(57), top: '92%', transform: `translate(-50%, -100%) rotate(${dir * 360}deg) scale(1.34)`, filter: 'brightness(2)' });
      setTimeout(() => anim(b, swell, { duration: FUSE, easing: 'ease-in-out', fill: 'forwards' }), FLIGHT);
      setTimeout(() => el.remove(), FLIGHT + FUSE + 10);
    });
  }

  function blown(o, dir, approach, boom) {
    const pc = o.el.firstElementChild, T = boom + 130, k = (ms) => ms / T;
    const off = `translateX(${dir * SIDE}%)`;
    o.el.style.zIndex = 6;
    pc.style.transformOrigin = '50% 60%';
    anim(pc, [
      { transform: 'none', filter: 'brightness(1)', opacity: 1 },
      { transform: off, filter: 'brightness(1)', opacity: 1, offset: k(approach) },
      { transform: `${off} rotate(${-dir * 6}deg)`, filter: 'brightness(1)', opacity: 1, offset: k(approach + TOSS + FLIGHT) },
      { transform: `${off} rotate(${-dir * 4}deg) scale(1.04)`, filter: 'brightness(1.2)', opacity: 1, offset: k(boom - 20) },
      { transform: `${off} scale(1.3)`, filter: 'brightness(3) saturate(0)', opacity: 1, offset: k(boom + 40) },
      { transform: `${off} scale(.3)`, filter: 'brightness(3) saturate(0)', opacity: 0 },
    ], { duration: T, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
  }

  function explode(sq, dir, boom, attacker, heat = 0) {
    later(boom, () => {
      const s = squarePx();
      // the whole board takes the hit
      const j = s * 0.07 * (1 + heat * 0.3);          // every level past 4 shakes harder
      if (heat) requestAnimationFrame(() => chaos(sq, heat));
      anim(wrap, [
        { transform: 'none' }, { transform: `translate(${-j}px, ${j * 0.6}px)` }, { transform: `translate(${j * 0.8}px, ${-j * 0.5}px)` },
        { transform: `translate(${-j * 0.5}px, ${-j * 0.3}px)` }, { transform: `translate(${j * 0.3}px, ${j * 0.2}px)` }, { transform: 'none' },
      ], { duration: 380, easing: 'ease-out' });
      // a big ink splat stays on the board, then sinks away like the blue one
      const pool = cellFx('pool big', sq, true);
      pool.innerHTML = splat('pink', 12, 0.55, squarePx() * 3);
      ooze(pool.firstChild, 2100, 0.5);
      setTimeout(() => pool.remove(), 2140);
      // the blast: a cut-out star in three layers, a ring, shards flying far
      const el = cellFx('burst', sq);
      el.innerHTML = `<svg class="blast" viewBox="-100 -100 200 200" overflow="visible">
        <path d="${blobPath(0, 0, 52, 16, 0.1, 0.6)}" fill="#ff2e9a" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
        <path d="${blobPath(0, 0, 36, 12, 0.12, 0.5)}" fill="#ff8ccb"/>
        <path d="${blobPath(0, 0, 20, 9, 0.15, 0.4)}" fill="#fff"/></svg><u></u>`;
      anim(el.querySelector('.blast'), [
        { transform: 'translate(-50%, -50%) scale(.15) rotate(0deg)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(1.15) rotate(12deg)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -50%) scale(1) rotate(16deg)', opacity: 1, offset: 0.5 },
        { transform: 'translate(-50%, -50%) scale(.6) rotate(24deg)', opacity: 0 },
      ], { duration: 460, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' });
      anim(el.querySelector('u'), [
        { transform: 'translate(-50%, -50%) scale(.3)', opacity: 1, borderWidth: s * 0.16 + 'px' },
        { transform: 'translate(-50%, -50%) scale(3.2)', opacity: 0, borderWidth: s * 0.015 + 'px' },
      ], { duration: 640, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' });
      const colors = ['#ff2e9a', '#ff2e9a', '#ff8ccb', '#ffffff'];
      for (let n = 0; n < 24; n++) {
        const d = document.createElement('i'), ang = (n / 24) * Math.PI * 2 + rnd(-0.2, 0.2), r = s * rnd(0.9, 2.5);
        const w = s * rnd(0.07, 0.14);
        d.style.width = w + 'px';
        d.style.height = (n % 3 ? w : w * 2.2) + 'px';
        d.style.background = colors[n % 4];
        el.appendChild(d);
        const rot = (ang * 180) / Math.PI + 90;
        anim(d, [
          { transform: `translate(-50%, -50%) rotate(${rot}deg) scale(1)`, opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(ang) * r * 0.8}px), calc(-50% + ${Math.sin(ang) * r * 0.8}px)) rotate(${rot + rnd(-90, 90)}deg) scale(.8)`, opacity: 1, offset: 0.6 },
          { transform: `translate(calc(-50% + ${Math.cos(ang) * r}px), calc(-50% + ${Math.sin(ang) * r}px)) rotate(${rot + rnd(-160, 160)}deg) scale(.3)`, opacity: 0 },
        ], { duration: rnd(560, 820), easing: 'cubic-bezier(.1,.75,.3,1)', fill: 'forwards' });
      }
      setTimeout(() => el.remove(), 900);
      // every piece around it is knocked away from the blast, splattered, and settles back
      const [bc, br] = cellPos(sq);
      for (const [psq, o] of els) {
        const [c, r] = cellPos(psq);
        const vx = c - bc, vy = r - br;
        const ring = Math.max(Math.abs(vx), Math.abs(vy)), far = heat >= 4 ? 2 : 1;
        if (ring > far) continue;
        const kk = ring > 1 ? 0.55 : 1;                 // the outer ring gets a softer knock
        const isAtt = o === attacker;
        const ux = isAtt ? -dir : vx / (Math.hypot(vx, vy) || 1), uy = isAtt ? 0 : vy / (Math.hypot(vx, vy) || 1);
        if (!isAtt) {
          const pc = o.el.firstElementChild, tilt = (ux || rnd(-1, 1)) * rnd(8, 13);
          anim(pc, [
            { transform: 'none', filter: FLAT },
            { transform: `translate(${f1(ux * 15 * kk)}%, ${f1(uy * 15 * kk - 6)}%) rotate(${f1(tilt * kk)}deg)`, filter: LIFT, offset: 0.16, easing: 'cubic-bezier(.3,1.4,.5,1)' },
            { transform: `translate(${f1(ux * 3)}%, ${f1(uy * 3)}%) rotate(${f1(-tilt * 0.3)}deg)`, filter: TOUCH, offset: 0.55 },
            { transform: 'none', filter: FLAT },
          ], { duration: 680, delay: 20, easing: 'ease-out' });
        }
        if (ring <= 1 || Math.random() < 0.5) stain(o, -ux, -uy);
      }
    });
  }

  // pink ink lands on the side of the piece that faced the blast; it fades a while later
  function stain(o, fx, fy) {
    const st = document.createElement('div');
    st.className = 'stain';
    st.style.webkitMaskImage = st.style.maskImage = `url(pieces/${o.p}.svg)`;
    st.innerHTML = splat('pink', 3, 0.4, squarePx() * 0.62);
    const svg = st.firstChild;
    svg.style.left = 50 + fx * 30 + rnd(-8, 8) + '%';
    svg.style.top = 55 + fy * 25 + rnd(-8, 8) + '%';
    o.el.appendChild(st);
    anim(svg, [
      { transform: 'translate(-50%, -50%) scale(.2)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1.05)', opacity: 1, offset: 0.06, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.1 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
    ], { duration: 2200, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => st.remove(), 2240);
  }

  /* ---------- banners: roll in from the left over two rows, roll out right ---------- */
  // banners are milestones, not every capture: 3 opens every combo with "Combo", then 5, 7, 10 (CERTIFIED MENACE),
  // and every third capture beyond. Words come from a shuffled bag, so none repeats until the bag is empty.
  const bannerAt = (l) => l === 3 || l === 5 || l === 7 || l === 10 || (l > 10 && (l - 10) % 3 === 0);
  const POOLS = [
    [4, ['Critical', 'Sheesh', 'Eradicated', 'Blowout', 'Savage']],
    [5, ['Holy sh*t', 'Are you crazy?']],
  ];
  const bags = {};
  function draw(key, words) {
    let b = bags[key];
    if (!b || b.words.join() !== words.join()) b = bags[key] = { words, left: [], last: '' };
    if (!b.left.length) {
      b.left = words.slice();
      for (let i = b.left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b.left[i], b.left[j]] = [b.left[j], b.left[i]]; }
      if (b.left.length > 1 && b.left[b.left.length - 1] === b.last) b.left.unshift(b.left.pop());
    }
    return (b.last = b.left.pop());
  }
  // "Avenged" is earned: it only shows when you take the very piece that just struck you
  const critWord = (level, revenge) => (level === 3 ? 'Combo' : level === 10 ? 'CERTIFIED MENACE' : revenge ? 'Avenged'
    : draw('crit', POOLS.filter(([l]) => level >= l).flatMap(([, w]) => w)));

  const lane = document.createElement('div');
  lane.className = 'lane';
  lane.setAttribute('aria-hidden', 'true');
  wrap.appendChild(lane);
  function roll(word, cls, top, count) {
    const s = squarePx(), W = s * V.width;
    lane.style.top = (top / V.height) * 100 + '%';
    lane.style.height = (2 / V.height) * 100 + '%';
    const band = document.createElement('div');
    band.className = 'roll ' + cls;
    const tag = count ? `<em>×${count}</em>` : "", chars = word.length + (count ? 2 + String(count).length * 0.6 : 0);
    band.style.fontSize = Math.min(s * 0.98, (W * 0.86) / (chars * 0.6)) + "px";
    band.innerHTML = '<span>' + [...word].map((ch) => (ch === ' ' ? ' '
      : `<i style="transform: translateY(${f1(rnd(-7, 7))}%) rotate(${f1(rnd(-7, 7))}deg) scale(${rnd(0.92, 1.1).toFixed(2)})">${ch}</i>`)).join('') + tag + '</span>';
    lane.innerHTML = '';
    lane.appendChild(band);
    const D = 1240 + word.length * 22, k = (ms) => ms / D;
    anim(band, [
      { transform: 'translateX(-112%) skewX(-14deg)' },
      { transform: 'translateX(2%) skewX(-6deg)', offset: k(230), easing: 'cubic-bezier(.3,1.4,.5,1)' },
      { transform: 'translateX(0) skewX(-8deg)', offset: k(320) },
      { transform: 'translateX(1.5%) skewX(-8deg)', offset: k(D - 260), easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: 'translateX(112%) skewX(-14deg)' },
    ], { duration: D, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => band.remove(), D + 20);
  }
  function rollBanner(sq, level, at, revenge, side) {
    later(at, () => {
      const [, r] = cellPos(sq);
      roll(critWord(level, revenge), 'lv' + Math.min(level, 4), r >= V.height / 2 ? 1 : V.height - 3, level);
      if (side) later(230, () => answerBanner(side));   // struck low → rows 2–3, high → rows 6–7
    });
  }

  /* ---------- take back: everything on screen rewinds into the board, then a word for the cheater ---------- */
  const TB_WORDS = ['Sneaky', 'Cheater!', 'How’d you do that?'];
  const TB_LAST = ['Third time’s a charm', 'All out'];
  const TB_DOWN = ['At least you’re not giving up', 'You’ve got this', 'I believe in you'];
  const REW = 280;
  function rewind() {
    critEpoch++;                                      // nothing new is born; numbers stop where they are
    busyUntil = 0;
    comboHold = false;
    inFlight = 0;
    scoreShown = null;
    const nodes = [...fx.children, ...lane.children, ...layerEl.querySelectorAll('.cfx, .piece.dead, .stain')];
    for (const n of nodes) {
      for (const a of n.getAnimations ? n.getAnimations({ subtree: true }) : []) {
        if (a.animationName) continue;
        a.playbackRate = -3;
        if (a.playState === 'finished') a.play();
      }
      anim(n, [{ opacity: 1, filter: 'saturate(1)' }, { opacity: 0, filter: 'saturate(.2)' }], { duration: REW, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => n.remove(), REW + 20);
    }
    anim(wrap, [{ filter: 'saturate(1)' }, { filter: 'saturate(.55) brightness(1.04)', offset: 0.4 }, { filter: 'saturate(1)' }], { duration: REW + 120, easing: 'ease-out' });
  }
  function takebackBanner() {
    later(REW, () => {
      const word = G.takebacks > 0 ? draw('tb', TB_WORDS)
        : material(G.state.board) < 0 ? draw('down', TB_DOWN) : draw('last', TB_LAST);
      say(word);
    });
  }

  /* take-back words come from the opponent's king: a comic bubble, the king bobs while it talks */
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.setAttribute('aria-live', 'polite');
  wrap.appendChild(bubble);
  function say(word) {
    const state = shown().state, foe = G.player === 'w' ? 'b' : 'w';
    const ksq = Core.royals(V, state, foe)[0];
    const king = ksq === undefined ? null : els.get(ksq);
    const [c, r] = ksq === undefined ? [V.width / 2, 0] : cellPos(ksq);
    const s = squarePx(), below = r <= 1;
    bubble.className = 'bubble ' + (below ? 'below' : 'above');
    bubble.style.fontSize = s * 0.3 + 'px';
    bubble.innerHTML = `<span>${word}</span><i></i>`;
    bubble.style.left = '0px';
    const bw = bubble.offsetWidth, W = s * V.width, cx = (c + 0.5) * s;
    const x = Math.max(4, Math.min(W - bw - 4, cx - bw / 2));
    bubble.style.left = x + 'px';
    bubble.style.top = (below ? (r + 1) * s - s * 0.08 : r * s + s * 0.08) + 'px';
    bubble.style.setProperty('--tail', cx - x + 'px');
    const D = 1700 + word.length * 25, k = (ms) => ms / D, o = `${cx - x}px ${below ? '0' : '100%'}`;
    bubble.style.transformOrigin = o;
    const y = below ? '0' : '-100%';
    anim(bubble, [
      { transform: `translateY(${y}) scale(0) rotate(-8deg)`, opacity: 1 },
      { transform: `translateY(${y}) scale(1.08) rotate(2deg)`, opacity: 1, offset: k(180), easing: 'cubic-bezier(.3,1.5,.5,1)' },
      { transform: `translateY(${y}) scale(1) rotate(0deg)`, opacity: 1, offset: k(280) },
      { transform: `translateY(${y}) scale(1) rotate(0deg)`, opacity: 1, offset: k(D - 200), easing: 'ease-in' },
      { transform: `translateY(${y}) scale(.2) rotate(6deg)`, opacity: 0 },
    ], { duration: D, easing: 'linear', fill: 'forwards' });
    if (king) anim(king.el.firstElementChild, [
      { transform: 'none' }, { transform: 'translateY(-6%) rotate(-5deg)', offset: 0.25 }, { transform: 'none', offset: 0.5 },
      { transform: 'translateY(-4%) rotate(4deg)', offset: 0.75 }, { transform: 'none' },
    ], { duration: 520, easing: 'ease-in-out' });
  }

  /* ---------- levels 5–9: stacking chaos on top of the bomb ----------
     5 the number burns · 6 + comic freeze-frame (no flashing) · 7 + ink rains over the board
     8 + the blast reaches two squares out and the victim is buried · 9 + the page shakes, colours drift apart.
     Every level keeps everything below it and shakes the board a little harder. */
  /* level 6+ freeze-frame, no flashing: time stops, the camera punches in, a rough ink frame
     slams around the board with speed lines aimed at the hit, then everything lets go. */
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.setAttribute('aria-hidden', 'true');
  wrap.appendChild(panel);
  function freezeFrame(sq, ms) {
    const [c, r] = cellPos(sq), W = V.width * 100, H = V.height * 100;
    const cx = (c + 0.5) * 100, cy = (r + 0.5) * 100;
    // a torn frame: an outer rough edge, the board-shaped hole cut out of it
    let edge = '';
    const side = (x0, y0, x1, y1, n, out) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n, j = (i % 2 ? 1 : 0.35) * rnd(10, 22);
        edge += ` L${f1(x0 + (x1 - x0) * t + out[0] * j)} ${f1(y0 + (y1 - y0) * t + out[1] * j)}`;
      }
    };
    side(-40, -40, W + 40, -40, 14, [0, 1]); side(W + 40, -40, W + 40, H + 40, 14, [-1, 0]);
    side(W + 40, H + 40, -40, H + 40, 14, [0, -1]); side(-40, H + 40, -40, -40, 14, [1, 0]);
    const frame = `M${edge.slice(2)} Z M14 14 L14 ${H - 14} L${W - 14} ${H - 14} L${W - 14} 14 Z`;
    // speed lines from the frame towards the hit
    let lines = '';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rnd(-0.08, 0.08), far = 900, near = rnd(150, 260), w = rnd(3, 8);
      const px = Math.cos(a), py = Math.sin(a), nx = -py * w, ny = px * w;
      const x0 = cx + px * far, y0 = cy + py * far, x1 = cx + px * near, y1 = cy + py * near;
      lines += `M${f1(x0 + nx)} ${f1(y0 + ny)} L${f1(x1)} ${f1(y1)} L${f1(x0 - nx)} ${f1(y0 - ny)} Z`;
    }
    panel.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" overflow="visible">
      <path class="speed" d="${lines}"/><path class="frame" d="${frame}" fill-rule="evenodd"/>
      <path class="frame-hi" d="M14 14 L14 ${H - 14} L${W - 14} ${H - 14} L${W - 14} 14 Z"/></svg>`;
    const sv = panel.firstChild;
    anim(sv.querySelector('.frame'), [
      { transform: 'scale(1.18)', opacity: 1 },
      { transform: 'scale(1)', opacity: 1, offset: 0.12, easing: 'cubic-bezier(.3,1.5,.5,1)' },
      { transform: 'scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'scale(1.12)', opacity: 0 },
    ], { duration: ms + 260, easing: 'ease-out', fill: 'forwards' });
    anim(sv.querySelector('.frame-hi'), [{ opacity: 1 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], { duration: ms + 260, fill: 'forwards' });
    anim(sv.querySelector('.speed'), [
      { opacity: 0, transform: 'scale(1.1)' },
      { opacity: 0.9, transform: 'scale(1)', offset: 0.15 },
      { opacity: 0.9, transform: 'scale(.98)', offset: 0.7 },
      { opacity: 0, transform: 'scale(.94)' },
    ], { duration: ms + 260, easing: 'ease-out', fill: 'forwards' });
    sv.querySelectorAll('path').forEach((p) => { p.style.transformOrigin = `${(cx / W) * 100}% ${(cy / H) * 100}%`; p.style.transformBox = 'view-box'; });
    // the camera punches in on the hit, holds, and lets go
    wrap.style.transformOrigin = `${((c + 0.5) / V.width) * 100}% ${((r + 0.5) / V.height) * 100}%`;
    const z = anim(wrap, [
      { transform: 'scale(1)' },
      { transform: 'scale(1.045)', offset: 0.1, easing: 'cubic-bezier(.3,1.4,.5,1)' },
      { transform: 'scale(1.04)', offset: 0.78, easing: 'cubic-bezier(.5,0,.3,1)' },
      { transform: 'scale(1)' },
    ], { duration: ms + 260, composite: 'add' });
    if (z) z.onfinish = () => { wrap.style.transformOrigin = ''; };
    hitStop(ms, [z].concat(sv.getAnimations ? sv.getAnimations({ subtree: true }) : []));
  }
  function hitStop(ms, keep = []) {
    const all = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running' && !keep.includes(a)) : [];
    all.forEach((a) => a.pause());
    setTimeout(() => all.forEach((a) => { if (a.playState === 'paused') a.play(); }), ms);
  }
  const RAIN = ['blue', 'gold', 'pink'];
  function chaos(sq, heat) {
    if (heat >= 2) {
      freezeFrame(sq, 300);
    }
    if (heat >= 3) {
      for (let n = 0; n < 10; n++) {
        const at = 130 + n * 45;
        const target = Math.floor(Math.random() * V.size);
        setTimeout(() => {
          const el = cellFx('pool rain', target, true);
          el.innerHTML = splat(RAIN[n % 3], 4, 0.3, squarePx());
          el.firstChild.style.transform = `rotate(${Math.round(rnd(0, 360))}deg)`;
          ooze(el.firstChild, 1500, 0.45);
          setTimeout(() => el.remove(), 1540);
        }, at);
      }
    }
    if (heat >= 5) {
      const st = document.querySelector('.stage'), j = squarePx() * 0.12;
      anim(st, [
        { transform: 'none' }, { transform: `translate(${j}px, ${-j * 0.7}px) rotate(.6deg)` }, { transform: `translate(${-j}px, ${j * 0.5}px) rotate(-.6deg)` },
        { transform: `translate(${j * 0.6}px, ${j * 0.4}px)` }, { transform: `translate(${-j * 0.3}px, ${-j * 0.2}px)` }, { transform: 'none' },
      ], { duration: 520, easing: 'ease-out' });
      const p = squarePx() * 0.06;
      anim(wrap, [
        { filter: `drop-shadow(${-p}px 0 0 rgba(255,46,154,.75)) drop-shadow(${p}px 0 0 rgba(0,163,255,.75))` },
        { filter: `drop-shadow(${p}px 0 0 rgba(255,46,154,.6)) drop-shadow(${-p}px 0 0 rgba(0,163,255,.6))`, offset: 0.4 },
        { filter: 'drop-shadow(0 0 0 rgba(255,46,154,0)) drop-shadow(0 0 0 rgba(0,163,255,0))' },
      ], { duration: 560, easing: 'ease-out' });
    }
  }

  /* ---------- level 8+: the victim is buried where it stood ----------
     A dirt hole pops open, the piece sinks in, the stone drops flat on top and the attacker hops onto it.
     The square becomes the gravestone, laid flat: its battle scar. */
  function buried(o, sq, dir, approach, boom, att) {
    const pc = o.el.firstElementChild, SINK = 360, T = boom + SINK + 40, k = (ms) => ms / T;
    const off = `translateX(${dir * SIDE}%)`;
    o.el.style.zIndex = 2;
    anim(pc, [
      { transform: 'none', clipPath: 'inset(-50% -50% 0 -50%)' },
      { transform: off, clipPath: 'inset(-50% -50% 0 -50%)', offset: k(approach) },
      { transform: `${off} rotate(${-dir * 6}deg)`, clipPath: 'inset(-50% -50% 0 -50%)', offset: k(boom) },
      { transform: 'translateY(0) scale(1.06, .94)', clipPath: 'inset(-50% -50% 13% -50%)', offset: k(boom + 60), easing: 'cubic-bezier(.5,0,.8,.5)' },
      { transform: 'translateY(80%)', clipPath: 'inset(-50% -50% 93% -50%)', offset: k(boom + SINK) },
      { transform: 'translateY(80%)', clipPath: 'inset(-50% -50% 100% -50%)' },
    ], { duration: T, easing: 'linear', fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
    later(boom, () => {
      const hole = cellFx('grave', sq, true);
      hole.innerHTML = `<svg viewBox="-100 -100 200 200" overflow="visible">
        <path d="${blobPath(0, 0, 44, 12, 0.12, 0.3)}" fill="#6b4a2f" stroke="${INK}" stroke-linejoin="round"/>
        <path d="${blobPath(0, 8, 32, 10, 0.1, 0.1)}" fill="#1f1611"/>
        <path d="${blobPath(-14, -16, 8, 6, 0.2, 0)}" fill="#8a6542"/></svg>`;
      const g = hole.firstChild;
      anim(g, [
        { transform: 'scale(.1, .05)' },
        { transform: 'scale(1.12, 1.06)', offset: 0.08, easing: 'cubic-bezier(.3,1.5,.5,1)' },
        { transform: 'scale(1)', offset: 0.14 },
        { transform: 'scale(1)', offset: 0.82 },
        { transform: 'scale(.7, .5)', opacity: 0 },
      ], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
      // dirt clods thrown up as it opens
      for (let n = 0; n < 9; n++) {
        const d = document.createElement('i'), a = -Math.PI / 2 + rnd(-1.3, 1.3), h = rnd(60, 130);
        d.className = 'clod';
        d.style.width = d.style.height = rnd(7, 13) + '%';
        hole.appendChild(d);
        anim(d, [
          { transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 },
          { transform: `translate(${f1(-50 + Math.cos(a) * h)}%, ${f1(-50 + Math.sin(a) * h)}%) rotate(${f1(rnd(-90, 90))}deg) scale(1)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
          { transform: `translate(${f1(-50 + Math.cos(a) * h * 1.5)}%, ${f1(-50 + 40)}%) rotate(${f1(rnd(-180, 180))}deg) scale(.8)`, opacity: 0 },
        ], { duration: rnd(480, 640), easing: 'ease-out', fill: 'forwards' });
      }
      setTimeout(() => hole.remove(), 2640);
    });
    // the gravestone drops flat onto the square (seen from above: big and high, then down), the attacker hops onto it
    later(boom + SINK - 40, () => {
      const el = cellFx('tombfall', sq);
      el.innerHTML = slabHtml(o.p);
      const st = el.firstChild, F = 230;
      anim(st, [
        { transform: 'scale(1.9) rotate(-16deg)', filter: 'drop-shadow(0 calc(var(--cut) * 5) 0 rgba(0,0,0,.14))', opacity: 0 },
        { transform: 'scale(1.6) rotate(-12deg)', filter: 'drop-shadow(0 calc(var(--cut) * 4) 0 rgba(0,0,0,.16))', opacity: 1, offset: 0.2, easing: 'cubic-bezier(.6,0,1,.6)' },
        { transform: 'scale(.96) rotate(1deg)', filter: 'drop-shadow(0 calc(var(--cut) * .4) 0 rgba(0,0,0,.28))', opacity: 1, offset: 0.86 },
        { transform: 'scale(1) rotate(0deg)', filter: 'drop-shadow(0 calc(var(--cut) * .4) 0 rgba(0,0,0,.28))', opacity: 1 },
      ], { duration: F, easing: 'linear', fill: 'forwards' });
      later(F, () => {
        revealTomb();
        el.remove();
        const s = squarePx();
        anim(wrap, [{ transform: 'none' }, { transform: `translateY(${f1(s * 0.06)}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out', composite: 'add' });
        // dust puffs out from under the edges
        const dust = cellFx('dust', sq);
        for (let n = 0; n < 10; n++) {
          const a = (n / 10) * Math.PI * 2 + rnd(-0.2, 0.2), p = document.createElement('i');
          p.style.width = p.style.height = rnd(10, 17) + '%';
          dust.appendChild(p);
          anim(p, [
            { transform: `translate(${f1(-50 + Math.cos(a) * 260)}%, ${f1(-50 + Math.sin(a) * 260)}%) scale(.5)`, opacity: 0.9 },
            { transform: `translate(${f1(-50 + Math.cos(a) * 420)}%, ${f1(-50 + Math.sin(a) * 420)}%) scale(1.15)`, opacity: 0 },
          ], { duration: rnd(380, 520), easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' });
        }
        setTimeout(() => dust.remove(), 560);
      });
    });
    // the attacker comes back from cover and stomps onto the stone
    later(boom + SINK + 260, () => {
      const pc = att && att.el.isConnected ? att.el.firstElementChild : null;
      if (!pc) return;
      pc.style.transformOrigin = '50% 87%';
      anim(pc, [
        { transform: 'none', filter: FLAT },
        { transform: 'translateY(-26%) scale(.96, 1.05)', filter: LIFT, offset: 0.4, easing: 'cubic-bezier(.6,0,1,.6)' },
        { transform: 'translateY(1%) scale(1.12, .88)', filter: FLAT, offset: 0.7 },
        { transform: 'translateY(-2%) scale(.98, 1.03)', filter: FLAT, offset: 0.85 },
        { transform: 'none', filter: FLAT },
      ], { duration: 380, easing: 'ease-out' });
    });
  }

  /* ---------- level 10: the bomb doesn't explode, it implodes ----------
     A black hole opens on the square, the board leans in, nearby pieces are dragged and stretched,
     the victim spirals in; then it collapses and everything goes off at once. */
  const PULL = 760;
  function swallowed(o, dir, approach, boom) {
    const pc = o.el.firstElementChild, T = boom + PULL, k = (ms) => ms / T;
    const off = `translateX(${dir * SIDE}%)`;
    o.el.style.zIndex = 8;
    pc.style.transformOrigin = '50% 55%';
    anim(pc, [
      { transform: 'none', opacity: 1, filter: 'brightness(1)' },
      { transform: off, opacity: 1, filter: 'brightness(1)', offset: k(approach) },
      { transform: off, opacity: 1, filter: 'brightness(1)', offset: k(boom) },
      { transform: 'translateY(-4%) rotate(140deg) scale(.86, 1.12)', opacity: 1, filter: 'brightness(.8)', offset: k(boom + PULL * 0.45), easing: 'ease-in' },
      { transform: 'rotate(620deg) scale(0)', opacity: 0, filter: 'brightness(.2)' },
    ], { duration: T, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
  }

  function blackHole(sq, dir, boom, attacker) {
    later(boom, () => {
      const el = cellFx('hole', sq);
      el.innerHTML = `<div class="dim"></div><svg class="core" viewBox="-100 -100 200 200" overflow="visible">
        <g class="spin"><path d="${blobPath(0, 0, 70, 14, 0.12, 0.35)}" fill="#ff2e9a" stroke="${INK}"/>
        <path d="${blobPath(0, 0, 54, 12, 0.1, 0.3)}" fill="#ffd60a" stroke="${INK}"/></g>
        <g class="spin rev"><path d="${blobPath(0, 0, 42, 11, 0.08, 0.2)}" fill="#4fc6ff" stroke="${INK}"/></g>
        <circle r="33" fill="${INK}"/><circle r="33" fill="none" stroke="#fff" stroke-opacity=".35" stroke-dasharray="6 9"/></svg>`;
      const core = el.querySelector('.core'), dim = el.querySelector('.dim');
      anim(core, [
        { transform: 'translate(-50%, -50%) scale(0)' },
        { transform: 'translate(-50%, -50%) scale(1.1)', offset: 0.18, easing: 'cubic-bezier(.3,1.4,.5,1)' },
        { transform: 'translate(-50%, -50%) scale(.95)', offset: 0.3 },
        { transform: 'translate(-50%, -50%) scale(1.05)', offset: 0.82, easing: 'cubic-bezier(.7,0,1,.5)' },
        { transform: 'translate(-50%, -50%) scale(0)' },
      ], { duration: PULL, easing: 'linear', fill: 'forwards' });
      anim(dim, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: PULL, fill: 'forwards' });
      setTimeout(() => el.remove(), PULL + 20);
      // the board leans in towards the hole
      const [bc, br] = cellPos(sq);
      wrap.style.transformOrigin = `${((bc + 0.5) / V.width) * 100}% ${((br + 0.5) / V.height) * 100}%`;
      anim(wrap, [
        { transform: 'none' },
        { transform: `scale(.975) rotate(${dir * 0.8}deg)`, offset: 0.85, easing: 'ease-in' },
        { transform: 'none' },
      ], { duration: PULL, easing: 'ease-in-out' }).onfinish = () => { wrap.style.transformOrigin = ''; };
      // pieces close by are dragged towards it and stretched; the further, the less
      for (const [psq, o] of els) {
        if (o === attacker) continue;
        const [c, r] = cellPos(psq), vx = bc - c, vy = br - r, d = Math.hypot(vx, vy);
        if (!d || d > 3.2) continue;
        const pull = (1 / d) * 26, ang = (Math.atan2(vy, vx) * 180) / Math.PI;
        anim(o.el.firstElementChild, [
          { transform: 'none' },
          { transform: `translate(${f1((vx / d) * pull)}%, ${f1((vy / d) * pull)}%) rotate(${f1(ang * 0.08)}deg) scale(${f1(1 + 0.3 / d)}, ${f1(1 - 0.18 / d)})`, offset: 0.88, easing: 'ease-in' },
          { transform: 'none' },
        ], { duration: PULL + 120, easing: 'cubic-bezier(.5,0,.9,.6)' });
      }
      explode(sq, dir, PULL, attacker, 5);
    });
  }

  /* ---------- the board itself: hand-cut tiles, the same on every board ----------
     A fixed seed draws every tile: rough edges, slightly off-square, a few with their own material.
     Light tiles stand proud, dark tiles sit lower. Then the board's marks on the seams and corners:
     chipped corners, spray drips, tape. 100 units = one square. */
  function seeded(seed) {
    return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const tilesEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  tilesEl.setAttribute('class', 'tiles');
  tilesEl.setAttribute('aria-hidden', 'true');
  boardEl.prepend(tilesEl);
  const marks = document.createElement('div');
  marks.className = 'marks';
  marks.setAttribute('aria-hidden', 'true');
  boardEl.after(marks);
  (function drawBoard() {
    const R = seeded(1984), r = (a, b) => a + R() * (b - a), W = V.width * 100, H = V.height * 100;
    const n1 = (v) => Math.round(v * 10) / 10, pt = (p) => `${n1(p[0])} ${n1(p[1])}`;
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
    const len = (v) => Math.hypot(v[0], v[1]) || 1, unit = (v) => [v[0] / len(v), v[1] / len(v)];
    // a tapered stroke drawn as a filled shape: widest at w(t), always ending in a point (or opening into a seam)
    const taper = (pts, wmax, shape) => {
      const L = [], Rt = [];
      pts.forEach((p, i) => {
        const t = i / (pts.length - 1), d = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
        const w = (wmax * shape(t)) / 2, nrm = [-d[1], d[0]];
        L.push(add(p, nrm, w)); Rt.unshift(add(p, nrm, -w));
      });
      return 'M' + L.map(pt).join(' L') + ' L' + Rt.map(pt).join(' L') + 'Z';
    };
    // which tiles are special: a fixed mix scattered among plain ones
    const KINDS = ['raised', 'sunk', 'chipped', 'cracked', 'mottled', 'speck', 'worn', 'tilt', 'raised', 'chipped', 'cracked', 'sunk', 'speck', 'worn', 'tilt', 'mottled', 'chipped', 'raised', 'cracked', 'worn'];
    // spread evenly, not at random: every row gets 2 or 3 special tiles, each row starts at a different column
    // and spaces them out, so no file or rank clusters and none stays plain
    const kindOf = {}, spots = [];
    for (let y = 0; y < V.height; y++) {
      const n = y % 2 ? 2 : 3, step = n === 3 ? 3 : 4, base = (y * 3 + (y >> 2)) % V.width;
      for (let k = 0; k < n; k++) spots.push(y * V.width + ((base + k * step) % V.width));
    }
    KINDS.forEach((k, i) => { if (spots[i] !== undefined) (kindOf[spots[i]] = kindOf[spots[i]] || []).push(k); });
    kindOf[spots[10]].push("chipped");                                 // one cracked-and-chipped veteran
    let tiles = '', grain = '', clips = '';
    for (let y = 0; y < V.height; y++) for (let x = 0; x < V.width; x++) {
      const light = (x + y) % 2 === 0, ks = kindOf[y * V.width + x] || [], has = (k) => ks.includes(k);
      const ox = x * 100, oy = y * 100, g = r(1.4, 2.6);
      // each tile its own cut: four independent corners, own roundness, softly bulging edges
      const P = [[ox + g, oy + g], [ox + 100 - g, oy + g], [ox + 100 - g, oy + 100 - g], [ox + g, oy + 100 - g]].map((p) => [p[0] + r(-1.1, 1.1), p[1] + r(-1.1, 1.1)]);
      const rc = P.map(() => r(3, 8));
      const chip = has('chipped') ? Math.floor(R() * 4) : -1;
      if (chip >= 0) rc[chip] = r(13, 19);
      let d = '';
      for (let i = 0; i < 4; i++) {
        const A = P[i], B = P[(i + 1) % 4], C = P[(i + 2) % 4], j = (i + 1) % 4;
        const dir = unit(sub(B, A)), dir2 = unit(sub(C, B)), nrm = [dir[1], -dir[0]];
        const S = add(A, dir, rc[i]), E = add(B, dir, -rc[j]), M = add([(S[0] + E[0]) / 2, (S[1] + E[1]) / 2], nrm, r(-0.9, 1.3));
        const S2 = add(B, dir2, rc[j]);
        if (!i) d += 'M' + pt(S);
        d += ` Q${pt(M)} ${pt(E)}`;
        // a convex rounded corner, or a smooth bite out of it
        const ctl = j === chip ? add(B, unit(add(sub(A, B), sub(C, B))), rc[j] * 0.95) : B;
        d += ` Q${pt(ctl)} ${pt(S2)}`;
      }
      d += 'Z';
      const cx = ox + 50, cy = oy + 50, rot = has('tilt') ? r(-1.4, 1.4) : r(-0.25, 0.25);
      const lift = (light ? 3.4 : 2) + (has('raised') ? 2.4 : 0) - (has('sunk') ? 1.4 : 0);
      const tone = r(-0.03, 0.03) + (has('raised') ? 0.03 : 0) - (has('sunk') ? 0.035 : 0);
      let detail = '';
      // the lit top edge: a sliver with pointed ends
      const a = add(P[0], unit(sub(P[1], P[0])), rc[0] + 2), b = add(P[1], unit(sub(P[0], P[1])), rc[1] + 2);
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      detail += `<path class="lip ${light ? 'l' : 'd'}" d="M${pt(add(a, [0, 1.3]))} Q${pt(add(mid, [0, 0.2]))} ${pt(add(b, [0, 1.3]))} Q${pt(add(mid, [0, light ? 3 : 2.4]))} ${pt(add(a, [0, 1.3]))}Z"/>`;
      if (has('sunk')) detail += `<path class="inshade" d="M${pt(add(P[0], [rc[0], 0]))} Q${pt(add(mid, [0, -0.4]))} ${pt(add(P[1], [-rc[1], 0]))} Q${pt(add(mid, [0, 7]))} ${pt(add(P[0], [rc[0], 0]))}Z"/>`;
      if (has('cracked')) {
        const side = Math.floor(R() * 4), A = P[side], B = P[(side + 1) % 4], t0 = r(0.3, 0.7);
        let p = add([A[0] + (B[0] - A[0]) * t0, A[1] + (B[1] - A[1]) * t0], [cx - A[0], cy - A[1]], -0.02);
        const inward = unit(sub([cx, cy], p)), pts = [p];
        let ang = Math.atan2(inward[1], inward[0]);
        for (let k = 0; k < 4; k++) { ang += r(-0.55, 0.55); p = add(p, [Math.cos(ang), Math.sin(ang)], r(9, 15)); pts.push(p); }
        const shape = (t) => Math.pow(1 - t, 0.85);
        detail += `<path class="crack-hi" d="${taper(pts.map((q) => add(q, [0.7, 0.9])), 2.6, shape)}"/><path class="crack" d="${taper(pts, 2.6, shape)}"/>`;
        const bp = pts[2], ba = ang + (R() < 0.5 ? 1 : -1) * r(0.7, 1.1), bpts = [bp];
        for (let k = 0; k < 2; k++) bpts.push(add(bpts[bpts.length - 1], [Math.cos(ba + r(-0.3, 0.3)), Math.sin(ba + r(-0.3, 0.3))], r(6, 9)));
        detail += `<path class="crack" d="${taper(bpts, 1.5, (t) => Math.pow(1 - t, 0.9))}"/>`;
      }
      if (has('speck')) for (let k = 0; k < 11; k++) detail += `<circle class="speck${k % 3 ? '' : ' hi'}" cx="${n1(ox + r(12, 88))}" cy="${n1(oy + r(12, 88))}" r="${n1(r(0.6, 1.5))}"/>`;
      if (has('mottled')) for (let k = 0; k < 6; k++) {             // a stone-like mottle: soft patches, lighter and darker
        detail += `<path class="mottle ${k % 2 ? 'dk' : 'lt'}" d="${blobPathR(R, ox + r(14, 86), oy + r(14, 86), r(9, 17), 9, 0.22)}"/>`;
      }
      if (has('worn')) {
        const e = Math.floor(R() * 4), A = P[e], B = P[(e + 1) % 4], t0 = r(0.3, 0.7);
        const at = add([A[0] + (B[0] - A[0]) * t0, A[1] + (B[1] - A[1]) * t0], unit(sub([cx, cy], A)), 10);
        detail += `<path class="worn" d="${blobPathR(R, at[0], at[1], r(10, 16), 9, 0.2)}"/>`;
      }
      const tf = `rotate(${n1(rot)} ${cx} ${cy})`;
      const id = 'tc' + (y * V.width + x);
      clips += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;          // details stay inside their own tile, never over a seam
      tiles += `<g transform="${tf}"><path class="tshade" d="${d}" transform="translate(0 ${n1(lift)})"/>`
        + `<path class="${light ? 'tl' : 'td'}" d="${d}"/><path class="tone ${tone > 0 ? 'up' : 'down'}" d="${d}" style="opacity:${n1(Math.abs(tone) * 1000) / 1000}"/><g clip-path="url(#${id})">${detail}</g></g>`;
      grain += `<path d="${d}" transform="${tf}"/>`;
    }
    tilesEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    tilesEl.setAttribute('preserveAspectRatio', 'none');
    const noise = (id, f, k) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="7"/>`
      + `<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${k} -.2"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
    tilesEl.innerHTML = `<defs>${noise('grain', '.9', '.5')}${clips}</defs>`
      + `<g>${tiles}</g><g class="tgrain" filter="url(#grain)">${grain}</g>`;

    // the board's marks: a few, carefully made. Spray drips run down two seams; one tape patch.
    // Outline layer first, fill on top, so the edge only shows outside the shape.
    const drip = (x, y, col, hi, runs) => {
      let mist = '';
      for (let k = 0; k < 30; k++) {
        const a = R() * Math.PI * 2, dd = 6 + Math.pow(R(), 0.7) * 13;
        mist += `<circle cx="${n1(x + Math.cos(a) * dd)}" cy="${n1(y + Math.sin(a) * dd * 0.85)}" r="${n1(r(0.35, 1.1))}" opacity="${n1(r(0.3, 0.85))}"/>`;
      }
      let body = blobPathR(R, x, y, r(7, 9), 12, 0.16), shine = '';
      runs.forEach(([dx, w, l]) => {
        const rx = x + dx, wob = r(-1.2, 1.2), top = y + 2, bead = w * 0.68;
        body += ` M${n1(rx - w / 2)} ${n1(top)} C${n1(rx - w / 2 + wob)} ${n1(top + l * 0.4)} ${n1(rx - w / 2 - wob * 0.6)} ${n1(top + l * 0.7)} ${n1(rx - w / 2)} ${n1(top + l)}`
          + ` A${n1(bead)} ${n1(bead)} 0 1 0 ${n1(rx + w / 2)} ${n1(top + l)}`
          + ` C${n1(rx + w / 2 - wob * 0.6)} ${n1(top + l * 0.7)} ${n1(rx + w / 2 + wob)} ${n1(top + l * 0.4)} ${n1(rx + w / 2)} ${n1(top)}Z`;
        shine += `<path d="M${n1(rx - w * 0.18)} ${n1(top + 3)} Q${n1(rx - w * 0.3 + wob * 0.3)} ${n1(top + l * 0.5)} ${n1(rx - w * 0.16)} ${n1(top + l - 2)} Q${n1(rx - w * 0.05)} ${n1(top + l * 0.5)} ${n1(rx - w * 0.18)} ${n1(top + 3)}Z"/>`
          + `<ellipse cx="${n1(rx - bead * 0.3)}" cy="${n1(top + l + bead * 0.15)}" rx="${n1(bead * 0.3)}" ry="${n1(bead * 0.22)}"/>`;
      });
      return `<g class="drip" fill="${col}"><g>${mist}</g><path d="${body}" class="drip-edge"/><path d="${body}"/>`
        + `<path d="${blobPathR(R, x - 1.5, y - 1.5, 4.5, 8, 0.15)}" fill="${hi}"/><ellipse cx="${n1(x - 3.4)}" cy="${n1(y - 3.6)}" rx="2" ry="1.2" fill="#fff" opacity=".8"/>`
        + `<g fill="#fff" opacity=".45">${shine}</g></g>`;
    };
    marks.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      ${drip(500, 300, '#ff2e9a', '#ff8ccb', [[-3.5, 4.2, 44], [3, 3.4, 21]])}
      ${drip(100, 500, '#00a3ff', '#5fd3ff', [[1.5, 4.6, 33]])}
      <g class="tape" transform="translate(${W - 62} ${H - 309}) rotate(-5)">
        <path d="M0 0 L76 0 L79 3 L76 6 L79 9 L76 12 L79 15 L76 18 L0 18 L-3 15 L0 12 L-3 9 L0 6 L-3 3 Z"/>
      </g></svg>`;
  })();

  /* battle scars: every combo capture (level 2+) marks its square for the rest of the game, in its level's ink.
     Each scar is drawn from the move itself, so it always looks the same when you browse back to it.
     Variants: a splat, a spatter, a smear; placed anywhere on the tile, leaning to the edges, never too big.
     A buried piece (level 8+) turns the whole square into its gravestone, laid flat. */
  const scars = document.createElement('div');
  scars.className = 'scars';
  scars.setAttribute('aria-hidden', 'true');
  marks.after(scars);
  const SCAR_INK = { 2: 'blue', 3: 'gold', 4: 'pink' };
  let pendingTomb = -1;                   // the slab of a burial still in the air shows up when the stone lands
  const slabHtml = (p) => `<svg class="slab" viewBox="0 0 100 100" preserveAspectRatio="none">
    <rect x="7" y="7" width="86" height="86" rx="11" class="slab-edge"/>
    <rect x="7" y="7" width="86" height="86" rx="11" class="slab-face"/>
    <path class="slab-hi" d="M18 12 Q50 10.6 82 12 Q50 14.6 18 12Z"/>
    <text x="50" y="47" text-anchor="middle">RIP</text>
    <image href="pieces/${p}.svg" x="33" y="50" width="34" height="34"/></svg>`;
  function scarHtml(R, level, px) {
    const ink = SCAR_INK[Math.min(level, 4)], [base, top] = INKS[ink], v = R();
    if (v < 0.5) return splat(ink, 2 + Math.floor(R() * 3), 0.3, px, R);
    const u = 200 / px, line = Math.min(lineW, px * 0.035) * u;
    if (v < 0.78) {                                                     // spatter: a cluster of drops, the big ones outlined
      let s = '';
      for (let k = 0; k < 7; k++) {
        const a = R() * Math.PI * 2, d = Math.pow(R(), 0.8) * 62, rad = 7 + R() * 16 * (1 - d / 90);
        const edge = (rad * 2) / u >= 4 ? `stroke="${INK}" style="stroke-width:${f1(line * 0.8)};vector-effect:none"` : '';
        s += `<path d="${blobPath(Math.cos(a) * d, Math.sin(a) * d, rad, 7, 0.2, 0, R)}" fill="${base}" ${edge}/>`;
      }
      return `<svg class="splat" viewBox="-100 -100 200 200" overflow="visible">${s}</svg>`;
    }
    // smear: a dragged stroke, round at the start, thinning to a point
    const pts = [];
    let x = -60, y = (R() - 0.5) * 30;
    for (let k = 0; k < 6; k++) { pts.push([x, y]); x += 22; y += (R() - 0.5) * 18; }
    const L = [], Rt = [];
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1), w = 22 * Math.pow(1 - t, 0.7) + 1;
      L.push(`${f1(p[0])} ${f1(p[1] - w)}`); Rt.unshift(`${f1(p[0])} ${f1(p[1] + w)}`);
    });
    const d = `M${L[0]} L${L.slice(1).join(' L')} L${Rt.join(' L')} A22 23 0 0 1 ${L[0]}Z`;
    return `<svg class="splat" viewBox="-100 -100 200 200" overflow="visible">`
      + `<path d="${d}" fill="${base}" stroke="${INK}" stroke-linejoin="round" style="stroke-width:${f1(line)};vector-effect:none"/>`
      + `<path d="M-62 ${f1(pts[0][1] - 8)} Q-20 ${f1(pts[2][1] - 9)} 30 ${f1(pts[4][1] - 3)} Q-20 ${f1(pts[2][1] - 2)} -62 ${f1(pts[0][1] - 1)}Z" fill="${top}"/></svg>`;
  }
  function renderScars() {
    if (!G) return;
    const want = [];
    G.moves.slice(0, G.view).forEach((e, i) => { if (e.captured && e.level >= 2) want.push([i, e]); });
    const key = want.map(([i]) => i).join() + '|' + flipped;
    if (scars.dataset.key === key) return;
    const fresh = scars.dataset.key !== undefined;
    scars.dataset.key = key;
    const keep = new Map([...scars.children].map((n) => [n.dataset.k, n]));
    scars.innerHTML = '';
    for (const [i, e] of want) {
      const k = i + '|' + flipped, old = keep.get(k);
      if (old) { if (i !== pendingTomb) old.style.opacity = ""; scars.appendChild(old); continue; }
      const R = seeded(i * 977 + e.m.to * 31 + e.level), [c, r] = cellPos(e.m.to), s = squarePx();
      const tomb = e.level === 8;
      const el = document.createElement('div');
      el.dataset.k = k;
      el.dataset.i = i;
      el.className = 'scar' + (tomb ? ' tomb' : '');
      if (tomb) {
        el.style.left = (c / V.width) * 100 + '%';
        el.style.top = (r / V.height) * 100 + '%';
        el.style.width = 100 / V.width + '%';
        el.style.height = 100 / V.height + '%';
        el.innerHTML = slabHtml(e.m.captured);
        if (i === pendingTomb) el.style.opacity = 0;
      } else {
        // anywhere on the tile, pulled towards an edge; 0.2–0.34 of a square
        const size = 0.2 + R() * 0.14, edge = Math.floor(R() * 4), along = 0.15 + R() * 0.7, depth = 0.1 + Math.pow(R(), 1.6) * 0.32;
        const fx = edge === 0 ? along : edge === 1 ? 1 - depth : edge === 2 ? along : depth;
        const fy = edge === 0 ? depth : edge === 1 ? along : edge === 2 ? 1 - depth : along;
        el.style.left = ((c + fx) / V.width) * 100 + '%';
        el.style.top = ((r + fy) / V.height) * 100 + '%';
        el.style.width = (size / V.width) * 100 + '%';
        el.style.height = (size / V.height) * 100 + '%';
        el.style.transform = `translate(-50%, -50%) rotate(${Math.round(R() * 360)}deg)`;
        el.innerHTML = scarHtml(R, e.level, size * s);
        if (fresh && i === G.view - 1) anim(el, [{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 2400, easing: 'ease-in' });
      }
      scars.appendChild(el);
    }
  }
  function revealTomb() {
    const el = scars.querySelector(`.scar.tomb[data-i="${pendingTomb}"]`);
    pendingTomb = -1;
    if (el) el.style.opacity = '';
  }

  /* every pulse on the board shares one clock: dots grow exactly as capturable pieces dim */
  const PULSES = ['breathe', 'prey-w', 'prey-b'];
  function syncPulses() {
    if (!document.getAnimations) return;
    requestAnimationFrame(() => {
      for (const a of document.getAnimations()) if (PULSES.includes(a.animationName)) a.startTime = 0;
    });
  }

  /* ---------- pieces: diff the board, reuse elements so moves glide ---------- */
  function makeEl(p, sq) {
    const el = sized(document.createElement('div'));
    el.className = 'piece in';
    el.style.transition = 'none';
    el.innerHTML = boardPiece(p);
    place(el, sq);
    layerEl.appendChild(el);
    el.getBoundingClientRect();
    el.style.transition = '';
    setTimeout(() => el.classList.remove('in'), 260);
    return el;
  }

  let busyUntil = 0;                      // when the board is calm again
  function syncPieces(move, dragged) {
    const board = shown().state.board;
    const pool = new Map(els);
    els.clear();
    const appeared = [];
    for (let sq = 0; sq < V.size; sq++) {
      const p = board[sq];
      if (!p) continue;
      const o = pool.get(sq);
      if (o && o.p === p) { els.set(sq, o); pool.delete(sq); } else appeared.push(sq);
    }
    const dist = (a, b) => Math.abs(V.x(a) - V.x(b)) + Math.abs(V.y(a) - V.y(b));
    let mover = null;
    for (const sq of appeared) {
      const p = board[sq];
      let best = null, score = Infinity;
      for (const [s, o] of pool) {
        const promoted = move && move.promo && s === move.from && o.p[0] === p[0];
        if (o.p !== p && !promoted) continue;
        const sc = dist(s, sq) - (move && s === move.from ? 50 : 0);
        if (sc < score) { score = sc; best = s; }
      }
      if (best != null) {
        const o = pool.get(best);
        pool.delete(best);
        if (o.p !== p) { o.p = p; setTimeout(() => { o.el.innerHTML = boardPiece(p); }, MS * 0.6); }
        o.el.classList.add('moving');
        setTimeout(() => o.el.classList.remove('moving'), MS + 320);
        els.set(sq, o);
        if (move && sq === move.to) mover = o;
      } else {
        els.set(sq, { el: makeEl(p, sq), p });
      }
    }

    const capture = !!(move && move.captured);
    const capSq = capture ? (move.capSq != null ? move.capSq : move.to) : -1;
    // kick towards the nearer side of the board as seen on screen
    // the kick goes away from where the attacker came from; straight up/down falls back to the nearer edge
    const dc = capture ? cellPos(capSq)[0] - cellPos(move.from)[0] : 0;
    const dir = !capture ? 0 : dc !== 0 ? Math.sign(dc) : (cellPos(capSq)[0] < V.width / 2 ? -1 : 1);
    // the slide takes longer the further it goes; a drag only has its drop left
    const T = move ? (move.kind === 'shot' ? shotTime(move) : slideTime(move.from, move.to)) : MS;
    const approach = dragged ? DROP : T;
    if (mover) mover.el.style.transitionDuration = T + 'ms';
    const entry = capture ? G.moves[G.view - 1] : null;
    const level = !capture ? 0 : entry && entry.m === move ? entry.level || 1 : 1;
    // the sense of damage climbs with the combo: kick → slam → torch → bomb
    let hit = approach, bomb = null;
    const pc0 = mover && mover.el.firstElementChild;
    const hole = level === 10;                     // 10×: the bomb implodes into a black hole
    const skill = !!(move && move.kind === 'shot');   // an ability's own hit always wins over the combo effects
    if (mover && capture && !skill && level >= 4) { bomb = bomber(pc0, dir, approach, dragged); hit = bomb.boom + (hole ? PULL : 0); }
    else if (mover && capture && !skill && level === 3) hit = torch(pc0, dir, approach, dragged);
    else if (mover && capture && !skill && level === 2) hit = slam(pc0, approach, dragged);
    else if (mover && capture && !skill) hit = kick(pc0, dir, approach, dragged);
    else if (mover && dragged) setDown(mover.el.firstElementChild);
    else if (mover) glide(mover.el.firstElementChild, T);
    if (mover) setTimeout(() => { mover.el.style.transitionDuration = ''; }, T + 40);
    if (move && move.kind === 'castle') {
      const r = els.get(move.rookTo);
      if (r) { const rt = slideTime(move.rookFrom, move.rookTo); r.el.style.transitionDuration = rt + 'ms'; glide(r.el.firstElementChild, rt); setTimeout(() => { r.el.style.transitionDuration = ''; }, rt + 40); }
    }

    // pieces leaving the board: kicked off on a capture, a quick fade when browsing
    if (capture) {
      // the opponent waits until this has played out: the hit, the number landing in the counter, the banner
      const tail = (level >= 3 ? 1450 : 950) + (level >= 6 ? 300 : 0) + (level === 8 ? 300 : 0) + (level === 10 ? 700 : 0);
      busyUntil = Math.max(busyUntil, Date.now() + hit + tail);
      crit(move, capSq, level, hit, lastScore === null ? 0 : lastScore, material(shown().state.board));
      if (!skill && level === 2) splash(capSq, hit);
      if (!skill && level === 3) sprayFx(capSq, dir, approach);
      if (bomb) bombFx(capSq, dir, bomb);
      if (bomb && hole) blackHole(capSq, dir, bomb.boom, mover);
      else if (bomb) explode(capSq, dir, hit, mover, Math.min(level - 4, 5));
      holdTabs(hit, G.view > 1 ? G.moves[G.view - 2].combos : null);
      if (G.fresh && bannerAt(level)) rollBanner(capSq, level, hit, !!(entry && entry.revenge), entry ? entry.color : null);     // banners only when the move is made, not when browsing
    }
    for (const [sq, o] of pool) {
      o.el.classList.add('dead');
      o.el.classList.remove('prey', 'aim', 'sel');
      if (capture) {
        if (move.kind === 'shot') shotFly(o, move, hit);           // the arrow throws it backwards, off the screen
        else if (level === 2) stomped(o, hit);
        else if (level === 3) burn(o, dir, approach, hit);
        else if (level === 10 && bomb) swallowed(o, dir, approach, bomb.boom);
        else if (level === 8 && bomb) { pendingTomb = G.view - 1; buried(o, sq, dir, approach, bomb.boom, mover); }
        else if (level >= 4) blown(o, dir, approach, bomb ? bomb.boom : hit);
        else fly(o, sq, dir, approach, hit);
      } else {
        anim(o.el.firstElementChild, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.82)' }],
          { duration: 150, easing: 'ease-out', fill: 'forwards' });
        setTimeout(() => o.el.remove(), 180);
      }
    }
    for (const [sq, o] of els) if (!(drag && drag.el === o.el && drag.active)) place(o.el, sq);
  }

  /* ---------- bar: status, material score, takeback ---------- */
  const VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const moved = () => G.moves.some((m) => m.color === G.player);
  const material = (board) => board.reduce((d, p) => d + (p ? (p[0] === G.player ? 1 : -1) * (VALUE[p[1]] || 0) : 0), 0);
  let lastScore = null, lastShown = null;

  /* ---------- crit numbers ----------
     Born at the exact moment of contact, on the far side of the square (the way the attack was going),
     pop, then fly to the counter. The route re-reads the counter's position every frame, so the number
     always lands on it, wherever it sits. The counter keeps its old value until the number arrives. */
  const fx = $('fx');
  let inFlight = 0, scoreShown = null, critEpoch = 0;
  const CRIT_SIZE = [0, 0.34, 0.38, 0.46, 0.56];       // × square; level 4+ stays below piece size

  function crit(move, capSq, level, at, before, after) {
    const gain = move.captured[0] !== G.player;
    const value = VALUE[move.captured[1]] || 0;
    const lv = Math.min(Math.max(level, 1), 4);
    const [fc, fr] = cellPos(move.from), [tc, tr] = cellPos(capSq);
    const dx = Math.sign(tc - fc), dy = Math.sign(tr - fr);            // 8 directions; knights land diagonal
    inFlight++;
    if (inFlight === 1) scoreShown = before;
    const g = G, epoch = critEpoch;
    setTimeout(() => {
      if (G !== g || epoch !== critEpoch) return;   // game reset or taken back meanwhile
      const b = boardEl.getBoundingClientRect(), s = b.width / V.width;
      const [c, r] = cellPos(capSq);
      const x = b.left + (c + 0.5 + dx * 0.62) * s, y = b.top + (r + 0.5 + dy * 0.62) * s;
      const el = document.createElement('div');
      el.className = 'crit lv' + lv;
      el.style.fontSize = s * CRIT_SIZE[lv] + 'px';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.setProperty('--tilt', (dx ? dx * 12 : 0) + 'deg');
      el.innerHTML = `<span>${gain ? '+' : '−'}${value}</span>`;
      if (level >= 5) {                              // 5+: the number itself is on fire, all the way to the counter
        el.classList.add('hot');
        let h = '';
        for (let n = 0; n < 7; n++) {
          const a = Math.PI * (0.05 + 0.9 * (n / 6));                 // fanned along the bottom and up the sides
          h += `<b style="left:${f1(50 - Math.cos(a) * 58)}%;top:${f1(62 + Math.sin(a) * 22 - 20)}%;--h:${f1(rnd(0.85, 1.2))};animation-delay:-${rnd(0, 0.3).toFixed(2)}s"></b>`;
        }
        el.insertAdjacentHTML('afterbegin', h);
      }
      fx.appendChild(el);
      anim(el.firstChild, [
        { transform: 'scale(.3)', opacity: 0, filter: 'brightness(2.2)' },
        { transform: 'scale(1.32)', opacity: 1, filter: 'brightness(1.6)', offset: 0.45 },
        { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' },
      ], { duration: 240, easing: 'ease-out' });
      setTimeout(() => toCounter(el, x, y, after, gain), 400);
    }, at);
  }

  function toCounter(el, x0, y0, after, gain) {
    const D = 460, t0 = performance.now(), epoch = critEpoch;
    const step = (now) => {
      if (epoch !== critEpoch) return;              // taken back: it rewinds and fades where it is
      const t = Math.min(1, (now - t0) / D);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const r = $('score').getBoundingClientRect();
      const x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
      const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - Math.abs(x1 - x0) * 0.25 - 30;   // a gentle arc
      el.style.left = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * x1 + 'px';
      el.style.top = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * y1 + 'px';
      el.style.setProperty('--s', 1 - 0.45 * e);
      if (t < 1) requestAnimationFrame(step); else land(el, after, gain);
    };
    requestAnimationFrame(step);
  }

  function land(el, after, gain) {
    el.remove();
    inFlight = Math.max(0, inFlight - 1);
    scoreShown = inFlight ? after : null;
    lastShown = after;
    renderBar();
    const sc = $('score');
    sc.classList.remove('gain', 'loss', 'bump');
    void sc.offsetWidth;
    sc.classList.add(gain ? 'gain' : 'loss');
  }

  function clearCrits() {
    critEpoch++;
    busyUntil = 0;
    comboHold = false;
    fx.innerHTML = '';
    lane.innerHTML = '';
    if (bubble.getAnimations) bubble.getAnimations().forEach((a) => a.cancel());
    layerEl.querySelectorAll('.cfx, .stain').forEach((n) => n.remove());
    inFlight = 0;
    scoreShown = null;
  }

  /* ---------- combo counters: a tab that slides out from behind each side's corner sticker ----------
     out from ×2 · ticks up at the moment of each hit · dims while paused · shakes when one more strike breaks it
     · tears off and falls when it breaks. Its colour follows the level; from ×5 it burns. */
  let comboHold = false;                  // while a hit is still on its way, the tab shows what it showed before
  const tabOf = (side) => $(side === G.player ? 'tallyMe' : 'tallyFoe').querySelector('.tab');
  function renderTabs(kick) {
    if (!G) return;
    const cb = (comboHold !== false ? comboHold : G.view ? G.moves[G.view - 1].combos : null) || { w: 0, b: 0, hit: { w: 0, b: 0 } };
    const lastE = G.view ? G.moves[G.view - 1] : null;
    for (const side of ['w', 'b']) {
      const t = tabOf(side), n = cb[side], prev = +(t.dataset.n || 0), on = n >= 2;
      if (!on && prev >= 2 && cb.hit[side] >= 2 && kick) tearOff(t);
      t.dataset.n = n;
      t.classList.toggle('on', on);
      t.classList.remove('lv2', 'lv3', 'lv4');
      if (on) t.classList.add('lv' + Math.min(n, 4));
      t.classList.toggle('hot', n >= 5);
      t.classList.toggle('idle', on && !(lastE && lastE.captured && lastE.color === side));
      t.classList.toggle('warn', on && cb.hit[side] === 1);
      if (on) t.querySelector('b').textContent = n;
      if (kick && on && n !== prev) anim(t, [
        { transform: 'translateX(0) scale(1)' }, { transform: 'translateX(4%) scale(1.3) rotate(-6deg)', offset: 0.3 },
        { transform: 'translateX(0) scale(.95) rotate(2deg)', offset: 0.6 }, { transform: 'translateX(0) scale(1)' },
      ], { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)', composite: 'add' });
    }
  }
  function tearOff(t) {
    const c = t.cloneNode(true);
    c.classList.add('torn');
    c.style.left = t.offsetLeft + 'px';
    c.style.top = t.offsetTop + 'px';
    t.parentNode.appendChild(c);
    const a = anim(c, [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(6%, -18%) rotate(10deg)', opacity: 1, offset: 0.18, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: 'translate(30%, 260%) rotate(64deg)', opacity: 0 },
    ], { duration: 700, fill: 'forwards' });
    setTimeout(() => c.remove(), 720);
  }
  // the hit lands → the tab of the side that struck ticks up
  function holdTabs(hit, prevCombos) {
    comboHold = prevCombos;
    later(hit, () => { comboHold = false; renderTabs(true); });
  }
  // a milestone banner rolls by → the striking side's tab answers it
  function answerBanner(side) {
    const t = tabOf(side);
    anim(t, [
      { transform: 'scale(1)' }, { transform: 'scale(1.38) rotate(-8deg)', offset: 0.25 }, { transform: 'scale(1.1) rotate(-3deg)', offset: 0.55 },
      { transform: 'scale(1.25) rotate(-6deg)', offset: 0.75 }, { transform: 'scale(1)' },
    ], { duration: 760, easing: 'ease-out', composite: 'add' });
  }

  // the turn tag: slides out of the sticker of the side that's up ("Your move", "Check", "Thinking…")
  function setTurn(id, html) {
    const t = $(id), el = t.querySelector('.turn');
    if (el.dataset.html === html) return;
    el.dataset.html = html;
    if (html) el.innerHTML = html;
    if (html && !t.classList.contains('up')) t.dataset.intro = G.moves.length % 3;   // each new turn: the next of three entrances
    t.classList.toggle('up', !!html);
    t.classList.toggle('check', html === 'Check');
  }
  /* stickers and the pointer:
     · coming from the board (pointer over the board) they fade, so they never hide a square
     · pointing at the part that hangs off the board, they stay solid and explain themselves */
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let tipFor = null;
  function tipHtml(id) {
    const mine = id === 'tallyMe', side = mine ? G.player : G.player === 'w' ? 'b' : 'w';
    const cb = (G.view ? G.moves[G.view - 1].combos : null) || { w: 0, b: 0, hit: { w: 0, b: 0 } };
    const n = cb[side], strikes = cb.hit[side], name = side === 'w' ? 'White' : 'Black';
    const d = material(shown().state.board);
    let h = `<b>${mine ? 'You' : 'Opponent'} · ${name}</b>`;
    if (mine) h += `<span>Material <em>${d > 0 ? '+' + d : d < 0 ? '−' + -d : '0'}</em> ${d > 0 ? 'you’re ahead' : d < 0 ? 'you’re behind' : 'even'}</span>`;
    h += n >= 2
      ? `<span>Combo <em>×${n}</em> ${strikes === 1 ? 'one more enemy capture breaks it' : 'captures in a row'}</span>`
      : `<span>${mine ? 'Combo: capture to start one' : 'No combo yet'}</span>`;
    const turn = mine ? live() && !G.over && !G.thinking && moved() : live() && !G.over && G.thinking;
    if (turn) h += `<span class="t">${mine ? 'Your move' : 'Thinking…'}</span>`;
    if (ADV) h += graveTip(side);
    return h;
  }
  function dodgeStickers() {}
  addEventListener('pointermove', (e) => {
    if (!G) return;
    const br = boardEl.getBoundingClientRect();
    const onBoard = e.clientX >= br.left && e.clientX <= br.right && e.clientY >= br.top && e.clientY <= br.bottom;
    let show = null;
    for (const t of [$('tallyMe'), $('tallyFoe')]) {
      const r = t.getBoundingClientRect(), pad = r.height * 0.9;
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      const near = onBoard ? 1 - Math.min(1, Math.hypot(dx, dy) / pad) : 0;
      t.style.setProperty('--near', near.toFixed(2));
      t.classList.toggle('peek', inside && !onBoard);
      if (inside && !onBoard) show = t;
    }
    if (show) {
      if (tipFor !== show.id) { tip.innerHTML = tipHtml(show.id); tipFor = show.id; }
      // fit the card to the screen: prefer away from the board, flip if there is no room, never past an edge
      const r = show.getBoundingClientRect(), mine = show.id === "tallyMe", m = 10, edge = 8;
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let below = mine;
      if (below && r.bottom + m + th > innerHeight - edge) below = false;
      if (!below && r.top - m - th < edge) below = true;
      const cx = Math.max(edge + tw / 2, Math.min(innerWidth - edge - tw / 2, r.left + r.width / 2));
      tip.style.left = cx + "px";
      tip.style.top = (below ? r.bottom + m : r.top - m) + "px";
      tip.className = "tip " + (below ? "below" : "above");
    } else if (!tip.hidden) { tip.hidden = true; tipFor = null; }
  }, { passive: true });
  document.addEventListener('pointerleave', () => {
    [$('tallyMe'), $('tallyFoe')].forEach((t) => { t.style.setProperty('--near', 0); t.classList.remove('peek'); });
    tip.hidden = true; tipFor = null;
  });

  function renderBar() {
    const btn = $('actionBtn');
    let status = '';
    if (!live()) status = `Move ${G.view} of ${G.moves.length}`;
    else if (G.over) status = G.over.reason === 'resignation' ? 'Resigned' : G.over.result === '1/2-1/2' ? 'Draw' : 'Checkmate';
    else if (!G.thinking) status = pick ? (pick.kind === 'shoot' ? 'Pick a target' : pick.kind === 'card' ? 'Pick a piece' : 'Tap the ring to switch') : checked(G.state, G.adv) && G.state.turn === G.player ? 'Check' : moved() ? 'Your move' : '';
    btn.textContent = G.over ? 'New game' : moved() ? 'Resign' : G.player === 'w' ? 'Play as black' : 'Play as white';
    btn.disabled = !G.over && G.thinking && moved();
    $('status').textContent = live() && !G.over ? '' : status;          // the bar only speaks when browsing or when it's over
    // during play the turn sits on the sticker of the side that's up
    const myTurn = live() && !G.over && !G.thinking && moved(), theirTurn = live() && !G.over && !!G.thinking;
    setTurn('tallyMe', myTurn ? status : '');
    setTurn('tallyFoe', theirTurn ? 'Thinking<u></u><u></u><u></u>' : '');
    for (const [id, side] of [['tallyMe', G.player], ['tallyFoe', G.player === 'w' ? 'b' : 'w']]) {
      const w = $(id).querySelector('.who');
      if (w.dataset.p !== side) { w.dataset.p = side; w.innerHTML = pieceImg(side + 'K'); }
    }
    $('thinking').classList.toggle('on', !!G.thinking && live());

    // material: your pieces minus theirs (standard values); while a crit number is flying, the old value stays
    const d = material(shown().state.board);
    const v = scoreShown != null ? scoreShown : d;
    const sc = $('score');
    $('tallyMe').classList.toggle('noscore', !G.moves.slice(0, G.view).some((m) => m.captured));
    sc.textContent = v > 0 ? '+' + v : v < 0 ? '−' + -v : '0';
    if (lastShown !== null && v !== lastShown && !$('tallyMe').classList.contains('noscore') && !inFlight) { sc.classList.remove('bump', 'gain', 'loss'); void sc.offsetWidth; sc.classList.add('bump'); }
    lastShown = v;
    lastScore = d;
    renderTabs(false);

    const ub = $('undoBtn');
    ub.disabled = !canTakeback();
    ub.title = G.takebacks ? `Take back your last move · ${G.takebacks} left` : 'No takebacks left';
    ub.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('used', i >= G.takebacks));
  }

  /* ---------- move list + browsing ---------- */
  function renderMoves() {
    const ol = $('moves');
    let h = '';
    const n = G.moves.length, cur = G.view - 1;
    const off = n && G.moves[0].color === 'b' ? 1 : 0; // black opened: leave white's first slot empty
    for (let row = 0; row * 2 - off < n; row++) {
      let cells = '';
      for (let j = 0; j < 2; j++) {
        const k = row * 2 + j - off;
        const m = G.moves[k];
        cells += m ? `<span class="m${k === cur ? ' cur' : ''}${k === n - 1 && G.fresh ? ' in' : ''}" data-i="${k}">${m.san}</span>` : '<span></span>';
      }
      h += `<li><span>${row + 1}.</span>${cells}</li>`;
    }
    if (G.over) h += `<li class="end">${G.over.result.replace('1/2-1/2', '½–½')}</li>`;
    ol.innerHTML = h;
    const c = ol.querySelector('.cur');
    if (live() || !c) ol.scrollTop = ol.scrollHeight;
    else c.scrollIntoView({ block: 'nearest' });
    G.fresh = false;

    const at = G.view;
    document.querySelectorAll('.nav button').forEach((b) => {
      const k = b.dataset.nav;
      b.disabled = (k === 'first' || k === 'prev') ? at === 0 : at === n;
    });
  }

  function goTo(v) {
    v = Math.max(0, Math.min(G.moves.length, v));
    if (v === G.view) return;
    const step = v === G.view + 1 ? G.moves[v - 1].m : null; // one step forward replays the move
    G.view = v;
    selected = -1;
    aimSq = -1;
    render(step, false);
  }

  const render = (move, dragged) => { syncPieces(move, dragged); renderSquares(); renderScars(); renderBar(); renderMoves(); renderBanner(); if (ADV) renderHand(); };

  /* ---------- end of game: a comic panel slams onto the board while the pieces act it out ----------
     win: ink confetti, your pieces hop in a wave, their king tips over, a crown stamps onto yours
     loss / resign: the board drains, your king cracks and falls, their king has a word for you */
  const endFx = document.createElement('div');
  endFx.className = 'endfx';
  endFx.setAttribute('aria-hidden', 'true');
  wrap.appendChild(endFx);
  const endAnims = [];
  const TAUNT = { mate: ['Too easy', 'GG, buddy', 'Checkmate, darling', 'Was that your plan?'], resign: ['Leaving already?', 'I’ll take that', 'Smart choice'] };
  const CROWN = `<svg class="crown" viewBox="0 0 60 40" overflow="visible">
    <path d="M5 36 L3 10 L17 22 L30 3 L43 22 L57 10 L55 36 Z" fill="#ffd60a" stroke="${INK}" stroke-linejoin="round"/>
    <path d="M9 31 L8 17 L18 26 L30 10 L42 26 L52 17 L51 31 Z" fill="#ffe46b"/>
    <rect x="5" y="31" width="50" height="6" rx="1.5" fill="#ffb800" stroke="${INK}"/>
    <circle cx="30" cy="22" r="3.4" fill="#ff2e9a" stroke="${INK}"/></svg>`;
  function tornEdge(card) {
    const pts = [], n = 9, j = () => rnd(0, 2.2);
    for (let i = 0; i <= n; i++) pts.push(`${f1((i / n) * 100)}% ${f1(j())}%`);
    for (let i = 1; i <= n; i++) pts.push(`${f1(100 - j() * 0.7)}% ${f1((i / n) * 100)}%`);
    for (let i = n - 1; i >= 0; i--) pts.push(`${f1((i / n) * 100)}% ${f1(100 - j())}%`);
    for (let i = n - 1; i > 0; i--) pts.push(`${f1(j() * 0.7)}% ${f1((i / n) * 100)}%`);
    card.style.setProperty('--torn', `polygon(${pts.join(', ')})`);
  }
  const kingOf = (c) => { const k = Core.royals(V, G.state, c)[0]; return k === undefined ? null : els.get(k); };
  function endAnim(el, frames, opts) { const a = anim(el, frames, opts); if (a) endAnims.push(a); return a; }
  function endShow(kind) {
    clearEnd();
    const me = G.player, them = me === 'w' ? 'b' : 'w', s = squarePx();
    // the panel lands with a thud
    later(520, () => anim(wrap, [{ transform: 'none' }, { transform: `translateY(${f1(s * 0.06)}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out', composite: 'add' }));
    if (kind === 'win') {
      // confetti: ink splats land around the board, one after another
      for (let n = 0; n < 14; n++) later(80 + n * 55, () => {
        const el = document.createElement('div');
        el.className = 'confetti';
        el.style.left = rnd(-4, 100) + '%';
        el.style.top = rnd(-4, 100) + '%';
        const cw = rnd(7, 14);
        el.style.width = el.style.height = cw + '%';
        el.innerHTML = splat(['blue', 'gold', 'pink'][n % 3], 4, 0.4, (cw / 100) * squarePx() * V.width);
        el.firstChild.style.transform = `rotate(${Math.round(rnd(0, 360))}deg)`;
        endFx.appendChild(el);
        endAnim(el, [{ transform: 'scale(.1)' }, { transform: 'scale(1.12)', offset: 0.5, easing: 'cubic-bezier(.3,1.5,.5,1)' }, { transform: 'scale(1)' }], { duration: 260, fill: 'forwards' });
      });
      // your pieces hop in a wave across the files
      for (const [sq, o] of els) {
        if (o.p[0] !== me) continue;
        const [c] = cellPos(sq);
        endAnim(o.el.firstElementChild, [
          { transform: 'none' }, { transform: 'translateY(-16%) scale(.96, 1.06)', offset: 0.3, easing: 'ease-in' },
          { transform: 'translateY(1%) scale(1.06, .94)', offset: 0.55 }, { transform: 'none', offset: 0.7 }, { transform: 'none' },
        ], { duration: 900, delay: 200 + c * 70, iterations: Infinity, easing: 'ease-out' });
      }
      const theirs = kingOf(them), mine = kingOf(me);
      if (theirs) { theirs.el.firstElementChild.style.transformOrigin = '50% 87%'; endAnim(theirs.el.firstElementChild, [{ transform: 'none' }, { transform: 'rotate(-9deg)', offset: 0.35 }, { transform: 'rotate(84deg) translate(6%, 8%)' }], { duration: 760, delay: 260, easing: 'cubic-bezier(.5,0,.6,1.3)', fill: 'forwards' }); }
      if (mine) later(900, () => {
        const cr = document.createElement('div');
        cr.className = 'stamp';
        cr.innerHTML = CROWN;
        mine.el.appendChild(cr);
        endAnim(cr, [
          { transform: 'translate(-50%, -260%) scale(2.2) rotate(-14deg)', opacity: 0 },
          { transform: 'translate(-50%, -20%) scale(.9, 1.1) rotate(-6deg)', opacity: 1, offset: 0.55, easing: 'ease-in' },
          { transform: 'translate(-50%, 0) scale(1.14, .86) rotate(-6deg)', opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%, 0) scale(1) rotate(-6deg)', opacity: 1 },
        ], { duration: 420, fill: 'forwards' });
      });
    } else if (kind === 'loss' || kind === 'resign') {
      wrap.classList.add('drained');
      const mine = kingOf(me);
      if (mine) {
        const cr = document.createElement('div');
        cr.className = 'cracks';
        cr.style.webkitMaskImage = cr.style.maskImage = `url(pieces/${mine.p}.svg)`;
        cr.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M52 14 L46 30 L56 41 L44 57 L53 70 L47 86 M56 41 L68 47 M44 57 L33 60"/></svg>`;
        mine.el.appendChild(cr);
        const path = cr.querySelector('path'), len = 160;
        path.style.strokeDasharray = len;
        endAnim(path, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 420, delay: 250, easing: 'steps(6, end)', fill: 'both' });
        const pc = mine.el.firstElementChild;
        pc.style.transformOrigin = '50% 87%';
        endAnim(pc, [
          { transform: 'none' }, { transform: 'rotate(4deg)', offset: 0.3 }, { transform: 'rotate(-3deg)', offset: 0.45 },
          { transform: 'rotate(-86deg) translate(-6%, 8%)', easing: 'cubic-bezier(.5,0,.7,1.4)' },
        ], { duration: 900, delay: 700, easing: 'ease-in', fill: 'forwards' });
        endAnim(cr, [
          { transform: 'none' }, { transform: 'rotate(4deg)', offset: 0.3 }, { transform: 'rotate(-3deg)', offset: 0.45 },
          { transform: 'rotate(-86deg) translate(-6%, 8%)', easing: 'cubic-bezier(.5,0,.7,1.4)' },
        ], { duration: 900, delay: 700, easing: 'ease-in', fill: 'forwards' });
      }
      later(1250, () => say(draw('taunt-' + kind, TAUNT[kind === 'loss' ? 'mate' : 'resign'])));
    }
  }
  function clearEnd() {
    endAnims.splice(0).forEach((a) => a.cancel());
    endFx.innerHTML = '';
    wrap.classList.remove('drained');
    layerEl.querySelectorAll('.stamp, .cracks').forEach((n) => n.remove());
  }

  /* ---------- review: back to the start, everything but the browse buttons steps back ---------- */
  const coach = document.createElement('div');
  coach.className = 'coach';
  coach.hidden = true;
  coach.innerHTML = '<p>Step through the game, move by move.<span>Use these buttons or the ← → keys.</span></p>';
  document.body.appendChild(coach);
  const navEl = document.querySelector('.nav');
  function startReview() {
    goTo(0);
    const r = navEl.getBoundingClientRect();
    coach.style.setProperty('--nx', r.left + r.width / 2 + 'px');
    coach.style.setProperty('--ny', r.top + 'px');
    coach.hidden = false;
    document.body.classList.add('coaching');
  }
  function endReviewHint() {
    if (coach.hidden) return;
    coach.hidden = true;
    document.body.classList.remove('coaching');
  }
  coach.addEventListener('click', endReviewHint);

  /* ---------- end banner ---------- */
  /* end panel title: words never break into letters. A word that doesn't fit is split at a clear syllable
     (Check-mate, re-signed); if it still doesn't fit, the whole title is sized down. */
  const SYLLABLE = { Checkmate: 'Check-mate', resigned: 're-signed', revenge: 're-venge' };
  const letters = (w) => [...w].map((ch) => `<i style="transform: translateY(${f1(rnd(-6, 6))}%) rotate(${f1(rnd(-6, 6))}deg)">${ch}</i>`).join('');
  function setTitle(h, title) {
    const draw = (split) => {
      h.innerHTML = title.split(' ').map((w) => {
        const parts = split && SYLLABLE[w] ? SYLLABLE[w].split('-') : [w];
        return parts.map((p, i) => `<span class="w">${letters(p + (i < parts.length - 1 ? '-' : ''))}</span>`).join(' ');
      }).join(' ');
    };
    h.style.fontSize = '';
    draw(false);
    const max = h.clientWidth, widest = () => Math.max(...[...h.querySelectorAll('.w')].map((s) => s.offsetWidth));
    if (!max || widest() <= max) return;
    if (title.split(' ').some((w) => SYLLABLE[w])) {
      draw(true);
      if (widest() <= max) return;
    }
    const base = parseFloat(getComputedStyle(h).fontSize);
    h.style.fontSize = Math.floor(base * (max / widest()) * 0.97) + 'px';
  }

  /* the panel has been through things: a hole or two, a burn, a sewn-up tear, sprinkles of the other inks.
     Kept to the edges so the words stay clear. Drawn fresh for each game. */
  const PANEL_INK = { win: ['#00a3ff', '#ff2e9a'], loss: ['#ffd60a', '#00a3ff'], resign: ['#ff2e9a', '#ffd60a', '#00a3ff'], draw: ['#ff2e9a', '#ffd60a'] };
  function battleDecor(card, kind) {
    let el = card.querySelector('.decor');
    if (!el) { el = document.createElement('div'); el.className = 'decor'; card.prepend(el); }
    const w = card.offsetWidth, h = card.offsetHeight;
    if (!w || !h) return;
    const edgePt = (m) => {                     // a point in the outer band of the panel
      const side = Math.floor(rnd(0, 4)), t = rnd(0.08, 0.92), d = rnd(0.03, m);
      return side === 0 ? [t * w, d * h] : side === 1 ? [w - d * w, t * h] : side === 2 ? [t * w, h - d * h] : [d * w, t * h];
    };
    const lw = Math.min(lineW, 2.4);
    let s = `<defs><radialGradient id="burn-${kind}"><stop offset="0" stop-color="#141416"/><stop offset=".38" stop-color="#2a1a10"/>`
      + `<stop offset=".6" stop-color="#5a3216" stop-opacity=".75"/><stop offset=".78" stop-color="#8a5a2a" stop-opacity=".25"/><stop offset="1" stop-color="#8a5a2a" stop-opacity="0"/></radialGradient></defs>`;
    // a burn eating in from an edge, with a few embers
    const [bx, by] = edgePt(0.06), br = Math.min(w, h) * rnd(0.16, 0.22);
    s += `<path d="${blobPath(bx, by, br, 11, 0.2, 0.3)}" fill="url(#burn-${kind})"/>`;
    for (let k = 0; k < 5; k++) { const a = rnd(0, Math.PI * 2), d = br * rnd(0.45, 0.7); s += `<circle cx="${f1(bx + Math.cos(a) * d)}" cy="${f1(by + Math.sin(a) * d)}" r="${f1(rnd(0.9, 1.8))}" fill="${k % 2 ? '#ff8a00' : '#ffd60a'}"/>`; }
    // holes: punched through, a lighter lip on the lower edge shows the panel's thickness
    for (let k = 0; k < 2; k++) {
      const [hx, hy] = edgePt(0.14), hr = Math.min(w, h) * rnd(0.035, 0.055);
      s += `<path d="${blobPath(hx, hy, hr, 9, 0.18, 0)}" fill="#141416"/>`
        + `<path d="M${f1(hx - hr * 0.8)} ${f1(hy + hr * 0.35)} Q${f1(hx)} ${f1(hy + hr * 1.25)} ${f1(hx + hr * 0.8)} ${f1(hy + hr * 0.35)} Q${f1(hx)} ${f1(hy + hr * 0.8)} ${f1(hx - hr * 0.8)} ${f1(hy + hr * 0.35)}Z" fill="rgba(255,255,255,.45)"/>`;
    }
    // a sewn-up tear across one corner: the tear is a thin cut with pointed ends, the stitches cross it
    const corner = Math.floor(rnd(0, 4)), cx0 = corner % 2 ? w : 0, cy0 = corner > 1 ? h : 0, sx = corner % 2 ? -1 : 1, sy = corner > 1 ? -1 : 1;
    const A = [cx0 + sx * w * 0.04, cy0 + sy * h * rnd(0.34, 0.46)], B = [cx0 + sx * w * rnd(0.2, 0.26), cy0 + sy * h * 0.04];
    const M = [(A[0] + B[0]) / 2 + sx * 4, (A[1] + B[1]) / 2 + sy * 4], tw = Math.max(1.6, lw * 0.9);
    const nx = -(B[1] - A[1]), ny = B[0] - A[0], nl = Math.hypot(nx, ny), ux = nx / nl, uy = ny / nl;
    s += `<path d="M${f1(A[0])} ${f1(A[1])} Q${f1(M[0] + ux * tw)} ${f1(M[1] + uy * tw)} ${f1(B[0])} ${f1(B[1])} Q${f1(M[0] - ux * tw)} ${f1(M[1] - uy * tw)} ${f1(A[0])} ${f1(A[1])}Z" fill="#141416"/>`;
    for (let k = 1; k <= 4; k++) {
      const t = k / 5, px = (1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * M[0] + t * t * B[0], py = (1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * M[1] + t * t * B[1];
      const L = 6.5, sw = Math.max(1.4, lw * 0.8);
      s += `<path d="M${f1(px - ux * L)} ${f1(py - uy * L)} L${f1(px + ux * L)} ${f1(py + uy * L)}" stroke="#141416" stroke-width="${f1(sw + 1.6)}" stroke-linecap="round"/>`
        + `<path d="M${f1(px - ux * L)} ${f1(py - uy * L)} L${f1(px + ux * L)} ${f1(py + uy * L)}" stroke="#f4f4f6" stroke-width="${f1(sw)}" stroke-linecap="round"/>`;
    }
    // sprinkles of the other inks: small ones bare, bigger ones with a fine edge
    const cols = PANEL_INK[kind] || PANEL_INK.resign;
    for (let k = 0; k < 14; k++) {
      const [px, py] = edgePt(0.2), r0 = rnd(1.2, 4.2), big = r0 > 2.8;
      s += `<path d="${blobPath(px, py, r0, 7, 0.2, 0)}" fill="${cols[k % cols.length]}"${big ? ` stroke="#141416" stroke-width="${f1(Math.min(lw, r0 * 0.35))}"` : ''}/>`;
    }
    el.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${s}</svg>`;
  }

  function renderBanner() {
    const b = $('banner');
    const show = G.over && live() && !G.bannerOff;
    if (!show) { if (!b.hidden) clearEnd(); b.hidden = true; return; }
    if (!b.hidden) return;
    const o = G.over, me = G.player, them = me === 'w' ? 'b' : 'w';
    const full = Math.ceil(G.moves.length / 2);
    let art, title, line, go, tipped = false, kind;
    if (o.reason === 'resignation') {
      art = [me + 'K']; tipped = true;
      title = 'You resigned'; line = 'Shake it off. Next one’s yours.'; go = 'New game'; kind = 'resign';
    } else if (o.result === '1/2-1/2') {
      art = ['wK', 'bK'];
      title = 'Draw'; line = `By ${o.reason}. Dead even.`; go = 'Play again'; kind = 'draw';
    } else if ((o.result === '1-0') === (me === 'w')) {
      art = [me + 'K'];
      title = 'You win'; line = `Checkmate in ${full} moves. Well played.`; go = 'Play again'; kind = 'win';
    } else {
      art = [them + 'K'];
      title = 'Checkmate'; line = `It took ${full} moves. Want revenge?`; go = 'Rematch'; kind = 'loss';
    }
    $('bannerArt').className = 'banner-art' + (tipped ? ' tipped' : '');
    $('bannerArt').innerHTML = art.map(pieceImg).join('');
    const card = b.querySelector('.banner-card');
    b.dataset.kind = kind;
    tornEdge(b.querySelector('.banner-card'));
    $('bannerLine').textContent = line;
    $('bannerGo').textContent = go;
    b.hidden = false;
    setTitle($("bannerTitle"), title);
    battleDecor(card, kind);
    endShow(kind);
  }

  /* ---------- advanced: cards, abilities, looks ---------- */
  const CARD_C = { Q: 'gold', N: 'pink', R: 'blue', B: 'gold', P: 'blue', K: 'gold' };
  const PNAME = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const cardType = (k) => ADV.classes[k].card.on[0];
  const val = (v, u) => (typeof v === 'function' ? v(u) : v);
  function advActs() { G.acts = ADV && !G.over ? ADV.actions(G.adv).filter((a) => a.type !== 'move') : []; }
  const refresh = () => { renderSquares(); renderBar(); renderHand(); };

  // squares the board highlights while something is being picked: true = target (pulses like prey), false = piece (bobs)
  function advPicks() {
    const out = new Map();
    if (!ADV || !pick || !live()) return out;
    if (pick.kind === 'card') { for (const a of G.acts) if (a.type === 'card' && a.card === pick.card) out.set(ADV.sqOf(G.adv, a.unit), false); }
    else if (pick.kind === 'shoot') for (const a of pick.acts) out.set(a.target, true);
    return out;
  }
  // the 8 squares around a square (the Fortress ring)
  function ringOf(sq) {
    const out = [];
    for (const [dx, dy] of Chess.vocab.ALL) { const x = V.x(sq) + dx, y = V.y(sq) + dy; if (V.inside(x, y)) out.push(V.sq(x, y)); }
    return out;
  }
  // tapping the board while picking a card: the right piece plays it, anything else cancels
  function pickAt(sq) {
    const a = sq >= 0 ? G.acts.find((x) => x.type === 'card' && x.card === pick.card && ADV.sqOf(G.adv, x.unit) === sq) : null;
    if (a) return commitAct(a);
    pick = null;
    refresh();
  }

  /* abilities: 1st tap selects (moves), 2nd tap opens the first ability, every further tap the next one, then deselects */
  const abilitiesOf = (u) => [...new Set(G.acts.filter((a) => a.type === 'ability' && a.unit === u.id).map((a) => a.ab))];
  function openAbility(u, ab) {
    const acts = G.acts.filter((a) => a.type === 'ability' && a.unit === u.id && a.ab === ab);
    pick = ab === 'shoot' ? { kind: 'shoot', unit: u.id, ab, acts } : { kind: 'ability', unit: u.id, ab, act: acts[0] };
    aimHover = -1;
    aimSq = -1;
  }
  // a tap on the selected piece itself; returns true when it was handled here
  function cycleAbility(sq) {
    if (!ADV || selected !== sq) return false;
    const u = ADV.unitAt(G.adv, sq), abs = u && u.cls ? abilitiesOf(u) : [];
    if (!abs.length) return false;
    const i = pick && pick.unit === u.id ? abs.indexOf(pick.ab) + 1 : 0;
    if (i < abs.length) openAbility(u, abs[i]);
    else { pick = null; selected = -1; }
    refresh();
    return true;
  }
  // a tap anywhere else while an ability is open: a target fires it, anything else closes it
  function abilityAt(sq) {
    let a = null;
    if (sq >= 0 && pick.kind === 'shoot') a = pick.acts.find((x) => x.target === sq);
    else if (sq >= 0 && ringOf(ADV.sqOf(G.adv, pick.unit)).includes(sq)) a = pick.act;   // Fortress: tap the ring to switch
    if (a) { commitAct(a); return true; }
    pick = null;
    return false;
  }

  /* looks: a class changes the piece itself. Image and change live in one element, so they scale, tilt and hop together.
     Drawn in the piece's own 45-unit space, with its stroke, so the change reads as part of the figure. */
  const INKC = '#141416';
  const ln = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const shape = (d, fill) => `<path d="${d}" fill="${fill}" stroke="${INKC}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const halo = (cls) => `<g class="halo${cls}"><ellipse cx="22.6" cy="5.4" rx="5.4" ry="1.65" transform="rotate(15 22.6 5.4)" fill="none" stroke="${INKC}" stroke-width="3.5"/>`
    + `<ellipse cx="22.6" cy="5.4" rx="5.4" ry="1.65" transform="rotate(15 22.6 5.4)" fill="none" stroke="#ffd60a" stroke-width="1.5"/></g>`;
  // the bow on the Archess's back: a recurve with scrolled tips, laminated pink limbs, a leather-wrapped riser.
  // Built along the bow: s runs tip to tip (-1..1), v is the bulge away from the string.
  function bowBack(spent) {
    const M = 16.25, L = 19.4, ax = 0.7071, ay = -0.7071, nx = -0.7071, ny = -0.7071;
    const P = (s, v) => [+(M + s * L * ax + v * nx).toFixed(2), +(M + s * L * ay + v * ny).toFixed(2)];
    const bulge = (s) => 11.5 * (1 - s * s) + 38 * Math.max(0, Math.abs(s) - 0.72) ** 2;   // the tips flick back: recurve
    const half = (s) => { const a = Math.abs(s); return a < 0.14 ? 1.9 : 1.9 * (1 - 0.6 * (a - 0.14) / 0.86); };
    const pts = (from, to, off) => { const o = []; for (let i = 0; i <= 24; i++) { const s = from + ((to - from) * i) / 24; o.push(P(s, bulge(s) + off(s))); } return o; };
    const poly = (p) => 'M' + p.map((q) => q.join(' ')).join(' L');
    const outer = pts(-1, 1, (s) => half(s)), inner = pts(1, -1, (s) => -half(s));
    let h = `<path d="${poly(outer)} L${inner.map((q) => q.join(' ')).join(' L')} Z" fill="#ff4fae" stroke="${INKC}" stroke-width="1.2" stroke-linejoin="round"/>`;
    // laminations: two thin light layers along each limb
    for (const [a, b] of [[-0.95, -0.17], [0.17, 0.95]]) {
      h += `<path d="${poly(pts(a, b, (s) => half(s) * 0.38))}" fill="none" stroke="#ffb3da" stroke-width=".55" stroke-linecap="round"/>`
        + `<path d="${poly(pts(a, b, (s) => -half(s) * 0.38))}" fill="none" stroke="#c2186f" stroke-width=".45" stroke-linecap="round"/>`;
    }
    // scrolls: each tip curls back on itself
    for (const sg of [-1, 1]) {
      const [tx, ty] = P(sg, bulge(sg)), cx = tx + nx * 1.25 + ax * sg * 0.35, cy = ty + ny * 1.25 + ay * sg * 0.35;
      h += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="1.05" fill="#ff4fae" stroke="${INKC}" stroke-width="1"/>`
        + `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r=".32" fill="${INKC}"/>`;
    }
    // riser: leather wrap with crossed lacing
    const g0 = P(-0.15, bulge(-0.15)), g1 = P(0.15, bulge(0.15));
    h += `<path d="M${g0.join(' ')} L${g1.join(' ')}" stroke="${INKC}" stroke-width="5" stroke-linecap="round"/>`
      + `<path d="M${g0.join(' ')} L${g1.join(' ')}" stroke="#9a5a33" stroke-width="3.1" stroke-linecap="round"/>`;
    let lace = '';
    for (const s of [-0.1, -0.035, 0.03, 0.095]) { const a = P(s, bulge(s) - 1.5), b = P(s + 0.05, bulge(s) + 1.5); lace += `M${a.join(' ')} L${b.join(' ')}`; }
    h += `<path d="${lace}" stroke="#5c321b" stroke-width=".6" stroke-linecap="round"/>`;
    // the string: tip to tip behind her; broken once she has shot
    const t0 = P(-0.97, bulge(-0.97)), t1 = P(0.97, bulge(0.97));
    if (!spent) h += ln(`M${t0.join(' ')} L${t1.join(' ')}`, 0.7, INKC);
    else {
      const m0 = P(-0.62, bulge(-0.97) - 1.6), m1 = P(0.58, bulge(0.97) - 2.1);
      h += ln(`M${t0.join(' ')} Q${P(-0.8, 1).join(' ')} ${m0.join(' ')}`, 0.7, INKC) + ln(`M${t1.join(' ')} Q${P(0.78, 0.6).join(' ')} ${m1.join(' ')}`, 0.7, INKC);
    }
    return h;
  }
  function lookSvg(u, adv, prev) {
    const dark = u.c === 'b', seam = dark ? '#f4f4f6' : INKC;
    let h = '', back = '';
    if (u.cls === 'Unicorn') {
      // the horn is part of the Unicorn figure itself (pieces/wU, bU); the halo floats behind it, by the ears
      if (u.st.halo > 1) h += halo('');
      else if (prev && /^Unicorn,2/.test(prev)) h += halo(' fall');      // the second life just went: the halo drops off
    } else if (u.cls === 'Fortress') {
      // stone courses on the tower; guarding: a closed blue gate and a pennant; free: the gate stands open
      h += ln('M15.8 20.7 H19.4 M23.2 20.7 H29.2 M15.7 24.3 H17.3 M27.7 24.3 H29.3', 1, seam);
      if (u.st.guard) {
        h += shape('M19.3 29.5 V25 Q22.5 20.4 25.7 25 V29.5 Z', '#4fc6ff') + ln('M21.4 23.2 V29.5 M23.6 23.2 V29.5 M19.5 26.9 H25.5', 1, INKC)
          + ln('M22.5 9 V2.2', 1.4, INKC) + shape('M22.5 2.4 L28.8 4.1 L22.5 5.9 Z', '#4fc6ff');
      } else h += shape('M19.3 29.5 V25 Q22.5 20.4 25.7 25 V29.5 Z', dark ? '#6a6a72' : INKC);
    } else if (u.cls === 'Archess') {
      // strapped to her back, diagonally; the strap crosses her front; once she has shot, the string is broken
      back = bowBack(adv.used[u.id + ':shoot']);
      h += `<path d="M11.8 27.4 Q22 29.6 33.8 36.4" fill="none" stroke="${INKC}" stroke-width="2.9" stroke-linecap="round"/>`
        + `<path d="M11.8 27.4 Q22 29.6 33.8 36.4" fill="none" stroke="#9a5a33" stroke-width="1.4" stroke-linecap="round"/>`;
    }
    return (back ? `<svg class="look back" viewBox="0 0 45 45" overflow="visible">${back}</svg>` : '')
      + `<svg class="look" viewBox="0 0 45 45" overflow="visible">${h}</svg>`;
  }
  const lookKey = (u, adv) => (u && u.cls ? [u.cls, u.st.halo || 0, u.st.guard ? 1 : 0, adv.used[u.id + ':shoot'] ? 1 : 0].join() : '');
  function renderMarks() {
    if (!ADV) return;
    const adv = shown().adv;
    for (const [sq, o] of els) {
      const pc = o.el.firstElementChild;
      if (!pc || pc.tagName === 'IMG') continue;
      const u = ADV.unitAt(adv, sq), key = lookKey(u, adv), prev = pc.dataset.look || '';
      const img = pc.querySelector(".pi"), src = "pieces/" + (u && u.cls && ADV.classes[u.cls].icon ? u.c + ADV.classes[u.cls].icon : o.p) + ".svg";
      if (img && img.getAttribute("src") !== src) img.setAttribute("src", src);
      if (prev === key) continue;
      pc.dataset.look = key;
      pc.querySelectorAll('.look').forEach((n) => n.remove());
      if (!key) continue;
      const tmp = document.createElement('span');
      tmp.innerHTML = lookSvg(u, adv, live() ? prev : '');
      for (const n of [...tmp.children]) {
        if (n.classList.contains('back')) pc.insertBefore(n, pc.firstChild); else pc.appendChild(n);   // behind or in front of the figure
      }
    }
  }

  /* the guarding Fortress: one hatched ring over all closed squares, slowly rolling */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const zoneEl = document.createElementNS(SVGNS, 'svg');
  zoneEl.setAttribute('class', 'zonefx');
  zoneEl.setAttribute('viewBox', `0 0 ${V.width} ${V.height}`);
  zoneEl.innerHTML = `<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width=".19" height="1" patternTransform="rotate(-45)">`
    + `<rect width=".075" height="1" fill="#4fc6ff" opacity=".5"/>`
    + (still ? '' : `<animateTransform attributeName="patternTransform" type="translate" additive="sum" from="0 0" to=".19 0" dur="3.4s" repeatCount="indefinite"/>`)
    + `</pattern></defs><g class="z"></g>`;
  const aimEl = document.createElementNS(SVGNS, 'svg');
  aimEl.setAttribute('class', 'aimfx');
  aimEl.setAttribute('viewBox', `0 0 ${V.width} ${V.height}`);
  if (ADV) { wrap.insertBefore(zoneEl, layerEl); wrap.insertBefore(aimEl, layerEl); }
  let zoneKey = '';
  function renderZone() {
    if (!ADV) return;
    const adv = shown().adv, cells = new Set(), centers = new Set(), ghost = new Set();
    const open = pick && pick.kind === 'ability' && live() ? pick.unit : null;      // the Fortress whose switch is open
    const ring = (sq, into) => {
      const [c, r] = cellPos(sq);
      centers.add(c + ',' + r);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const x = c + dx, y = r + dy;
        if (x >= 0 && y >= 0 && x < V.width && y < V.height) into.add(x + ',' + y);
      }
    };
    for (const id in adv.units) {
      const u = adv.units[id];
      if (u.cls !== 'Fortress' || u.where !== 'board') continue;
      if (u.st.guard) ring(ADV.sqOf(adv, u.id), u.id === open ? ghost : cells);    // guarding + open: the ring is about to lift
      else if (u.id === open) ring(ADV.sqOf(adv, u.id), ghost);                    // free + open: a preview of the ring it would close
    }
    for (const k of centers) { cells.delete(k); ghost.delete(k); }
    const key = [...cells].join(' ') + '|' + [...ghost].join(' ');
    if (key === zoneKey) return;
    zoneKey = key;
    // every cell takes the same pattern in board space, so the stripes run on across squares without seams
    const path = (set) => [...set].map((k) => { const [x, y] = k.split(',').map(Number); return `M${x} ${y}h1v1h-1z`; }).join('');
    zoneEl.querySelector('.z').innerHTML = (cells.size ? `<path d="${path(cells)}" fill="url(#hatch)"/>` : '')
      + (ghost.size ? `<path class="ghost" d="${path(ghost)}" fill="url(#hatch)"/>` : '');
  }

  /* aiming the arrow: a line to every target. Solid = a hit the halo absorbs, dashed = a capture.
     The target under your pointer gets a crosshair. */
  let aimHover = -1;
  function renderAim() {
    if (!ADV) return;
    if (!pick || pick.kind !== 'shoot' || !live()) { if (aimEl.firstChild) aimEl.innerHTML = ''; return; }
    const [c0, r0] = cellPos(ADV.sqOf(G.adv, pick.unit));
    let h = '';
    for (const a of pick.acts) {
      const [c1, r1] = cellPos(a.target), hot = a.target === aimHover, len = Math.hypot(c1 - c0, r1 - r0);
      const ux = (c1 - c0) / len, uy = (r1 - r0) / len, t = ADV.unitAt(G.adv, a.target), kill = !(t && t.st.halo > 1);
      const x0 = c0 + 0.5 + ux * 0.42, y0 = r0 + 0.5 + uy * 0.42, x1 = c1 + 0.5 - ux * 0.34, y1 = r1 + 0.5 - uy * 0.34;
      h += `<path d="M${x0} ${y0}L${x1} ${y1}" class="${kill ? 'kill' : 'hit'}${hot ? ' hot' : ''}"/>`;
      if (hot) h += `<g class="cross" transform="translate(${c1 + 0.5} ${r1 + 0.5})"><circle r=".36"/><path d="M0 -.5V-.2M0 .2V.5M-.5 0H-.2M.2 0H.5"/></g>`;
    }
    aimEl.innerHTML = h;
  }
  wrap.addEventListener('pointermove', (e) => {
    if (!pick || pick.kind !== 'shoot') return;
    const sq = sqAt(e.clientX, e.clientY), t = pick.acts.some((a) => a.target === sq) ? sq : -1;
    if (t !== aimHover) { aimHover = t; renderAim(); }
  });

  /* the hand: a fan under the board. It opens as you come near; the card you point at comes forward.
     Tap a card to pick it up, then tap the piece: that plays it. A selected classed piece adds its abilities as action cards. */
  const handEl = $('hand');
  const fanEl = document.createElement('div');
  fanEl.className = 'fan';
  const foeEl = document.createElement('div');
  foeEl.className = 'foehand';
  /* the inspector: beside the board, never over it. It shows the picked card, or a piece's card after you rest on it,
     plus every keyword that card uses. Card layout is always the same: head, rules, keyword footer. */
  const inspEl = document.createElement('div');
  inspEl.className = 'inspect';
  inspEl.hidden = true;
  if (ADV && handEl) { handEl.appendChild(fanEl); wrap.appendChild(foeEl); wrap.appendChild(inspEl); }
  const TERMS = {
    Once: 'Usable once per game by this piece.',
    Passive: 'Always on. Costs nothing.',
    Mode: 'Two states. Switching costs your turn.',
    Action: 'Costs your turn, like a move.',
    Blessed: 'Needs two strikes to die. The first costs the halo and bounces the attacker back.',
    Enchanted: 'Ignores all effects.',
    Effect: 'Anything that changes a piece without capturing it: marriage, potions, spells.',
    Strike: 'An attack that would capture.',
    Ballistics: 'Captures from a distance without moving. Counts as a normal capture.',
    Royal: 'The piece that carries the crown. Checkmate it to win. Abilities never hit it.',
    Vortex: 'Where irredeemable pieces and sacrificed trophies go. Nothing returns.',
    Trophy: 'An enemy piece you captured. Trophies pay for resurrections.',
    Irredeemable: 'Captured 2 or more pieces, or lost its soul. Can never be sacrificed or brought back: if captured, it goes to the Vortex.',
    Capture: 'Every capture counts. A second one makes a piece Irredeemable.',
    Guarding: 'The Fortress stands still and closes the 8 squares around it.',
    Status: 'A condition on a piece. Statuses stack and are lost when the piece dies.',
  };
  const STATUS_LINE = { Irredeemable: 'Irredeemable: goes to the {Vortex} if captured.', '# capture': 'Has made one capture. One more makes it Irredeemable.', Enchanted: 'Ignores all {Effects}.' };
  const term = (w) => (TERMS[w] ? w : TERMS[w.replace(/s$/, '')] ? w.replace(/s$/, '') : null);
  const rich = (s) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\{(\w+)\}/g, '<em class="kw">$1</em>');
  const termsIn = (lines, keys) => [...new Set(keys.concat(lines.flatMap((l) => [...l.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))).map(term).filter(Boolean))];
  const face = (side, t, name, type, lines, keys) => `<span class="top">${pieceImg(side + t)}<span><b>${name}</b><small>${type}</small></span></span>`
    + `<ul>${lines.map((l) => `<li>${rich(l)}</li>`).join('')}</ul>`
    + `<span class="keys">${keys.map((k) => `<em>${k}</em>`).join('')}</span>`;
  const cardFace = (k, side) => { const K = ADV.classes[k], t = cardType(k); return face(side, K.icon || t, K.name, PNAME[t], K.card.lines, K.card.keys); };
  function actSpec(u, ab) {
    const A = ADV.classes[u.cls].abilities[ab];
    const lines = [val(A.hint, u)], keys = ['Action'].concat(A.once ? ['Once'] : []).concat(ab === 'shoot' ? ['Ballistics'] : []);
    return { name: val(A.label, u), type: u.cls, lines, keys };
  }
  const actFace = (u, ab) => { const s = actSpec(u, ab); return face(u.c, u.t, s.name, s.type, s.lines, s.keys); };
  // a piece's state, short: [symbol, word] pairs. Words first; each has a symbol so it can later stand alone
  function statusOf(u, adv) {
    const out = [];
    if (u.cls === 'Unicorn') out.push(u.st.halo > 1 ? ['♥♥', '2 lives'] : ['♥', 'Last life']);
    if (u.cls === 'Fortress') out.push(u.st.guard ? ['▣', 'Guarding'] : ['▢', 'Free']);
    if (u.cls === 'Archess') out.push(adv.used[u.id + ':shoot'] ? ['↣', '0 shots'] : ['↣', '1 shot']);
    if (u.st.enchanted) out.push(['✦', 'Enchanted']);
    if (ADV.irredeemable(u)) out.push(['✕', 'Irredeemable']);
    else if (u.kills) out.push(['⚔', u.kills + (u.kills === 1 ? ' capture' : ' captures')]);
    return out;
  }
  const stateOf = (u, adv) => (u.c === G.player ? 'Yours' : 'Opponent') + statusOf(u, adv).map(([, w]) => ' · ' + w).join('');
  // the inspector follows what you have in hand: a picked card, a selected piece (its card stays while you think), an inspected enemy
  let inspectSq = -1;
  function inspectHtml() {
    if (!ADV || !G) return '';
    const me = G.player, foe = me === 'w' ? 'b' : 'w', adv = shown().adv;
    let card = '', terms = [], state = '';
    const ofCard = (k, side) => { const K = ADV.classes[k]; card = `<div class="card ink-${CARD_C[cardType(k)]}">${cardFace(k, side)}</div>`; terms = termsIn(K.card.lines, K.card.keys); };
    const ofUnit = (u) => {
      if (!u || u.where !== 'board') return;
      const st = statusOf(u, adv);
      // After Age: every selected figure has a readable record, including
      // unclassed starting pieces. The original card rendering is reused.
      if (u.cls) ofCard(u.cls, u.c);
      else {                                                         // no class, but something to know: a plain card of its statuses
        card = `<div class="card plain">${face(u.c, u.t, PNAME[u.t], 'No class', st.map(([, w]) => STATUS_LINE[w.replace(/^\d+ /, '# ')] || w), ['Status'])}</div>`;
        terms = [];
      }
      state = (u.c === G.player ? 'Yours' : 'Opponent');
      if (st.length) state += `</p><p class="marks">${st.map(([s, w]) => `<span><i>${s}</i>${w}</span>`).join('')}`;
      terms = [...new Set(terms.concat(st.map(([, w]) => term(w.split(' ').pop().replace(/^capture$/, 'Capture'))).filter(Boolean)))];
      if (pick && pick.unit === u.id && live()) {                 // its ability is open: say what the tap will do
        const s = actSpec(u, pick.ab);
        state += `</p><p class="doing"><b>${s.name}</b> ${s.lines[0]}`;
        terms = [...new Set(terms.concat(termsIn(s.lines, s.keys)))];
      }
    };
    if (graveOpen) return `<div class="gpanel">${graveHtml(graveOpen)}</div>`;
    if (chipK) { ofCard(chipK, foe); state = 'Opponent · in hand'; }
    else if (pick && pick.kind === 'card' && live()) ofCard(pick.card, me);
    else if (selected >= 0 && live()) ofUnit(ADV.unitAt(G.adv, selected));
    else if (inspectSq >= 0 && live()) ofUnit(ADV.unitAt(G.adv, inspectSq));
    if (!card) return '';
    return (state ? `<p class="state">${state}</p>` : '') + card
      + `<dl>${terms.map((t) => `<div><dt>${t}</dt><dd>${TERMS[t]}</dd></div>`).join('')}</dl>`;
  }
  function renderInspect() {
    if (!ADV) return;
    const h = inspectHtml();
    inspEl.hidden = !h;
    if (inspEl.dataset.h !== h) { inspEl.dataset.h = h; inspEl.innerHTML = h; }
    // Both views share one physical console slot: the default graveyard/vortex
    // recedes while the original full card inspector is open.
    const overview = $('playDefaultOverview');
    if (overview) {
      overview.hidden = !!h;
      const back = $('playInspectorClose');
      if (back) back.hidden = !h;
      const label = $('playPrimaryLabel');
      if (label) label.textContent = h ? 'RELIC RECORD' : 'THE FALLEN / GRAVEYARD';
      renderPlayBaseOverview();
    }
  }
  /* hovering a classed piece: a small status tag on the piece, faint at once, clear after a short rest */
  const REST = 850;
  const tagEl = document.createElement('div');
  tagEl.className = 'stag';
  tagEl.hidden = true;
  if (ADV) wrap.appendChild(tagEl);
  let hoverWant = null, hoverTimer = 0, chipK = null;
  function showTag(sq) {
    const u = sq >= 0 ? ADV.unitAt(shown().adv, sq) : null, list = u ? statusOf(u, shown().adv) : [];
    clearTimeout(hoverTimer);
    tagEl.classList.remove('clear');
    if (!list.length || drag) { tagEl.hidden = true; return; }
    tagEl.innerHTML = list.map(([s, w]) => `<span><i>${s}</i>${w}</span>`).join('');
    const [c, r] = cellPos(sq);
    tagEl.style.left = ((c + 0.5) / V.width) * 100 + '%';
    tagEl.style.top = (r / V.height) * 100 + '%';
    tagEl.classList.toggle('low', r === 0);              // top row: hang below the piece instead
    if (r === 0) tagEl.style.top = ((r + 1) / V.height) * 100 + '%';
    tagEl.hidden = false;
    hoverTimer = setTimeout(() => tagEl.classList.add('clear'), REST);
  }
  wrap.addEventListener('pointermove', (e) => {
    if (!ADV || !G) return;
    const sq = sqAt(e.clientX, e.clientY), u = sq >= 0 ? ADV.unitAt(shown().adv, sq) : null, id = u && statusOf(u, shown().adv).length ? u.id : null;
    if (id === hoverWant) return;
    hoverWant = id;
    showTag(id === null ? -1 : sq);
  });
  wrap.addEventListener('pointerleave', () => { hoverWant = null; showTag(-1); });

  function actUnit() {
    if (pick && pick.unit) return G.adv.units[pick.unit];
    return selected >= 0 && live() ? ADV.unitAt(G.adv, selected) : null;
  }
  function renderHand() {
    if (!ADV || !handEl) return;
    handEl.hidden = false;
    const adv = shown().adv, me = G.player, foe = me === 'w' ? 'b' : 'w', can = live() && canMove();
    const items = adv.hand[me].map((k) => ({ kind: 'card', k, t: cardType(k) }));
    // abilities open with a 2nd tap on the piece itself; the fan only holds real cards
    const n = items.length;
    const html = items.map((it, i) => {
      const x = i - (n - 1) / 2, st = `--x:${x};--x2:${(x * x).toFixed(2)};--i:${i}`;
      if (it.kind === 'card') {
        const on = pick && pick.kind === 'card' && pick.card === it.k;
        const usable = can && G.acts.some((a) => a.type === 'card' && a.card === it.k);
        return `<button class="card ink-${CARD_C[it.t]}${on ? ' on' : ''}${usable ? '' : ' idle'}" style="${st}" data-card="${it.k}"${can ? '' : ' aria-disabled="true"'}>`
          + cardFace(it.k, me) + (on ? `<span class="swap" data-swap="${it.k}">Swap</span>` : '') + '</button>';
      }
      const on = pick && pick.unit === it.u.id && (pick.kind === 'shoot' ? it.ab === 'shoot' : pick.act && pick.act.ab === it.ab);
      return `<button class="card act${on ? ' on' : ''}" style="${st}" data-ab="${it.ab}" data-unit="${it.u.id}">${actFace(it.u, it.ab)}</button>`;
    }).join('') || '<span class="none">No cards</span>';
    if (fanEl.dataset.h !== html) { fanEl.dataset.h = html; fanEl.innerHTML = html; fanEl.style.setProperty('--n', n); hot(-1); }
    fanEl.classList.toggle('off', !can);
    fanEl.classList.toggle('picking', !!pick);
    const chips = adv.hand[foe].map((k) => `<span class="chip ink-${CARD_C[cardType(k)]}${chipPin === k ? ' on' : ''}" data-k="${k}">${pieceImg(foe + (ADV.classes[k].icon || cardType(k)))}<b>${ADV.classes[k].name}</b></span>`).join('');
    if (foeEl.dataset.h !== chips) { foeEl.dataset.h = chips; foeEl.innerHTML = chips; }
    renderInspect();
  }
  // the card you point at comes forward, its neighbours step aside
  function hot(i) {
    fanEl.querySelectorAll('.card').forEach((c, j) => { c.classList.toggle('hot', j === i); c.style.setProperty('--push', i < 0 || j === i ? 0 : j < i ? -1 : 1); });
  }
  fanEl.addEventListener('pointerover', (e) => { const c = e.target.closest('.card'); if (c) hot([...fanEl.children].indexOf(c)); });
  fanEl.addEventListener('pointerleave', () => hot(-1));
  addEventListener('pointermove', (e) => {
    if (!ADV) return;
    // the fan only wakes when you come from outside the board; over the board it stays put
    const b = wrap.getBoundingClientRect(), onBoard = e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
    const r = fanEl.getBoundingClientRect(), reach = r.height * PHI;
    const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
    fanEl.classList.toggle('near', !onBoard && d < reach);
  }, { passive: true });
  fanEl.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-swap]'), c = e.target.closest('.card');
    if (!c || !canMove() || !live()) return;
    if (sw) { const a = G.acts.find((x) => x.type === 'swap' && x.card === sw.dataset.swap); if (a) commitAct(a); return; }
    if (c.dataset.card) {
      pick = pick && pick.kind === 'card' && pick.card === c.dataset.card ? null : { kind: 'card', card: c.dataset.card };
      selected = -1;
    } else {
      const id = +c.dataset.unit, ab = c.dataset.ab;
      const acts = G.acts.filter((a) => a.type === 'ability' && a.unit === id && a.ab === ab);
      const same = pick && pick.unit === id && (pick.kind === 'shoot' || (pick.act && pick.act.ab === ab));
      pick = same ? null : ab === 'shoot' ? { kind: 'shoot', unit: id, acts } : { kind: 'ability', unit: id, act: acts[0] };
      if (!pick) selected = -1;
      aimHover = -1;
    }
    hot(-1);                                         // the picked card drops back into the fan; the inspector shows it in full
    refresh();
  });
  // the opponent's open hand: pointing at a chip previews its card; a click pins it until you click it again or elsewhere
  let chipPin = null;
  foeEl.addEventListener('pointerover', (e) => { const c = e.target.closest('.chip'); if (c && chipK !== c.dataset.k) { chipK = c.dataset.k; renderInspect(); } });
  foeEl.addEventListener('pointerleave', () => { chipK = chipPin; renderInspect(); });
  foeEl.addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    e.stopPropagation();
    chipPin = chipPin === c.dataset.k ? null : c.dataset.k;
    chipK = chipPin || c.dataset.k;
    foeEl.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x.dataset.k === chipPin));
    renderInspect();
  });
  addEventListener('click', (e) => {
    if (!chipPin || (e.target.closest && e.target.closest('.foehand, .inspect'))) return;
    chipPin = chipK = null;
    foeEl.querySelectorAll('.chip.on').forEach((x) => x.classList.remove('on'));
    renderInspect();
  });

  /* the Graveyard at each corner sticker: own dead pieces on a light tile (readable for black, and in dark mode); Vortex apart.
     Tapping it opens the full overview beside the board. */
  const TROPHY = (u) => (u.was === 'Unicorn' ? 6 : ADV.VALUE[u.t] || 0);
  const tile = (p, cls) => `<span class="tile ${cls || ''}">${pieceImg(p)}</span>`;

  /* After Age base console: read-only overview of the REAL Advanced state.
     No second graveyard model, no mutation and no replacement of the original
     detailed grave/trophy/vortex inspector. */
  function renderPlayBaseOverview() {
    const grave = $('playGraveSummary'), vortex = $('playVortexSummary');
    if (!grave || !vortex || !ADV || !G) return;
    const adv = shown().adv;
    if (!adv) return;
    const mine = G.player, foe = mine === 'w' ? 'b' : 'w';
    const token = (id, gone = false) => {
      const u = adv.units[id];
      if (!u) return '';
      return `<span class="play-fallen-token${gone ? ' play-vortex-token' : ''}" title="${PNAME[u.t]} · ${u.c === mine ? 'Yours' : 'Opponent'}">${pieceImg(u.c + u.t)}</span>`;
    };
    const empty = `<span class="play-vault-empty" aria-label="No captured figures yet">${Array.from({ length: 6 }, () => '<i></i>').join('')}</span>`;
    const vault = (side, label, id, type) => {
      const units = adv.grave[side], isMine = side === mine;
      return `<button class="play-vault-row" type="button" data-play-grave="${id}" aria-label="Inspect ${label.toLowerCase()} and resurrection costs">
        <span class="play-vault-row-head"><b class="${isMine ? 'play-ivory-mark' : 'play-obsidian-mark'}">${label}</b><em>${units.length} / FALLEN</em></span>
        <span class="play-vault-row-pieces">${units.length ? units.slice(0, 12).map(u => token(u)).join('') + (units.length > 12 ? `<small>+${units.length - 12}</small>` : '') : empty}</span>
        <span class="play-vault-more" aria-hidden="true">DETAILS &gt;</span>
      </button>`;
    };
    const gh = vault(mine, 'YOUR SIDE', 'tallyMe') + vault(foe, 'OTHER SIDE', 'tallyFoe');
    if (grave.dataset.h !== gh) { grave.dataset.h = gh; grave.innerHTML = gh; }
    const lost = adv.vortex.filter(id => !!adv.units[id]);
    const graveTotal = $('playGraveTotal'), vortexTotal = $('playVortexTotal');
    if (graveTotal) graveTotal.textContent = String(adv.grave.w.length + adv.grave.b.length);
    if (vortexTotal) vortexTotal.textContent = String(lost.length);
    const vh = `<div class="play-void-status"><span class="play-void-counter">${lost.length.toString().padStart(2, '0')}</span><span class="play-void-caption">IRRETRIEVABLE<br>NO RETURN</span></div>
      <div class="play-void-pieces">${lost.length ? lost.slice(0, 12).map(id => token(id, true)).join('') + (lost.length > 12 ? `<small>+${lost.length - 12}</small>` : '') : '<span class="play-void-none">VOID IS EMPTY</span>'}</div>`;
    if (vortex.dataset.h !== vh) { vortex.dataset.h = vh; vortex.innerHTML = vh; }
  }

  function renderGraves() {
    if (!ADV) return;
    const adv = shown().adv;
    for (const [id, side] of [['tallyMe', G.player], ['tallyFoe', G.player === 'w' ? 'b' : 'w']]) {
      const t = $(id);
      let g = t.querySelector('.grave');
      if (!g) { g = document.createElement('button'); g.className = 'grave'; g.dataset.side = id; g.setAttribute('aria-label', 'Graveyard'); t.appendChild(g); }
      const dead = adv.grave[side].map((i) => adv.units[i].t), gone = adv.vortex.map((i) => adv.units[i]).filter((u) => u.c === side).map((u) => u.t);
      const row = (ts, cls) => ts.slice(0, 6).map((p) => tile(side + p, cls)).join('') + (ts.length > 6 ? `<em>+${ts.length - 6}</em>` : '');
      const h = dead.length || gone.length
        ? `<i class="rip"><svg viewBox="0 0 20 22"><path d="M3 21 V9 Q3 2 10 2 Q17 2 17 9 V21 Z" fill="#c6c6ce" stroke="${INKC}" stroke-width="1.8" stroke-linejoin="round"/><path d="M7.2 9.8 H12.8 M10 7 V14" stroke="${INKC}" stroke-width="1.6" stroke-linecap="round"/></svg></i>${row(dead, 'd')}${gone.length ? '<span class="vx">' + row(gone, 'v') + '</span>' : ''}`
        : '';
      if (g.dataset.h !== h) { g.dataset.h = h; g.innerHTML = h; }
      g.classList.toggle('open', graveOpen === id);
    }
  }
  function graveTip(side) {
    const adv = shown().adv;
    const dead = adv.grave[side].length, gone = adv.vortex.filter((i) => adv.units[i].c === side).length;
    let h = '';
    if (dead) h += `<span>Graveyard <em>${dead}</em> captured, can come back</span>`;
    if (gone) h += `<span>Vortex <em>${gone}</em> gone for good</span>`;
    if (dead || gone) h += `<span class="t">Tap the stone for details</span>`;
    return h;
  }
  // the overview: who lies here and what it costs, what you can pay with, the Vortex, the 10× streak
  let graveOpen = null;
  function graveHtml(id) {
    const adv = shown().adv, mine = id === 'tallyMe', side = mine ? G.player : G.player === 'w' ? 'b' : 'w', foe = side === 'w' ? 'b' : 'w';
    const dead = adv.grave[side].map((i) => adv.units[i]), gone = adv.vortex.map((i) => adv.units[i]).filter((u) => u.c === side);
    const pay = adv.trophies[side].map((i) => adv.units[i]).filter((u) => u.where !== 'vortex');
    const sum = pay.reduce((n, u) => n + TROPHY(u), 0);
    const cb = (G.view ? G.moves[G.view - 1].combos : null) || { w: 0, b: 0 };
    const list = (us, val, cls) => (us.length
      ? `<ul class="glist">${us.map((u) => `<li>${tile(u.c + u.t, cls)}<span>${PNAME[u.t]}${u.was ? ` <small>was ${u.was}</small>` : ''}</span>${val ? `<b>${val(u)}</b>` : ''}</li>`).join('')}</ul>`
      : '<p class="gnone">None yet</p>');
    const cheapest = dead.length ? Math.min(...dead.map((u) => ADV.VALUE[u.t] || 0)) : 0;
    const can = dead.length && sum >= cheapest;
    return `<h3>${mine ? 'Your' : 'Opponent’s'} graveyard</h3>`
      + `<section><h4>Fallen <span>cost to bring back</span></h4>${list(dead, (u) => ADV.VALUE[u.t] || 0)}</section>`
      + `<section><h4>Trophies <span>value to sacrifice</span></h4>${list(pay, TROPHY)}`
      + `<p class="gsum">Total <b>${sum}</b>${dead.length ? (can ? ' · enough to bring one back' : ` · ${cheapest - sum} short of the cheapest`) : ''}</p></section>`
      + `<section class="vortex"><h4>Vortex <span>gone for good</span></h4>${list(gone, null, 'v')}`
      + `<p class="gnote">Irredeemable pieces and sacrificed trophies end here. Nothing returns.</p></section>`
      + `<section class="streak"><h4>10× streak</h4><div class="bar10"><i style="width:${Math.min(cb[side], 10) * 10}%"></i></div>`
      + `<p class="gnote"><b>${Math.min(cb[side], 10)}/10</b> · Once per game, a 10-capture streak pulls one enemy piece of your choice into the Vortex.</p></section>`
      + '<span class="gfoot">Tap the stone again to close</span>';
  }
  addEventListener('click', (e) => {
    if (!ADV || !G) return;
    const g = e.target.closest && e.target.closest('.grave, [data-play-grave]');
    if (g) {
      const id = g.dataset.playGrave || g.dataset.side;
      graveOpen = graveOpen === id ? null : id;
      renderGraves(); renderInspect(); return;
    }
    if (graveOpen && !e.target.closest('.inspect')) { graveOpen = null; renderGraves(); renderInspect(); }
  });
  /* A second tap on the hand card already toggles the original pick state.
     The physical console also gets an explicit close action, while clicks
     outside interactive game regions dismiss inspection without moving pieces. */
  function closePlayDetails() {
    if (!ADV || !G) return;
    pick = null; selected = -1; inspectSq = -1; graveOpen = null;
    chipPin = chipK = null; aimSq = -1;
    renderGraves();
    refresh();
  }
  const playClose = $('playInspectorClose');
  if (playClose) playClose.addEventListener('click', (e) => { e.stopPropagation(); closePlayDetails(); });
  addEventListener('pointerdown', (e) => {
    if (!playClose || playClose.hidden || !ADV || !G) return;
    if (e.target.closest && e.target.closest('#wrap, #hand, #playInspectorDock, #playInspectorClose, .foehand')) return;
    closePlayDetails();
  });
  inspEl.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.card') && !e.target.closest('a, button')) closePlayDetails();
  });
  /* a card or an ability: costs the turn like a move */
  function commitAct(a) {
    const wasLive = live(), me = G.state.turn, before = G.adv;
    G.snaps.push({ state: G.state, keys: G.keys.length, last: G.last, adv: before });
    const next = ADV.act(before, a);
    const u = a.unit ? before.units[a.unit] : null, at = u ? ADV.sqOf(before, u.id) : -1;
    let m = null, took = false, san;
    if (a.type === 'card') san = `${a.card} ${Core.sqName(V, at)}`;
    else if (a.type === 'swap') san = 'Swap';
    else if (a.ab === 'shoot') {
      took = !next.at[a.target];
      m = { from: at, to: a.target, piece: u.c + u.t, captured: before.s.board[a.target], capSq: a.target, kind: 'shot' };
      san = `${u.t}↣${Core.sqName(V, a.target)}`;
    } else san = `${u.t}${Core.sqName(V, at)} ${next.units[u.id].st.guard ? 'Guard' : 'Free'}`;
    const cb = bumpCombo(me, took);
    G.moves.push({ san, color: me, captured: took, m: took ? m : null, level: took ? cb[me] : 0, combos: cb, revenge: false, act: a });
    if (me === G.player) G.justTookBack = false;
    settle(next, m);
    if (wasLive && m) arrowFx(m);
    render(wasLive && took ? m : null, false);
    if (wasLive && m && !took) later(shotTime(m), () => {           // the halo took it: knocked back, then a shake
      const o = els.get(m.to), { ux, uy } = shotDir(m);
      if (o) anim(o.el.firstElementChild, [{ transform: "none" }, { transform: `translate(${ux * 22}%, ${uy * 22}%) rotate(${ux * 9}deg)`, offset: 0.25 }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)" });
    });
    if (!G.over && G.state.turn !== G.player) engineMove();
  }

  /* the shot: tension (the queen leans back, the arrow trembles), a quick release, a punchy impact.
     A kill throws the piece backwards along the line and off the screen; a halo only knocks it back. */
  const TENSE = 340;
  const shotFlight = (m) => { const [c0, r0] = cellPos(m.from), [c1, r1] = cellPos(m.to); return Math.round(70 + 22 * Math.hypot(c1 - c0, r1 - r0)); };
  const shotTime = (m) => TENSE + shotFlight(m);
  function shotDir(m) {
    const [c0, r0] = cellPos(m.from), [c1, r1] = cellPos(m.to), len = Math.hypot(c1 - c0, r1 - r0);
    return { c0, r0, c1, r1, len, ux: (c1 - c0) / len, uy: (r1 - r0) / len, ang: (Math.atan2(r1 - r0, c1 - c0) * 180) / Math.PI };
  }
  function arrowFx(m) {
    const T = shotTime(m), F = shotFlight(m), { c0, r0, c1, r1, ux, uy, ang } = shotDir(m), k = (ms) => ms / T;
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'arrowfx');
    svg.setAttribute('viewBox', `0 0 ${V.width} ${V.height}`);
    // a fat arrow pointing +x with its tip at 0: ink shaft, broad head, pink paper fletching
    svg.innerHTML = `<g><path class="trail" d="M-2.2 0 L-.95 0" stroke="${INK}" stroke-width=".07" stroke-linecap="round" opacity="0"/>`
      + `<path d="M-.92 -.035 L-.26 -.045 L-.26 .045 L-.92 .035 Z" fill="${INK}" stroke="${INK}" stroke-width=".03" stroke-linejoin="round"/>`
      + `<path d="M.02 0 L-.32 -.15 Q-.24 0 -.32 .15 Z" fill="${INK}" stroke="${INK}" stroke-width=".035" stroke-linejoin="round"/>`
      + `<path d="M-.66 0 L-.9 -.13 L-1.02 -.11 L-.84 0 L-1.02 .11 L-.9 .13 Z" fill="#ff4fae" stroke="${INK}" stroke-width=".03" stroke-linejoin="round"/></g>`;
    layerEl.appendChild(svg);
    const g = svg.firstChild;
    const at = (d, off = 0) => `translate(${c0 + 0.5 + ux * d + -uy * off}px, ${r0 + 0.5 + uy * d + ux * off}px) rotate(${ang}deg)`;
    const x1 = c1 + 0.5 - ux * 0.2, y1 = r1 + 0.5 - uy * 0.2;
    anim(g, [
      { transform: at(0.5), opacity: 0 },
      { transform: at(0.4), opacity: 1, offset: k(90) },
      { transform: at(0.24, 0.012), offset: k(TENSE * 0.55) },          // drawn back, trembling
      { transform: at(0.22, -0.012), offset: k(TENSE * 0.75) },
      { transform: at(0.2, 0.01), offset: k(TENSE), easing: 'cubic-bezier(.2,0,1,.6)' },
      { transform: `translate(${x1}px, ${y1}px) rotate(${ang}deg)`, opacity: 1, offset: 0.985 },
      { transform: `translate(${x1}px, ${y1}px) rotate(${ang}deg) scale(1.15, .8)`, opacity: 0 },
    ], { duration: T + 40, fill: 'forwards' });
    anim(g.querySelector('.trail'), [{ opacity: 0 }, { opacity: 0, offset: k(TENSE) }, { opacity: 0.3, offset: k(TENSE + F * 0.5) }, { opacity: 0 }], { duration: T + 40 });
    // the queen leans away from the shot while drawing, then snaps forward on release
    const q = els.get(m.from);
    if (q) {
      anim(q.el.firstElementChild, [
        { transform: 'none' },
        { transform: `translate(${-ux * 6}%, ${-uy * 6}%) rotate(${-ux * 4}deg) scale(.97, 1.03)`, offset: k(TENSE), easing: 'cubic-bezier(.2,1.8,.4,1)' },
        { transform: `translate(${ux * 3}%, ${uy * 3}%)`, offset: k(TENSE + 70) },
        { transform: 'none' },
      ], { duration: T + 160 });
    }
    // impact: a short board kick and an ink burst on the target
    later(T, () => {
      anim(wrap, [{ transform: 'none' }, { transform: `translate(${ux * 4}px, ${uy * 4}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
      const [cx, cy] = [c1 + 0.5, r1 + 0.5];
      const b = document.createElementNS(SVGNS, 'svg');
      b.setAttribute('class', 'arrowfx');
      b.setAttribute('viewBox', `0 0 ${V.width} ${V.height}`);
      let rays = '';
      for (let i = 0; i < 7; i++) {
        const a = Math.atan2(uy, ux) + Math.PI + (i - 3) * 0.42, r0b = 0.22, r1b = 0.42 + (i % 2) * 0.12;
        rays += `M${cx - ux * 0.2 + Math.cos(a) * r0b} ${cy - uy * 0.2 + Math.sin(a) * r0b}L${cx - ux * 0.2 + Math.cos(a) * r1b} ${cy - uy * 0.2 + Math.sin(a) * r1b}`;
      }
      b.innerHTML = `<path d="${rays}" stroke="${INK}" stroke-width=".07" stroke-linecap="round" fill="none"/><path d="${rays}" stroke="#ff4fae" stroke-width=".03" stroke-linecap="round" fill="none"/>`;
      layerEl.appendChild(b);
      anim(b, [{ opacity: 1, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.08)' }],
        { duration: 340, easing: 'ease-out', fill: 'forwards' });
      b.style.transformOrigin = `${(cx / V.width) * 100}% ${(cy / V.height) * 100}%`;
      setTimeout(() => b.remove(), 380);
    });
    busyUntil = Math.max(busyUntil, Date.now() + T + 900);
    setTimeout(() => svg.remove(), T + 120);
  }
  // a kill by arrow: holds still until the hit, recoils hard along the line, then flies off the screen spinning
  function shotFly(o, m, hit) {
    const { ux, uy, c1, r1 } = shotDir(m);
    const far = (V.width + V.height) * 100, spin = (ux >= 0 ? 1 : -1) * (420 + Math.random() * 160);
    const T = hit + 720, k = (ms) => ms / T;
    o.el.style.zIndex = 7;
    anim(o.el.firstElementChild, [
      { transform: 'none', opacity: 1 },
      { transform: 'none', opacity: 1, offset: k(hit) },
      { transform: `translate(${ux * 38}%, ${uy * 38}%) rotate(${ux * 14}deg) scale(1.08, .9)`, opacity: 1, offset: k(hit + 70), easing: 'cubic-bezier(.3,0,.9,.6)' },
      { transform: `translate(${ux * far}%, ${uy * far - 30}%) rotate(${spin}deg) scale(.9)`, opacity: 1 },
    ], { duration: T, fill: 'forwards' });
    setTimeout(() => o.el.remove(), T + 20);
    void c1; void r1;
  }
  /* a halo absorbed the strike: the attacker lunges, bounces off and goes home */
  function bounceFx(m, dragged) {
    const o = els.get(m.from), v = els.get(m.to);
    const [c0, r0] = cellPos(m.from), [c1, r1] = cellPos(m.to);
    const reach = Math.max(0.5, Math.hypot(c1 - c0, r1 - r0) - 0.62) / Math.hypot(c1 - c0, r1 - r0);
    if (o && !dragged) {
      const dx = (c1 - c0) * 100 * reach, dy = (r1 - r0) * 100 * reach;
      anim(o.el.firstElementChild, [{ transform: 'none' }, { transform: `translate(${dx}%, ${dy}%)`, offset: 0.42, easing: 'cubic-bezier(.2,1.6,.4,1)' },
        { transform: `translate(${dx * 0.35}%, ${dy * 0.35}%) rotate(${c1 > c0 ? -8 : 8}deg)`, offset: 0.7 }, { transform: 'none' }],
        { duration: 520, easing: 'cubic-bezier(.5,0,.7,1)' });
    }
    if (v) later(dragged ? 40 : 220, () => shake(v.el.firstElementChild));
    busyUntil = Math.max(busyUntil, Date.now() + 700);
  }

  /* the opponent's rule layer: Stockfish plays the moves, these rules play the cards */
  const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  function aiAction(adv) {
    const acts = G.acts, val = (sq) => VAL[adv.s.board[sq][1]] || 0;
    const shots = acts.filter((a) => a.ab === 'shoot' && !(ADV.unitAt(adv, a.target).st.halo > 1)).sort((a, b) => val(b.target) - val(a.target));
    if (shots[0] && val(shots[0].target) >= 3) return shots[0];
    const bigTake = G.legal.some((m) => m.captured && (VAL[m.captured[1]] || 0) >= 3);
    const cards = acts.filter((a) => a.type === 'card');
    if (cards.length && !bigTake && Math.random() < 0.4) return cards[Math.floor(Math.random() * cards.length)];
    const dead = adv.hand[adv.s.turn].find((k) => !cards.some((a) => a.card === k));
    if (dead && Math.random() < 0.2) return acts.find((a) => a.type === 'swap' && a.card === dead) || null;
    return null;
  }
  function advMove(g, m) {
    const legal = g.legal;
    if (!legal.length) return null;
    const same = m && legal.find((x) => x.from === m.from && x.to === m.to && x.promo === m.promo);
    if (same) return same;
    const caps = legal.filter((x) => x.captured).sort((a, b) => (VAL[b.captured[1]] || 0) - (VAL[a.captured[1]] || 0));
    return caps[0] || legal[Math.floor(Math.random() * legal.length)];
  }

  /* ---------- game flow ---------- */
  const canMove = () => G && !G.over && !G.thinking && live() && G.state.turn === G.player;
  const canTakeback = () => G && !G.over && G.takebacks > 0 && !G.justTookBack && moved();

  function newGame(color) {
    const s = Core.parseFen(V, V.startFen);
    const adv = ADV ? ADV.deal(ADV.create(V, V.startFen)) : null;
    if (adv && /[?&]try\b/.test(location.search)) { adv.hand.w = ['Archess', 'Unicorn', 'Fortress']; adv.hand.b = adv.hand.w.slice(); }   // test hand
    G = { state: s, keys: [adv ? ADV.key(adv) : Core.positionKey(V, s)], legal: adv ? ADV.legalMoves(adv) : Core.legalMoves(V, s), moves: [], snaps: [], view: 0,
          player: color, thinking: false, over: null, last: null, takebacks: 3, justTookBack: false, combos: null,
          token: 0, fresh: false, bannerOff: false, adv, acts: [] };
    pick = null;
    advActs();
    $('banner').hidden = true;
    lastScore = null;
    lastShown = null;
    clearCrits();
    clearEnd();
    endReviewHint();
    flipped = color === 'b';
    selected = -1;
    aimSq = -1;
    Opponent.newGame('classic');
    render(null, false);
    if (s.turn !== G.player) engineMove();
  }

  // combo, per side: every own capture raises your level; quiet moves just pause it.
  // It breaks only when the opponent captures twice without you capturing in between.
  function bumpCombo(me, took) {
    const was = G.combos || { w: 0, b: 0, hit: { w: 0, b: 0 } };
    const cb = { w: was.w, b: was.b, hit: { w: was.hit.w, b: was.hit.b } };
    if (took) {
      const foe = me === 'w' ? 'b' : 'w';
      cb[me] += 1; cb.hit[me] = 0;
      cb.hit[foe] += 1;
      if (cb.hit[foe] >= 2) cb[foe] = 0;
    }
    return (G.combos = cb);
  }
  // after any move or action: the new position becomes live
  function settle(next, m) {
    if (ADV) { G.adv = next; G.state = next.s; G.legal = ADV.legalMoves(next); }
    else { G.state = next; G.legal = Core.legalMoves(V, next); }
    G.keys.push(ADV ? ADV.key(G.adv) : Core.positionKey(V, G.state));   // advanced: classes, statuses and hands count too
    G.last = m;
    G.view = G.moves.length; // a new move always brings you back to the live board
    G.fresh = true;
    selected = -1;
    aimSq = -1;
    pick = null;
    G.over = ADV ? ADV.outcome(G.adv, G.keys) : Core.outcome(V, G.state, G.keys);
    advActs();
  }

  function commit(m, dragged) {
    const wasLive = live();
    const san = Core.toSan(V, G.state, m, G.legal);
    G.snaps.push({ state: G.state, keys: G.keys.length, last: G.last, adv: G.adv });
    const next = ADV ? ADV.applyMove(G.adv, m) : Core.makeMove(V, G.state, m);
    const bounced = !!(ADV && next.bounce);          // a halo took the strike: nothing was captured
    const took = !!m.captured && !bounced;
    const cb = bumpCombo(m.piece[0], took);
    // revenge: taking the piece that just captured one of yours
    const prev = G.moves[G.moves.length - 1];
    const revenge = !!(took && prev && prev.captured && prev.m && prev.color !== m.piece[0] && (m.capSq != null ? m.capSq : m.to) === prev.m.to);
    G.moves.push({ san: bounced ? san.replace('x', '⤺') : san, color: m.piece[0], captured: took, m: bounced ? null : m, level: took ? cb[m.piece[0]] : 0, combos: cb, revenge });
    if (m.piece[0] === G.player) G.justTookBack = false;
    settle(next, m);
    render(wasLive && !bounced ? m : null, dragged);
    if (bounced && wasLive) bounceFx(m, dragged);
    if (!G.over && G.state.turn !== G.player) engineMove();
  }

  /* one step back = your last move (and the reply to it). 3 per game, never twice in a row. */
  function takeback() {
    if (!canTakeback()) return;
    let i = G.moves.length - 1;
    while (i >= 0 && G.moves[i].color !== G.player) i--;
    if (i < 0) return;
    const snap = G.snaps[i];
    G.token++;
    Opponent.cancel();
    G.thinking = false;
    G.state = snap.state;
    G.keys.length = snap.keys;
    G.last = snap.last;
    G.moves.length = i;
    G.snaps.length = i;
    G.view = i;
    G.combos = i ? G.moves[i - 1].combos : null;
    rewind();
    G.adv = snap.adv;
    G.legal = ADV ? ADV.legalMoves(G.adv) : Core.legalMoves(V, G.state);
    pick = null;
    advActs();
    G.takebacks--;
    G.justTookBack = true;
    selected = -1;
    aimSq = -1;
    render(null, false);
    takebackBanner();
  }

  function engineMove() {
    const g = G, tok = g.token;
    const ok = () => G === g && g.token === tok && !g.over;
    g.thinking = true;
    renderBar();
    renderSquares();
    const t0 = Date.now();
    setTimeout(() => {
      if (!ok()) return;
      const act = ADV ? aiAction(g.adv) : null;      // a card or an ability, when the rule layer wants one
      const go = act ? Promise.resolve(null) : Opponent.choose(V, g.state, elo, g.keys, 'classic');
      go.then((m) => {
        setTimeout(() => {
          if (!ok()) return;
          g.thinking = false;
          if (act) return commitAct(act);
          if (ADV) m = advMove(g, m);                  // Stockfish doesn't know the classes: keep only legal ideas
          if (m) commit(m, false); else renderBar();
        }, Math.max(0, 300 - (Date.now() - t0), busyUntil - Date.now()));
      });
    }, MS + 320);
  }

  /* ---------- input ---------- */
  function tryMove(from, to, dragged) {
    const c = G.legal.filter((m) => m.from === from && m.to === to);
    if (!c.length) return false;
    if (c.length > 1 && c[0].promo) showPromo(c, dragged); else commit(c[0], dragged);
    return true;
  }

  function showPromo(cands, dragged) {
    const box = $('promoChoices');
    box.innerHTML = '';
    for (const m of cands) {
      const b = document.createElement('button');
      b.title = V.pieces[m.promo].name;
      b.innerHTML = pieceImg(m.piece[0] + m.promo);
      b.onclick = (e) => { e.stopPropagation(); $('promo').hidden = true; commit(m, dragged); };
      box.appendChild(b);
    }
    $('promo').hidden = false;
  }
  $('promo').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('promo').addEventListener('click', () => {
    $('promo').hidden = true;
    selected = -1;
    aimSq = -1;
    for (const [sq, o] of els) place(o.el, sq);
    renderSquares();
  });

  function dragTo(cx, cy) {
    const r = layerEl.getBoundingClientRect();
    const w = r.width / V.width, h = r.height / V.height;
    drag.el.style.transform = `translate(${cx - r.left - w / 2}px, ${cy - r.top - h * 0.55}px)`;
  }

  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.banner, .promo, .abil, .inspect, .grave, .foehand')) return;
    if (G && !live()) { goTo(G.moves.length); return; } // tapping the board while browsing returns to now
    if (!canMove()) return;
    const sq = sqAt(e.clientX, e.clientY);
    if (pick && pick.kind === 'card') { pickAt(sq); return; }   // a card is waiting for its piece
    if (pick && sq !== selected) {                               // an open ability: a target fires it, anything else closes it
      if (abilityAt(sq)) return;
      selected = -1;
    }
    if (sq < 0) { refresh(); return; }
    if (pick && sq === selected) { cycleAbility(sq); return; }
    if (selected >= 0 && sq !== selected && tryMove(selected, sq, false)) return;
    const p = G.state.board[sq];
    inspectSq = -1;
    if (p && p[0] === G.player) {
      const toggle = selected === sq;
      selected = sq;
      aimSq = -1;
      renderSquares();
      renderInspect();
      drag = { from: sq, el: els.get(sq).el, sx: e.clientX, sy: e.clientY, active: false, toggle };
      wrap.setPointerCapture(e.pointerId);
      e.preventDefault();
    } else {
      // an opponent's piece you can't take (or nothing selected) shakes its head; a classed one shows its card
      if (p && p[0] !== G.player && els.get(sq)) shake(els.get(sq).el.firstElementChild);
      if (ADV) { const u = ADV.unitAt(G.adv, sq); inspectSq = u && u.c !== G.player ? sq : -1; }
      selected = -1;
      aimSq = -1;
      renderSquares();
      renderInspect();
    }
  });

  function shake(pc) {
    // pivots at its base, so the head does the "no"
    pc.style.transformOrigin = '50% 87%';
    const a = anim(pc, [
      { transform: 'none' },
      { transform: 'rotate(-5deg)', offset: 0.18 },
      { transform: 'rotate(4deg)', offset: 0.42 },
      { transform: 'rotate(-2.5deg)', offset: 0.66 },
      { transform: 'rotate(1deg)', offset: 0.85 },
      { transform: 'none' },
    ], { duration: 380, easing: 'ease-in-out' });
    if (a) a.onfinish = () => { pc.style.transformOrigin = ''; };
  }

  function setHover(sq) {
    if (sq !== hoverSq) { hoverSq = sq; renderSquares(); }
  }

  wrap.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (canMove()) { const sq = sqAt(e.clientX, e.clientY); setAim(sq); setHover(sq); }
      return;
    }
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      drag.active = true;
      drag.el.classList.add('dragging');
    }
    dragTo(e.clientX, e.clientY);
    setAim(sqAt(e.clientX, e.clientY));
  });
  wrap.addEventListener('pointerleave', () => { if (!drag) { setAim(-1); setHover(-1); } });

  function endDrag(e, cancel) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.active) {
      d.el.classList.remove('dragging');
      const to = cancel ? -1 : sqAt(e.clientX, e.clientY);
      if (to >= 0 && to !== d.from && tryMove(d.from, to, true)) return;
      place(d.el, d.from); // glide back
      aimSq = -1;
      renderSquares();
    } else if (d.toggle) {
      if (cycleAbility(d.from)) return;                 // a classed piece: the 2nd tap opens its ability
      selected = -1;
      aimSq = -1;
      renderSquares();
      renderInspect();
    }
  }
  wrap.addEventListener('pointerup', (e) => endDrag(e, false));
  wrap.addEventListener('pointercancel', (e) => endDrag(e, true));

  /* ---------- controls ---------- */
  $('actionBtn').addEventListener('click', () => {
    if (G.over) return newGame(G.player);
    if (!moved()) return newGame(G.player === 'w' ? 'b' : 'w');
    if (G.thinking) return;
    G.over = { result: G.player === 'w' ? '0-1' : '1-0', reason: 'resignation' };
    G.view = G.moves.length;
    selected = -1;
    render(null, false);
  });
  $('undoBtn').addEventListener('click', takeback);
  $('bannerGo').addEventListener('click', () => newGame(G.player));
  $('bannerReview').addEventListener('click', () => { G.bannerOff = true; renderBanner(); startReview(); });

  $('moves').addEventListener('click', (e) => {
    const m = e.target.closest('.m');
    if (m) goTo(+m.dataset.i + 1);
  });
  document.querySelector('.nav').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.nav;
    endReviewHint();
    goTo(k === 'first' ? 0 : k === 'prev' ? G.view - 1 : k === 'next' ? G.view + 1 : G.moves.length);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input')) return;
    const k = { ArrowLeft: G.view - 1, ArrowRight: G.view + 1, ArrowUp: 0, Home: 0, ArrowDown: G.moves.length, End: G.moves.length }[e.key];
    if (k === undefined) return;
    e.preventDefault();
    endReviewHint();
    goTo(k);
  });

  /* ---------- settings menu ---------- */
  const menu = $('menu'), menuBtn = $('menuBtn');
  const openMenu = (o) => { menu.hidden = !o; menuBtn.setAttribute('aria-expanded', o); };
  menuBtn.addEventListener('click', (e) => { e.stopPropagation(); openMenu(menu.hidden); });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) openMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openMenu(false); });

  function renderMenu() {
    document.querySelectorAll('#themeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === root.dataset.theme));
    const r = $('elo');
    r.value = elo;
    r.style.setProperty('--p', ((elo - 100) / 2900) * 100 + '%');
    $('eloOut').textContent = elo;
    $('engineNote').textContent = 'Engine: ' + Opponent.label('classic');
  }
  $('themeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    root.dataset.theme = b.dataset.theme;
    store.set('theme', b.dataset.theme);
    document.querySelector('meta[name="theme-color"]').content = b.dataset.theme === 'dark' ? '#000000' : '#f5f5f7';
    renderMenu();
  });
  $('elo').addEventListener('input', (e) => { elo = +e.target.value; store.set('elo', elo); renderMenu(); });
  Opponent.subscribe(renderMenu);

  // where the card details sit: right of the board (over the move list) or left of it; stored per device
  const sideSeg = $('sideSeg');
  const setSide = (s) => { root.dataset.details = s; document.querySelectorAll('#sideSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.side === s)); };
  setSide(store.get('details') || 'right');
  if (sideSeg) sideSeg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setSide(b.dataset.side); store.set('details', b.dataset.side); } });

  // credits: a small info button, bottom right
  const infoBtn = $('infoBtn'), infoPanel = $('infoPanel');
  const openInfo = (on) => { infoPanel.hidden = !on; infoBtn.setAttribute('aria-expanded', on); };
  infoBtn.addEventListener('click', (e) => { e.stopPropagation(); openInfo(infoPanel.hidden); });
  document.addEventListener('click', (e) => { if (!infoPanel.hidden && !infoPanel.contains(e.target)) openInfo(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openInfo(false); });

  renderMenu();

  /* ---------- demo mode: preview.html loads ?demo=win|loss|resign|draw|capture|last ---------- */
  const DEMO = new URLSearchParams(location.search).get('demo');
  if (!DEMO) { newGame('w'); return; }
  root.dataset.demo = DEMO;
  const theme = new URLSearchParams(location.search).get('theme');
  if (theme) root.dataset.theme = theme;
  Opponent.choose = () => new Promise(() => {}); // the computer stays silent in demos
  function play(sans) {
    for (const san of sans) {
      const m = G.legal.find((x) => Core.toSan(V, G.state, x, G.legal).replace(/[+#]/g, '') === san);
      if (!m) { console.warn('demo: no move', san); return; }
      G.thinking = false;
      commit(m, false);
    }
    G.thinking = false;
    renderBar();
  }
  const pickSq = (name) => () => { selected = Core.parseSq(V, name); renderSquares(); };
  const RUN = "7k/8/8/8/Rpnpbpn1/6p1/4qpr1/K7 w - - 0 1";
  const EATS = ["Rxb4", "Rxc4", "Rxd4", "Rxe4", "Rxf4", "Rxg4", "Rxg3", "Rxg2", "Rxf2", "Rxe2"];
  const chain = (n) => EATS.slice(0, n).flatMap((san, i) => (i < n - 1 ? [[san, 600 + i * 150], [i % 2 ? "Kh8" : "Kh7", 900]] : [[san, 0]]));
  const SCRIPTS = {
    win: { color: 'w', moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7'] },
    loss: { color: 'w', moves: ['f3', 'e5', 'g4', 'Qh4'] },
    review: { color: 'w', moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7'], at: [[2600, () => $('bannerReview').click()]] },
    draw: { color: 'w', moves: ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'] },
    resign: { color: 'w', moves: ['d4', 'd5', 'c4', 'e6'], then: () => $('actionBtn').click() },
    last: { color: 'w', moves: ['e4', 'c5', 'Nf3'], tail: ['d6'] },
    capture: { color: 'w', moves: ['e4', 'd5'], tail: ['exd5'], loop: 2600 },
    glide: { color: 'w', moves: [], steps: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], loop: 5200 },
    hints: { color: 'w', moves: ['e4', 'd5', 'Nc3', 'Nf6'], then: pickSq('e4') },
    hintsb: { color: 'b', moves: ['e4', 'd5', 'Nc3'], then: pickSq('d5') },
    ep: { color: 'w', moves: ['e4', 'a6', 'e5', 'd5'], then: pickSq('e5') },
    // one rook eats its way along: ten captures in a row, the black king only shuffles (so the combo pauses, never breaks)
    combo: { color: "w", fen: RUN, moves: [], steps: chain(4), loop: 13500 },
    menace: { color: "w", fen: RUN, moves: [], steps: chain(10), loop: 31000 },
    rewind: { color: "w", fen: RUN, moves: [], steps: chain(3), at: [[4500, () => $("undoBtn").click()]], loop: 8000 },
  };
  const hint = new URLSearchParams(location.search).get('hint');
  if (hint) root.dataset.hint = hint;
  const S = SCRIPTS[DEMO] || SCRIPTS.capture;
  function run() {
    newGame(S.color);
    if (S.fen) {                                   // demo from a set position
      G.state = Core.parseFen(V, S.fen); G.keys = [Core.positionKey(V, G.state)]; G.legal = Core.legalMoves(V, G.state);
      render(null, false);
    }
    play(S.moves);
    if (S.then) setTimeout(S.then, 300);
    if (S.tail) setTimeout(() => play(S.tail), 700);
    if (S.at) S.at.forEach(([ms, fn]) => setTimeout(fn, ms));
    if (S.steps) {                                 // a step is a move, or [move, pause after it]
      let t = 500;
      S.steps.forEach((s) => { const [san, d] = Array.isArray(s) ? s : [s, S.gap || 720]; setTimeout(() => play([san]), t); t += d; });
    }
  }
  run();
  if (S.loop) setInterval(run, S.loop);
  wrap.addEventListener('click', () => { if (!S.loop) run(); });
})();
