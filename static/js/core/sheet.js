/*
 * One native <dialog> for every form that opens on demand: a bottom sheet on phones, a centred panel on wide screens.
 * The browser gives us focus trapping, Escape and focus restore for free.
 */
(function () {
  'use strict';

  window.dppCloseSheet = () => document.querySelector('#dppSheet')?.close();

  window.dppSheet = function (title, html) {
    window.dppCloseSheet();
    const d = document.createElement('dialog');
    d.id = 'dppSheet'; d.className = 'sheet'; d.setAttribute('aria-labelledby', 'sheetTitle');
    d.innerHTML = `<header><h2 id="sheetTitle" tabindex="-1" autofocus>${esc(title)}</h2><button type="button" class="icon-btn" aria-label="Cerrar" onclick="dppCloseSheet()">×</button></header><div class="sheet-body">${html}</div>`;
    const t = document.querySelector('#toast');
    // Only read-only sheets close when tapping outside: a form must not lose what was typed.
    d.addEventListener('click', (ev) => { if (ev.target === d && !d.querySelector('input, select, textarea')) d.close(); });
    let tap = null;
    d.addEventListener('click', (ev) => { tap = ev.detail ? [ev.clientX, ev.clientY] : null; }, true);
    d.addEventListener('close', () => {
      if (t && d.contains(t)) document.body.appendChild(t); // a sheet that replaces this one may have it already
      d.remove();
      // The second tap of a double tap on "Guardar" must not land on what was under the sheet.
      const stop = (ev) => { if (tap && Math.hypot(ev.clientX - tap[0], ev.clientY - tap[1]) < 40) { ev.preventDefault(); ev.stopPropagation(); } };
      document.addEventListener('click', stop, true);
      setTimeout(() => document.removeEventListener('click', stop, true), 350);
    });
    document.body.appendChild(d);
    linkFieldLabels();
    d.showModal();
    if (t) d.appendChild(t); // the top layer would hide messages left in <body>
    return d;
  };
})();
