/* Menú por fechas, only the sums: which dish fits each slot and what has to be bought. The screens are in week-menu.js. */
(function () {
  'use strict';

  const SLOTS = [
    {id: 'breakfast', label: 'Desayuno', cat: 'desayuno', share: 0.23, until: 11},
    {id: 'lunch', label: 'Comida', cat: 'comida', share: 0.35, until: 16},
    {id: 'snack', label: 'Merienda', cat: 'merienda', share: 0.13, until: 19},
    {id: 'dinner', label: 'Cena', cat: 'cena', share: 0.29, until: 24},
  ];
  const PORTIONS = [1, 1.25, 1.5, 1.75, 2];
  const slotNow = (hour = new Date().getHours()) => SLOTS.findIndex((s) => hour < s.until);

  const parse = (t) => { try { return JSON.parse(t.payload || '{}'); } catch (e) { return {}; } };
  const catOf = (t) => { const p = parse(t); return p.recipe ? p.category || 'comida' : 'mine'; };
  const recipe = (id) => (state.templates || []).find((t) => Number(t.id) === Number(id));
  /* The dish saved in one slot, ready to show; null when it is empty or the recipe was deleted. */
  function dish(menu, date, slot) {
    const saved = menu.days[date]?.[slot], t = saved && recipe(saved.t);
    if (!t) return null;
    const x = Number(saved.x) || 1, items = templateItems(t).map((i) => ({...i, grams: Math.round(i.grams * x)}));
    const info = window.dppRecipeInfo(t, catOf(t));
    return {t, x, items, info, kcal: info.kcal * x, protein: info.protein * x, eaten: byDate(state.meals, date).some((m) => m.name === t.name)};
  }

  /* Two dishes with the same main food (the one with most protein) should not follow each other. */
  const mainFood = (t) => normText(templateItems(t).reduce((a, b) => (b.protein > (a?.protein || 0) ? b : a), null)?.food_name).split(' ')[0];
  /* Same week, same proposal; another week, another one. */
  const dice = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 997) / 997; };

  function candidates(slot) {
    return state.templates.filter((t) => catOf(t) === slot.cat).map((t) => ({t, id: Number(t.id), i: window.dppRecipeInfo(t, slot.cat), main: mainFood(t)})).filter((c) => c.i.kcal > 0);
  }
  /* Lower is better: close to the kcal and protein of the slot, "sana", with little new to buy and not seen in the last days. */
  function score(c, slot, date, want, seen) {
    const fit = (x) => (want.kcal ? Math.abs(c.i.kcal * x - want.kcal) / want.kcal : x - 1);
    const x = PORTIONS.reduce((a, b) => (fit(b) < fit(a) - 0.02 ? b : a));
    const gap = want.protein ? (want.protein - c.i.protein * x) / want.protein : 0, protein = gap > 0 ? gap * 0.8 : Math.min(1, -gap) * 0.25;
    return {x, cost: fit(x) + protein + c.i.missing.filter((n) => !seen.basket.has(n)).length * 0.13 + (c.i.ok ? 0 : 0.6) + (seen.ids.has(c.id) ? 3 : 0) + (seen.mains.includes(c.main) ? 0.45 : 0) + dice(date + c.id) * 0.3};
  }

  /* Fills the empty slots of these days. `goal` = {kcal, protein} per day; `skip` = recipes not to offer again. */
  function propose(dates, menu, goal, {skip = new Set(), only = '', first = 0} = {}) {
    const pool = Object.fromEntries(SLOTS.map((s) => [s.id, candidates(s)])), days = {};
    const basket = new Set(dates.flatMap((d) => SLOTS.map((s) => dish(menu, d, s.id))).filter(Boolean).flatMap((d) => d.info.missing)); // bought anyway for another dish
    const known = (d) => SLOTS.map((s) => days[d]?.[s.id] || menu.days[d]?.[s.id]).filter(Boolean);
    dates.forEach((date, n) => {
      const left = {kcal: Number(goal.kcal) || 0, protein: Number(goal.protein) || 0, share: 1};
      const take = (share, kcal, protein) => { left.share -= share; left.kcal = goal.kcal ? Math.max(0, left.kcal - kcal) : 0; left.protein = Math.max(0, left.protein - protein); };
      const planned = SLOTS.map((s) => dish(menu, date, s.id));
      SLOTS.forEach((s, k) => { if (planned[k] && s.id !== only) take(s.share, planned[k].kcal, planned[k].protein); });
      // Meals of today that are over: what was logged, or their share when nothing was.
      const past = n === 0 && !only ? SLOTS.reduce((a, s, k) => a + (k < first && !planned[k] ? s.share : 0), 0) : 0;
      const off = byDate(state.meals, date).filter((m) => !planned.some((d) => d?.eaten && d.t.name === m.name));
      const logged = (key) => Math.max(past * (Number(goal[key]) || 0), off.reduce((a, m) => a + (Number(m.totals?.[key]) || 0), 0));
      take(past, logged('kcal'), logged('protein'));
      SLOTS.forEach((s, k) => {
        if (only ? s.id !== only : planned[k] || (n === 0 && k < first)) return;
        const around = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((o) => window.DPPWeek.addDays(date, o));
        const seen = {basket, ids: new Set([...skip, ...around.flatMap(known).map((d) => Number(d.t))]),
          mains: [around[5], date].flatMap(known).map((d) => recipe(d.t)).filter(Boolean).map(mainFood)};
        const part = left.share > 0.01 ? Math.min(1, s.share / left.share) : 1, want = {kcal: left.kcal * part, protein: left.protein * part};
        const best = pool[s.id].map((c) => ({c, ...score(c, s, date, want, seen)})).sort((a, b) => a.cost - b.cost)[0];
        if (!best) return;
        (days[date] ||= {})[s.id] = {t: best.c.id, x: best.x};
        best.c.i.missing.forEach((m) => basket.add(m));
        take(s.share, best.c.i.kcal * best.x, best.c.i.protein * best.x);
      });
    });
    return days;
  }

  /* Leftovers: where else this dish can go in the days shown. What is cooked for lunch or dinner fits both; breakfast and snack stay as they are. */
  function repeats(dates, date, slot) {
    const main = ['lunch', 'dinner'], order = SLOTS.map((s) => s.id), ids = main.includes(slot) ? main : [slot];
    return dates.filter((d) => d >= date).flatMap((d) => ids.filter((s) => d > date || order.indexOf(s) > order.indexOf(slot)).map((s) => ({date: d, slot: s})));
  }

  /* ---------- shopping list ---------- */
  const AISLES = [
    ['Fruta y verdura', /^(aguacate|ajo|arandano|batata|berenjena|brocoli|calabac|calabaza|cebolla|cebolleta|champi|coliflor|ensalada|espinaca|esparrago|fresa|judias verdes|kiwi|lechuga|limon|mandarina|mango|manzana|melon|naranja|patata|pepino|pera|pimiento (rojo|verde|amarillo)|pina|platano|puerro|repollo|rucula|sandia|tomate(?! (frito|triturado))|uva|zanahoria|zumo de limon)/],
    ['Carne y pescado', /^(bacalao|calamar|carne|chorizo|dorada|gamba|jamon|lomo|lubina|mejillon|merluza|muslo|pavo|pechuga|pollo|pulpo|salmon|solomillo|ternera)/],
    ['Huevos y lácteos', /^(clara|huevo|kefir|leche|mozzarella|nata|parmesano|queso|requeson|skyr|yogur)/],
  ];
  const aisleOf = (name) => AISLES.find(([, re]) => re.test(normText(name)))?.[0] || 'Despensa';
  const BY_UNIT = /^(huevo|aguacate|batata|berenjena|calabacin|cebolla|kiwi|lechuga|mandarina|mango|manzana|naranja|patata|pepino|pera|pimiento|platano|puerro|tomate$|zanahoria|yogur|skyr)/;
  function amount(name, grams) {
    const each = BY_UNIT.test(normText(name)) ? Number(foodByName(name)?.typical_g) || 0 : 0;
    const weight = grams >= 1000 ? `${fmt(grams / 1000)} kg` : `${fmt(Math.max(5, Math.ceil(grams / 5) * 5))} g`;
    return each ? `${weight} · ${Math.ceil(grams / each - 0.1) || 1} ud.` : weight;
  }

  const PANTRY = [['fruit', /^(arandano|fresa|kiwi|mandarina|mango|manzana|melon|naranja|pera|pina|platano|sandia|uva)/], ['protein', /^(clara|huevo|atun|sardina|proteina)/], ['carb', /^(alubia|arroz|copos|cuscus|garbanzo|lenteja|pan |pasta|quinoa|tortit|tortilla de trigo|patata|batata)/]];
  const pantryCategory = (name) => PANTRY.find(([, re]) => re.test(normText(name)))?.[0] || {'Fruta y verdura': 'vegetable', 'Carne y pescado': 'protein', 'Huevos y lácteos': 'dairy'}[aisleOf(name)] || 'other';

  /* What the coming dishes need and is not at home, in the order of the shop, with what was added by hand at the end. */
  function shopping(dates, menu, now = slotNow()) {
    const need = new Map();
    dates.forEach((date, n) => SLOTS.forEach((s, k) => {
      const d = dish(menu, date, s.id);
      if (!d || d.eaten || (n === 0 && k < now)) return;
      d.items.filter((i) => !window.dppAtHome(i.food_name)).forEach((i) => {
        const row = need.get(i.food_name) || {name: i.food_name, grams: 0, dishes: new Set()};
        row.grams += i.grams; row.dishes.add(d.t.name); need.set(i.food_name, row);
      });
    }));
    const rows = [...need.values()].map((r) => ({...r, dishes: [...r.dishes], qty: amount(r.name, r.grams), aisle: aisleOf(r.name), done: !!menu.done[r.name]}))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const extra = menu.extra.map((name) => ({name, extra: true, dishes: [], qty: '', aisle: 'Añadido por ti', done: !!menu.done[name]}));
    return [...AISLES.map(([a]) => a), 'Despensa', 'Añadido por ti'].map((aisle) => ({aisle, rows: [...rows, ...extra].filter((r) => r.aisle === aisle)})).filter((g) => g.rows.length);
  }

  window.DPPMenu = {SLOTS, PORTIONS, slotNow, catOf, recipe, dish, propose, repeats, shopping, pantryCategory};
})();
