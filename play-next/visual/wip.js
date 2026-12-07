/* PLAY Next · friendly early-access notice, on EVERY page visit.
   No localStorage/sessionStorage/cookies. Dismissed only with the Okay button. */
(() => {
  'use strict';
  function mountNotice() {
    if (document.getElementById('play-wip-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'play-wip-dialog';
    dialog.className = 'play-wip';
    dialog.setAttribute('aria-labelledby', 'play-wip-title');
    dialog.setAttribute('aria-describedby', 'play-wip-description');

    const title = document.createElement('h2');
    title.id = 'play-wip-title';
    title.className = 'play-wip__title';
    title.textContent = 'You found a secret corner of PLAY!';

    const description = document.createElement('p');
    description.id = 'play-wip-description';
    description.className = 'play-wip__body';
    description.textContent = "This is an early work-in-progress version. Some features and visuals are still taking shape. You're welcome to explore!";

    const okay = document.createElement('button');
    okay.type = 'button';
    okay.className = 'play-wip__ok';
    okay.textContent = 'Okay';
    okay.addEventListener('click', () => dialog.close());

    dialog.append(title, description, okay);
    dialog.addEventListener('cancel', e => e.preventDefault()); // Only Okay closes it.
    document.body.appendChild(dialog);

    const show = () => {
      if (!dialog.open) dialog.showModal();
      okay.focus();
    };
    show();
    // Returning from browser back/forward cache counts as a fresh visit.
    window.addEventListener('pageshow', event => {
      if (event.persisted) show();
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountNotice, { once: true });
  } else mountNotice();
})();
