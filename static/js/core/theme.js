/* Colours on this device: dark (the usual), light, or whatever the device uses. Runs in <head>, before anything is painted. */
(() => {
  'use strict';
  const KEY = 'tema', system = matchMedia('(prefers-color-scheme: light)');
  let choice = 'dark';
  try { choice = localStorage.getItem(KEY) || choice; } catch (e) { /* storage blocked: dark */ }
  const paint = () => {
    const light = choice === 'light' || (choice === 'auto' && system.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#ffffff' : '#0d1117');
  };
  system.addEventListener('change', paint);
  window.dppTheme = (next) => {
    if (next) { choice = next; try { localStorage.setItem(KEY, next); } catch (e) { /* lasts until the page closes */ } paint(); }
    return choice;
  };
  paint();
})();
