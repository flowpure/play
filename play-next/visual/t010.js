/* PLAY Next: non-destructive T010 image gate.
   If the approved asset is missing or has the wrong geometry, the original UI stays intact. */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  // Public safety gate: artwork never activates until explicitly previewed.
  // The development branch can use the skin automatically for evaluation.
  if (params.has('classic') || params.get('skin') !== 't010') return;
  const wrap = document.getElementById('wrap');
  const board = document.getElementById('board');
  if (!wrap || !board) return;
  const img = new Image();
  img.className = 'play-t010-art';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.onload = () => {
    if (img.naturalWidth !== 557 || img.naturalHeight !== 557) {
      console.warn('PLAY Next: unexpected T010 arena dimensions; classic display kept.');
      return;
    }
    wrap.insertBefore(img, wrap.firstChild);
    document.documentElement.classList.add('play-t010');
    console.info('PLAY Next: T010 arena aligned at x=84, y=89; 48px x 8 squares.');
  };
  img.onerror = () => console.info('PLAY Next: T010 asset not yet installed; existing design preserved.');
  img.src = 'assets/arena/t010-aligned.png';
})();
