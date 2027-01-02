/*
 * Diet Pro Planner · what is typed or dictated (classic script, loaded before register.js).
 * "Cené dos huevos, un vaso de leche y 60 de avena" becomes foods of the catalogue with their grams. "Registrar" and "Hoy" share it.
 */
const SPOKEN = {un: 1, una: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10};
const AMOUNT = `\\d{1,4}|${Object.keys(SPOKEN).join('|')}`;
/* Usual kitchen measures in grams; 0 is the usual portion of the food. */
const MEASURES = {vaso: 200, taza: 200, bol: 250, tazon: 250, plato: 250, cucharada: 10, cucharadita: 5, chorro: 10, punado: 30, loncha: 20, rebanada: 30, onza: 10,
  pieza: 0, unidad: 0, racion: 0, trozo: 0, lata: 0, bote: 0, botella: 0};
/* "He cenado", "para desayunar": not food, but it says which meal it is. */
const OPENING = /^\s*(?:hoy\s+)?(?:(?:me\s+)?(?:he\s+)?(desayun(?:é|e|ado)|com(?:í|i|ido)|merend(?:é|e|ado)|cen(?:é|e|ado)|tom(?:é|e|ado))|(?:para|de)\s+(desayun(?:ar|o)|com(?:er|ida)|merendar|merienda|cen(?:ar|a)))\s*[:,]?\s+/i;
function spokenMeal(text) {
  const all = String(text || ''), m = all.match(OPENING), word = normText(m?.[1] || m?.[2]);
  return {text: all.slice(m?.[0].length || 0), type: /^des/.test(word) ? 'Desayuno' : /^mer/.test(word) ? 'Merienda' : /^cen/.test(word) ? 'Cena' : ''};
}

/* "pollo 150" and "150 pollo" = 150 g of pollo; "2 huevos" = two portions. A food with that number in its name still comes first. */
function typedFood(text = $('#foodSearch')?.value) {
  const raw = normText(text).trim().replace(/^un par de\s/, '2 '), words = (t) => t.split(/\s+/).filter(Boolean);
  const after = raw.match(/^(.*\S)\s+(\d{1,4})\s*(?:g|gr|gramos|ml)?$/);
  if (after && Number(after[2])) return {terms: words(after[1]), grams: Number(after[2]), units: 0, number: after[2]};
  const before = raw.match(new RegExp(`^(${AMOUNT})(\\s*(?:g|gr|gramos|ml))?\\s+(?:de\\s+)?(\\S.*)$`));
  if (!before || before[1] === '0') return {terms: words(raw), grams: 0, units: 0, number: ''};
  const n = SPOKEN[before[1]] || Number(before[1]), isGrams = Boolean(before[2]) || n > 12;
  return {terms: words(before[3]), grams: isGrams ? n : 0, units: isGrams ? 0 : n, number: String(n)};
}
/* "huevos" also finds "Huevo entero". */
const hasWord = (hay, word) => hay.includes(word) || (word.length > 3 && /s$/.test(word) && (hay.includes(word.slice(0, -1)) || (/es$/.test(word) && hay.includes(word.slice(0, -2)))));
function rankFoods({terms: typed, number}) {
  const uses = foodUses(), real = typed.filter((t) => !/^(de|del|la|el|los|las|al|con)$/.test(t)), terms = real.length ? real : typed;
  return state.foods.map((f) => {
    const hay = normText(`${f.name} ${f.brand || ''}`);
    if (terms.length && !terms.every((t) => hasWord(hay, t))) return null;
    const starts = terms.length && normText(f.name).startsWith(terms[0].replace(/s$/, '')) ? 2 : 0;
    return {f, score: starts + (number && hay.includes(number) ? 9 : 0) + (terms.length ? (uses.has(f.name) ? 4 : 0) + (/^generico/.test(normText(f.brand)) ? 3 : 0) + (Number(f.purchased) ? 1 : 0) : 0)}; // what you already eat, then the plain food, then brands
  }).filter(Boolean).sort((a, b) => b.score - a.score || (uses.get(b.f.name) || 0) - (uses.get(a.f.name) || 0) || a.f.name.localeCompare(b.f.name, 'es')).map(({f}) => f);
}
const portionOf = (f, {grams, units}) => grams || Math.round((Number(f.typical_g) || 100) * (units || 1));
/* What a text asks for and the foods that fit. "Un vaso de leche" is a measure, unless a food is called like that. */
function findFoods(text) {
  const read = typedFood(text), foods = rankFoods(read), word = (read.terms[0] || '').replace(/(on|or|dad)es$/, '$1').replace(/s$/, '');
  if (foods.length || read.terms.length < 2 || !Object.hasOwn(MEASURES, word)) return {read, foods};
  const inside = {...read, terms: read.terms.slice(1), grams: read.grams || Math.round(MEASURES[word] * (read.units || 1))}, found = rankFoods(inside);
  return found.length ? {read: inside, foods: found} : {read, foods};
}
/* One part of the list; what is not a food as it stands may be several: "pollo con arroz", "un café una tostada". */
function readPart(part) {
  const {read, foods} = findFoods(part);
  if (foods.length) return [{part, food: foods[0], grams: portionOf(foods[0], read)}];
  const cuts = [/\s+con\s+/i];
  if (new RegExp(`^(?:${AMOUNT})\\s`, 'i').test(part)) cuts.push(new RegExp(`\\s+(?=(?:${AMOUNT})\\s)`, 'i'));
  const inside = (cuts.map((by) => part.split(by)).find((x) => x.length > 1) || []).flatMap(readPart);
  return inside.some((x) => x.food) ? inside : [{part, food: undefined, grams: undefined}];
}
/* "2 huevos, 60 avena y un plátano": each part with its best match. null when it is one food, "arroz con pollo y verduras" included. */
function typedList(text = $('#foodSearch')?.value) {
  const said = spokenMeal(text).text.slice(0, 400);
  if (findFoods(said).foods.length) return null;
  const list = said.split(/,(?!\d)|;|\n|\s\+\s|\sy\s/i).map((p) => p.trim()).filter(Boolean).slice(0, 15).flatMap(readPart);
  return list.length < 2 ? null : list;
}
/* A food with its grams, as both pages list it. */
function foodRow(f, g) {
  return `<span><b>${esc(f.name)}</b><small>${fmt(g)}\u00a0g · ${fmt(f.protein * g / 100)}\u00a0g prot.${f.brand && f.brand !== 'Genérico (aprox.)' ? ' · ' + esc(f.brand) : ''}${Number(f.purchased) ? ' · en casa' : ''}</small></span><span class="n">${fmt(Math.round(f.kcal * g / 100))}<small>kcal</small></span>`;
}
