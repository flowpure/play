/* PLAY Next · non-destructive T010 arena adapter.
 * Keeps all inputs, figures and game effects in the original application.
 * Falls back to the existing board if the exact approved asset is unavailable.
 */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.has('classic') || params.get('skin') === 'classic') return;
  const geometry = window.PlayNextGeometry;
  const wrap = document.getElementById('wrap');
  const board = document.getElementById('board');
  if (!geometry || !wrap || !board) {
    console.warn('PLAY Next: missing geometry or board; keeping original view.');
    return;
  }
  const { grid } = geometry;
  const img = new Image();
  img.className = 'play-t010-art';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.addEventListener('load', () => {
    if (img.naturalWidth !== grid.arenaPixels || img.naturalHeight !== grid.arenaPixels) {
      console.warn('PLAY Next: unexpected arena dimensions; keeping original view.');
      return;
    }
    const percent = px => (px / grid.boardPixels * 100).toFixed(8) + '%';
    wrap.style.setProperty('--play-arena-left', percent(-grid.boardX));
    wrap.style.setProperty('--play-arena-top', percent(-grid.boardY));
    wrap.style.setProperty('--play-arena-size', percent(grid.arenaPixels));
    wrap.insertBefore(img, wrap.firstChild);
    document.documentElement.classList.add('play-t010');
    document.dispatchEvent(new CustomEvent('play:arena-ready', { detail: {
      nativeBoard: grid.boardPixels, nativeArena: grid.arenaPixels,
      x: grid.boardX, y: grid.boardY
    } }));
  });
  img.addEventListener('error', () => {
    console.warn('PLAY Next: approved T010 image unavailable; original view preserved.');
  });
  img.src = 'assets/arena/t010-aligned.png';
})();
