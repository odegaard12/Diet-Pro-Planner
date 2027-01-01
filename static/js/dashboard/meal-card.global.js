/**
 * v0.0.15 meal card renderer bridge.
 *
 * This file is intentionally classic JS, not ESM, because legacy static/app.js
 * is still loaded as a classic script. Keep this file small and focused.
 */
(function () {
  'use strict';

  function fmtNumber(value, maximumFractionDigits) {
    return Number(value || 0).toLocaleString('es-ES', {
      maximumFractionDigits: maximumFractionDigits ?? 1,
    });
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function itemName(item) {
    return item.food_name || item.name || '';
  }

  function itemSummary(items) {
    const list = Array.isArray(items) ? items : [];
    const shown = list.slice(0, 3).map((item) => {
      const name = itemName(item);
      return escapeHtml(name) + (/\(a ojo\)$/.test(name) ? '' : ` ${fmtNumber(item.grams)}\u00a0g`);
    });
    const extra = list.length > 3 ? ` y ${list.length - 3} más` : '';
    return shown.join('\u00a0· ') + extra;
  }

  window.DPPDashboardMealCard = {
    itemSummary,
  };
})();
