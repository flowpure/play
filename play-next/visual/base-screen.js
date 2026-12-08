/* PLAY · AFTER AGE / BASE SCREEN V1
   DOM composition only. Never duplicates card state or edits chess logic.
   Original Advanced card inspector stays the same DOM node and render target. */
(() => {
  'use strict';
  const root = document.documentElement;
  const dock = document.getElementById('playInspectorDock');
  const wrap = document.getElementById('wrap');
  if (!root.classList.contains('play-base') || !dock || !wrap) return;

  // One visual environment while we develop the After Age art direction.
  // Gameplay preferences, opponent difficulty and original engines remain.
  root.dataset.theme = 'dark';

  // app.js already initialized before this file runs. Moving the original
  // inspector retains its event listeners and the renderInspect() reference.
  const inspector = wrap.querySelector(':scope > .inspect');
  if (inspector) {
    dock.appendChild(inspector);
    inspector.setAttribute('aria-label', 'Selected unit and relic details');
  }

  // Old 'card details left/right' setting is obsolete: the dedicated
  // terminal dock is now the only location for that existing inspector.
  root.removeAttribute('data-details');

  // Record this as a visual shell, not a second renderer.
  root.dataset.playShell = 'v1';
})();
