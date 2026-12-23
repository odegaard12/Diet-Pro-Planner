/* The app beside the text is the real demo: each part of the page takes it to the matching screen. Without script or on a phone, pictures do the job. */
(() => {
  'use strict';
  const reveal = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e, i) => {
    e.target.style.transitionDelay = `${i * 70}ms`; e.target.classList.add('dentro'); reveal.unobserve(e.target);
  }), {rootMargin: '0px 0px -8% 0px'});
  document.querySelectorAll('[data-entra]').forEach((el) => reveal.observe(el));

  document.querySelector('#copiar').addEventListener('click', async () => {
    const said = document.querySelector('#copiado');
    try { await navigator.clipboard.writeText(document.querySelector('pre').innerText); said.textContent = 'Copiadas'; } catch (e) { said.textContent = 'Selecciónalas y cópialas a mano'; }
  });

  if (!matchMedia('(min-width: 960px)').matches) return;
  const link = document.querySelector('.app'), box = document.createElement('div'), frame = document.createElement('iframe');
  box.className = 'app'; box.append(...link.childNodes); link.replaceWith(box); // from here on it is the app, not a link to it
  let wanted = 'hoy', typing = 0;
  const tab = (w, name) => [...w.document.querySelectorAll('#view button')].find((b) => b.textContent.trim() === name)?.click();
  const SCREENS = {
    hoy: (w) => w.go('home'), peso: (w) => w.go('progress'), deporte: (w) => w.go('sport'), despensa: (w) => w.go('pantry'),
    cena: (w) => { w.go('plan'); tab(w, 'Semana'); }, compra: (w) => { w.go('plan'); tab(w, 'Compra'); },
    comida: (w) => { w.go('register'); write(w, 'pollo 150'); },
  };
  function write(w, text) {
    const input = w.document.querySelector('#foodSearch');
    if (!input) return;
    let n = 0;
    typing = setInterval(() => { input.value = text.slice(0, ++n); input.dispatchEvent(new w.Event('input', {bubbles: true})); if (n >= text.length) clearInterval(typing); }, 110);
  }
  function show(name) {
    wanted = name;
    const w = frame.contentWindow, had = document.activeElement;
    if (!box.classList.contains('lista')) return;
    clearInterval(typing);
    try { w.dppCloseSheet?.(); SCREENS[name](w); w.scrollTo(0, 0); } catch (e) { /* the demo is still loading */ }
    if (document.activeElement === frame && had !== frame) { frame.blur(); had?.focus?.({preventScroll: true}); } // the keyboard stays in the page
  }
  frame.title = 'Diet Pro Planner, demo con datos inventados';
  frame.addEventListener('load', () => {
    const wait = setInterval(() => { if (!frame.contentDocument.querySelector('.balance-big')) return; clearInterval(wait); box.classList.add('lista'); show(wanted); }, 100);
    setTimeout(() => clearInterval(wait), 20000);
  });
  const start = () => { frame.src = 'demo/'; box.append(frame); };
  if (document.readyState === 'complete') start(); else addEventListener('load', start);

  const follow = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting && e.target.dataset.pantalla !== wanted && !frame.matches(':hover')) show(e.target.dataset.pantalla);
  }), {rootMargin: '-45% 0px -45% 0px'});
  document.querySelectorAll('[data-pantalla]').forEach((el) => follow.observe(el));
  document.querySelector('[data-ver]').addEventListener('click', (ev) => show(ev.currentTarget.dataset.ver));
})();
