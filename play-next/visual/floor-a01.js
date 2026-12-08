/* A01: exact 384 x 384 tiled floor, no engine state changes. */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.has('classic') || params.get('skin') === 'classic') return;
  const geometry = window.PlayNextGeometry;
  const wrap = document.getElementById('wrap');
  const board = document.getElementById('board');
  if (!geometry || !wrap || !board) return;
  const img = new Image();
  img.className = 'play-floor-a01';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.addEventListener('load', () => {
    if (img.naturalWidth !== geometry.grid.boardPixels || img.naturalHeight !== geometry.grid.boardPixels) {
      console.warn('After Age: invalid A01 dimensions; keeping fallback.');
      return;
    }
    wrap.insertBefore(img, wrap.firstChild);
    document.documentElement.classList.add('play-a01');
    document.dispatchEvent(new CustomEvent('play:arena-ready', {detail:{nativeBoard:384,nativeArena:384,x:0,y:0}}));
  });
  img.addEventListener('error', () => console.warn('After Age: A01 asset unavailable; keeping fallback.'));
  img.src = 'assets/arena/a01/board.png';
})();
