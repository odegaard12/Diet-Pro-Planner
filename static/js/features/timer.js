/* Temporizadores de cocina (v0.8.0): funcionan sin conexión, sobreviven a recargar la página y avisan con sonido y vibración. */
(function () {
  'use strict';
  const KEY = 'dppTimers';
  let timers = [];
  let tick = null;
  let audio = null;

  const load = () => { try { timers = JSON.parse(localStorage.getItem(KEY) || '[]').filter((t) => t && t.end && t.label && t.end > Date.now() - 600000); } catch (e) { timers = []; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(timers)); } catch (e) { /* sin almacenamiento */ } };
  const esc2 = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function bar() {
    let el = document.getElementById('dppTimers');
    if (!el) { el = document.createElement('div'); el.id = 'dppTimers'; el.className = 'timers'; el.setAttribute('role', 'timer'); el.setAttribute('aria-live', 'off'); document.body.appendChild(el); }
    return el;
  }

  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((d) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.2, audio.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.3);
        o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.3);
      });
    } catch (e) { /* sin audio */ }
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
  }

  function draw() {
    const now = Date.now();
    const done = timers.filter((t) => t.end <= now && !t.rang);
    done.forEach((t) => { t.rang = true; beep(); if (typeof toast === 'function') toast(`¡Listo! ${t.label}`); });
    if (done.length) save();
    const el = bar();
    el.innerHTML = timers.map((t, i) => {
      const left = t.end - now;
      return `<div class="timer ${left <= 0 ? 'done' : ''}"><span>${esc2(t.label)}</span><b>${left <= 0 ? '¡Listo!' : clock(left)}</b><button type="button" aria-label="Quitar temporizador" onclick="dppStopTimer(${i})">${left <= 0 ? 'Vale' : 'Parar'}</button></div>`;
    }).join('');
    el.hidden = !timers.length;
    if (!timers.length && tick) { clearInterval(tick); tick = null; }
  }

  window.dppStartTimer = function (minutes, label) {
    const m = Number(minutes);
    if (!(m > 0 && m <= 240)) return;
    // El audio se activa con el gesto del usuario (los móviles lo exigen).
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.resume) audio.resume(); } catch (e) { /* sin audio */ }
    timers.push({label: String(label || 'Temporizador').slice(0, 60), end: Date.now() + m * 60000, rang: false});
    save(); draw();
    if (!tick) tick = setInterval(draw, 1000);
  };
  window.dppStopTimer = function (i) { timers.splice(Number(i), 1); save(); draw(); };

  load();
  if (timers.length) { document.addEventListener('DOMContentLoaded', () => { draw(); tick = tick || setInterval(draw, 1000); }); }
})();
