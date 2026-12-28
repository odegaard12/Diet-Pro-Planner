/* Facts shown for each recipe (v0.8.1): time, difficulty, how much is at home, and a "sana" verdict with visible rules. */
(function () {
  'use strict';

  /* Rules per serving. Rough guide of this app, not medical advice; every failed rule is listed on the recipe. */
  const RULES = {
    main: {kcal: 650, protein: 15, sugar: 25, salt: 2.5, oil: 15},
    light: {kcal: 350, protein: 0, sugar: 30, salt: 2.5, oil: 15},
  };
  /* Always counted as at home: seasoning and water. */
  const BASICS = /(^|\s)(sal|agua|pimienta|vinagre|comino|pimenton|curry|ras el hanout|ralladura|perejil|albahaca|hierbabuena|menta|especias?|aceite de oliva|aove)(\s|$)/;
  let pantry = [];
  let short = []; // names running low or out
  let pantryLoaded = false;

  const tokens = (s) => normText(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^(con|sin|del|las|los|por)$/.test(w)).map((w) => w.replace(/(es|s)$/, ''));
  const subset = (a, b) => a.length > 0 && a.every((w) => b.includes(w));
  /* Another product although it shares the name: having tomatoes is not having fried tomato, nor chicken stock having chicken. */
  const MADE = /^(ahumad|bebida|caldo|crema|frit|harina|rallad|salsa|triturad|zumo)/;
  const same = (a, b) => (subset(a, b) || subset(b, a)) && a.filter((w) => MADE.test(w)).join() === b.filter((w) => MADE.test(w)).join();

  /* The pantry page keeps free-text names ("Pollo", "Huevos"); match them to catalog names by words. */
  window.dppLoadPantryNames = async function (again) {
    if (pantryLoaded && !again) return;
    try {
      const r = await api('/api/pantry/v2');
      const items = (r.pantry || {}).items || [], out = (i) => !i.available || i.stock === 'out';
      pantry = items.filter((i) => !out(i)).map((i) => tokens(i.name));
      short = items.filter((i) => (out(i) || i.stock === 'low') && i.priority !== 'avoid').map((i) => ({name: i.name, out: out(i)}));
      pantryLoaded = true;
    } catch (e) { /* keep what was known */ }
  };

  function atHome(name) {
    const n = normText(name);
    if (BASICS.test(n)) return true;
    const f = foodByName(name);
    if (f && Number(f.purchased)) return true;
    const t = tokens(name);
    return pantry.some((p) => same(p, t));
  }

  window.dppAtHome = atHome;
  /* Marked "Poco" or "No" in the pantry and not yet among `names`, what ran out first. */
  window.dppRunningOut = (names) => { const got = names.map(tokens); return short.filter((s) => !got.some((g) => same(tokens(s.name), g))).sort((a, b) => b.out - a.out); };

  function sums(items) {
    return items.reduce((a, i) => {
      a.kcal += Number(i.kcal || 0); a.protein += Number(i.protein || 0); a.sugar += Number(i.sugar || 0); a.salt += Number(i.salt || 0);
      a.oil += /^\s*(aceite|aove)\b/i.test(i.food_name) ? Number(i.grams || 0) : 0; return a;
    }, {kcal: 0, protein: 0, sugar: 0, salt: 0, oil: 0});
  }

  const d1 = (x) => Number(x).toFixed(1).replace('.', ',');
  function healthy(t, cat) {
    const r = ['merienda', 'postre'].includes(cat) ? RULES.light : RULES.main;
    const fails = [];
    if (t.kcal > r.kcal) fails.push(`${Math.round(t.kcal)}\u00a0kcal (máx. ${r.kcal})`);
    if (t.protein < r.protein) fails.push(`${d1(t.protein)}\u00a0g de proteína (mín. ${r.protein})`);
    if (t.sugar > r.sugar) fails.push(`${d1(t.sugar)}\u00a0g de azúcar total (máx. ${r.sugar})`);
    if (t.salt > r.salt) fails.push(`${d1(t.salt)}\u00a0g de sal (máx. ${String(r.salt).replace('.', ',')})`);
    if (t.oil > r.oil) fails.push(`${d1(t.oil)}\u00a0g de aceite (máx. ${r.oil})`);
    return {ok: fails.length === 0, fails};
  }

  window.dppRecipeInfo = function (t, cat) {
    let p = {}; try { p = JSON.parse(t.payload || '{}'); } catch (e) { /* sin datos */ }
    const guide = p.guide || {};
    const names = (p.items || []).map((i) => i.food);
    const missing = names.filter((n) => !atHome(n));
    const tot = sums(templateItems(t));
    const h = healthy(tot, cat);
    return {
      mins: Number(guide.tiempo_min) || 0, diff: guide.dificultad || '',
      total: names.length, missing, have: names.length - missing.length,
      kcal: tot.kcal, protein: tot.protein, per100: tot.kcal ? tot.protein / tot.kcal * 100 : 0,
      ok: h.ok, fails: h.fails,
    };
  };

  /* What is missing, by name when it is one or two things ("pollo y arroz"); more than that, how many. */
  function missingText(l) {
    const short = l.map((n) => String(n).replace(/ *\(.*?\)/g, '').trim()).map((n) => n.charAt(0).toLowerCase() + n.slice(1));
    return `${l.length === 1 ? 'falta' : 'faltan'} ${l.length > 2 ? l.length : short.join(' y ')}`;
  }
  window.dppMissingText = missingText;

  /* One line under the name: time · difficulty · at home. */
  window.dppRecipeLine = function (i) {
    const bits = [];
    if (i.mins) bits.push(`${i.mins}\u00a0min`);
    if (i.diff) bits.push(i.diff);
    if (i.total) bits.push(i.missing.length ? `te ${missingText(i.missing)}` : 'lo tienes todo');
    return bits.join('\u00a0· ');
  };

  /* Panel inside the opened recipe: verdict, rules failed and what is missing. */
  window.dppRecipePanel = function (i) {
    const verdict = i.ok
      ? '<b class="rv-ok">Sana</b> según las reglas de la app: cabe en kcal, tiene proteína y poca sal, azúcar y aceite.'
      : `<b class="rv-no">No cumple</b> alguna regla: ${esc(i.fails.join('; '))}.`;
    const miss = i.missing.length ? `Te falta: ${esc(i.missing.join(', '))}.` : 'Tienes todo en casa.';
    return `<p class="recipe-note recipe-verdict">${verdict}<br>${miss}<br><small>Reglas por ración: ≤650 kcal (≤350 en merienda y postre), ≥15 g de proteína (salvo merienda y postre), ≤25 g de azúcar total (≤30 en merienda y postre; cuenta también la de la fruta y la leche), ≤2,5 g de sal, ≤15 g de aceite. Orientativo, no es consejo médico.</small></p>`;
  };
})();
