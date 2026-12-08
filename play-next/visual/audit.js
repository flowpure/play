/* PLAY Next · opt-in, non-invasive visual diagnostics.
 * Usage: ?audit=1. Never changes gameplay or board hit targets.
 */
(() => {
  'use strict';
  if (!new URLSearchParams(location.search).has('audit')) return;
  const g = window.PlayNextGeometry;
  const board = document.getElementById('board');
  const wrap = document.getElementById('wrap');
  const pieces = document.getElementById('pieces');
  if (!g || !board || !wrap || !pieces) return;
  const tol = 0.75;
  const close = (a, b) => Math.abs(a - b) <= tol;

  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'absolute', inset: '0', zIndex: '12',
    pointerEvents: 'none', outline: '1px solid #ffda47',
    backgroundImage: 'linear-gradient(90deg, rgba(255,218,71,.75) 1px, transparent 1px), linear-gradient(rgba(255,218,71,.75) 1px, transparent 1px)',
    backgroundSize: '12.5% 12.5%', backgroundPosition: '0 0'
  });
  wrap.appendChild(overlay);
  const panel = document.createElement('div');
  panel.setAttribute('role', 'status');
  Object.assign(panel.style, {
    position: 'fixed', bottom: '12px', right: '12px', maxWidth: 'min(320px, 90vw)',
    zIndex: '1000', padding: '12px', font: '12px/1.5 ui-monospace, monospace',
    background: '#171311', color: '#f5ead5', border: '2px solid #d5a96c',
    whiteSpace: 'pre-wrap', pointerEvents: 'auto', boxShadow: '0 4px 20px #0008'
  });
  document.body.appendChild(panel);
  const run = () => {
    const rect = board.getBoundingClientRect(), pr = pieces.getBoundingClientRect();
    const expected = g.arenaRect(rect), art = wrap.querySelector('.play-t010-art');
    const ar = art && art.getBoundingClientRect();
    const cases = [
      ['Advanced engine', !!(window.Chess && window.Chess.Adv && document.documentElement.classList.contains('adv'))],
      ['64 logical cells', board.querySelectorAll(':scope > .sq').length === 64],
      ['figures / board aligned', close(rect.left, pr.left) && close(rect.top, pr.top) && close(rect.width, pr.width) && close(rect.height, pr.height)],
      ['T010 image present', !!art && art.naturalWidth === 557 && art.naturalHeight === 557],
      ['legacy tile SVG hidden', !!board.querySelector(':scope > svg.tiles') && getComputedStyle(board.querySelector(':scope > svg.tiles')).display === 'none'],
      ['legacy graffiti hidden', !!wrap.querySelector(':scope > .marks') && getComputedStyle(wrap.querySelector(':scope > .marks')).display === 'none'],
      ['T010 x', !!ar && close(ar.left, expected.left)],
      ['T010 y', !!ar && close(ar.top, expected.top)],
      ['T010 width', !!ar && close(ar.width, expected.width)],
      ['T010 height', !!ar && close(ar.height, expected.height)],
      ['top-left logical corner', g.cellFromPoint(rect.left + rect.width / 16, rect.top + rect.height / 16, rect, false)?.file === 0],
      ['flipped logical corner', g.cellFromPoint(rect.left + rect.width / 16, rect.top + rect.height / 16, rect, true)?.file === 7]
    ];
    const passed = cases.filter(([_, ok]) => ok).length;
    panel.textContent = 'PLAY NEXT · T010 AUDIT\n' +
      cases.map(([name, ok]) => (ok ? '✓ ' : '✗ ') + name).join('\n') +
      '\n' + passed + '/' + cases.length +
      ' · Board ' + Math.round(rect.width) + '×' + Math.round(rect.height) + 'px' +
      '\nTest both orientations in the normal game.';
    return { passed, count: cases.length, checks: cases };
  };
  window.PlayNextAudit = Object.freeze({ run });
  document.addEventListener('play:arena-ready', run);
  window.addEventListener('resize', run);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(run).observe(board);
  run();
})();
