/* AFTER AGE · Asset 01: fit the exact 200x300 raster at an integer number of
   device pixels per source pixel, when space permits. Never change game state. */
(() => {
  'use strict';
  const shell = document.getElementById('playRelicSurface');
  const sidebar = shell && shell.parentElement;
  if (!shell || !sidebar) return;
  function fit() {
    const width = sidebar.clientWidth;
    if (!width) return;
    const mobile = matchMedia('(max-width: 800px)').matches;
    const height = mobile ? Math.max(450, Math.min(750, width * 1.5)) : Math.max(1, sidebar.clientHeight);
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const available = Math.min(width / 200, height / 300);
    const step = Math.floor(available * dpr + 1e-6) / dpr;
    // Tiny windows retain legibility instead of forcing an unusable 200px panel.
    const scale = step >= 1.5 ? step : available;
    shell.style.width = (200 * scale) + 'px';
    shell.style.height = (300 * scale) + 'px';
    shell.dataset.pixelScale = String(scale * dpr);
    shell.dataset.integerPixels = String(Math.abs(scale * dpr - Math.round(scale * dpr)) < 1e-6);
  }
  function sync() {
    const overview = document.getElementById('playDefaultOverview');
    shell.classList.toggle('is-detail', !!overview && overview.hidden);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(sidebar);
  window.addEventListener('resize', fit, {passive:true});
  const overview = document.getElementById('playDefaultOverview');
  if (overview) new MutationObserver(sync).observe(overview, {attributes:true,attributeFilter:['hidden']});
  fit(); sync();
})();
