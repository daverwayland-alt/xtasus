export const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
export const MIN_ROUND_SECONDS = 1;
export const MAX_ROUND_SECONDS = 420;
export const STOP_RULES = {
  first: 'Primer ¡Basta!',
  majority: '¡Basta! por mayoría',
  timer: 'Solo por tiempo',
};
export const PENALTIES = {
  truth: 'Verdad o Reto', forfeit: 'Prenda', shot: 'Shot', roulette: 'Ruleta', custom: 'Personalizado',
};
export const PRIZES = {
  forfeit: ['Inventa un brindis de diez segundos para la mesa.', 'Imita un emoji hasta que alguien lo adivine.', 'Vende un objeto que tengas cerca como si fuera un anuncio de lujo.'],
  shot: ['Haz un brindis con un shot de la bebida que elijas. Puede ser sin alcohol.'],
};
export const PACKS = {
  'Clásico': ['Nombre', 'Ciudad o país', 'Animal', 'Flor o fruto', 'Color', 'Cosa', 'Comida', 'Profesión', 'Deporte', 'Marca', 'Película', 'Instrumento musical', 'Prenda', 'Personaje', 'Parte del cuerpo', 'Bebida', 'Verbo', 'Transporte'],
  'México': ['Comida mexicana', 'Lugar de México', 'Mexicanismo', 'Artista mexicano', 'Ingrediente de cocina mexicana', 'Tradición mexicana'],
  'Sobremesa': ['Algo que pides en un bar', 'Canción para cerrar la noche', 'Pretexto para llegar tarde', 'Algo que llevarías a una fiesta', 'Plan de fin de semana', 'Algo que haces con amigos'],
};

export const DEFAULT_CONFIG = {
  rounds: 5, seconds: 60, stopRule: 'first', cells: 12, mode: 'mixed', letters: 'ABCDEFGHILMNÑOPRSTUV', level: 1,
  penalty: 'truth', roulette: ['truth', 'forfeit', 'shot'], custom: [],
  categories: PACKS.Clásico.slice(0, 12).map((name, index) => ({ name, fixed: index < 3 })),
};

export function normalize(value) {
  return value.toLocaleLowerCase('es').normalize('NFD')
    .replace(/n\u0303/g, 'ñ').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function similarity(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const previous = row;
    row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
    }
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

export function validateConfig(input) {
  const { rounds, seconds, stopRule = DEFAULT_CONFIG.stopRule, cells, mode, level, penalty, roulette, custom } = input || {};
  const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!inRange(rounds, 1, 12) || !inRange(seconds, MIN_ROUND_SECONDS, MAX_ROUND_SECONDS) || !inRange(cells, 3, 60) || !inRange(level, 1, 3)) {
    return { error: 'Elige de 1 a 12 rondas, de 1 a 420 segundos y al menos 3 casillas.' };
  }
  if (typeof stopRule !== 'string' || !Object.hasOwn(STOP_RULES, stopRule)) return { error: 'Elige una condición de cierre válida.' };
  const letters = [...new Set(typeof input.letters === 'string' ? input.letters : '')].filter(letter => LETTERS.includes(letter)).join('');
  if (letters.length < rounds) return { error: 'Selecciona al menos una letra diferente por ronda.' };
  if (!['fixed', 'mixed', 'random'].includes(mode) || !Array.isArray(input.categories) || input.categories.length > 60) {
    return { error: 'Revisa la modalidad y el límite de 60 categorías.' };
  }
  const categories = input.categories.map(item => ({
    name: typeof item?.name === 'string' ? item.name.trim().replace(/\s+/g, ' ') : '',
    fixed: item?.fixed === true,
  }));
  const names = categories.map(item => normalize(item.name));
  if (categories.some(item => item.name.length > 64) || names.some(name => !name) || new Set(names).size !== names.length) {
    return { error: 'Escribe nombres de categoría distintos, de hasta 64 caracteres.' };
  }
  if (mode !== 'fixed' && categories.length < cells) return { error: 'Agrega suficientes categorías para llenar todas las casillas.' };
  const fixed = categories.filter(item => item.fixed).length;
  if (mode === 'fixed' && fixed < 3) return { error: 'Elige al menos tres categorías fijas.' };
  if (mode === 'mixed' && fixed > cells) return { error: 'El número de casillas debe incluir todas las categorías fijas.' };
  if (!Object.hasOwn(PENALTIES, penalty) || !Array.isArray(roulette) || !roulette.every(kind => ['truth', 'forfeit', 'shot', 'custom'].includes(kind)) ||
    !Array.isArray(custom) || custom.length > 20 || custom.some(text => typeof text !== 'string' || !text.trim() || text.length > 180)) {
    return { error: 'Revisa las opciones del último lugar. Puedes guardar hasta 20 consignas de 180 caracteres.' };
  }
  if ((penalty === 'custom' || (penalty === 'roulette' && roulette.includes('custom'))) && custom.length === 0) {
    return { error: 'Escribe al menos una consigna personalizada.' };
  }
  if (penalty === 'roulette' && !roulette.length) return { error: 'Agrega al menos una opción a la ruleta.' };
  return { config: { rounds, seconds, stopRule, cells, mode, letters, level, categories, penalty, roulette: [...new Set(roulette)], custom: custom.map(text => text.trim()) } };
}

export const majorityNeeded = count => Math.floor(count / 2) + 1;
export const hasAnswer = value => /\p{L}[^\p{L}]*\p{L}/u.test(value);
export const vetoCount = row => Object.values(row.votes).filter(vote => vote === false).length;

export function drawCategories(config, used, random = Math.random) {
  if (config.mode === 'fixed') return { categories: config.categories.filter(item => item.fixed).map(item => item.name), used };
  const fixed = config.mode === 'mixed' ? config.categories.filter(item => item.fixed) : [];
  const pool = config.categories.filter(item => !fixed.includes(item)).map(item => item.name);
  const picked = [];
  let cycle = used.filter(name => pool.some(label => normalize(label) === name));
  while (fixed.length + picked.length < config.cells) {
    let available = pool.filter(name => !cycle.includes(normalize(name)) && !picked.includes(name));
    if (!available.length) {
      cycle = picked.map(normalize);
      available = pool.filter(name => !picked.includes(name));
    }
    const name = available[Math.floor(random() * available.length)];
    picked.push(name);
    cycle.push(normalize(name));
  }
  return { categories: [...fixed.map(item => item.name), ...picked], used: cycle };
}

export function reviewRows(players, drafts, index, letter) {
  const rows = [];
  const zero = [];
  for (const { id } of players) {
    const text = drafts[id]?.answers[index] || '';
    const key = normalize(text);
    const reason = !text.trim() ? 'empty' : !hasAnswer(key) ? 'short' : !key.startsWith(letter.toLocaleLowerCase('es')) ? 'initial' : null;
    if (reason) {
      zero.push({ id, text, reason });
      continue;
    }
    const entry = { id, text, key };
    // Compare against every member to avoid grouping unrelated words through a chain.
    const match = rows.find(row => row.entries.every(other => similarity(other.key, key) >= 0.8));
    if (match) match.entries.push(entry);
    else rows.push({ id, entries: [entry], votes: {} });
  }
  return { rows, zero, votesNeeded: majorityNeeded(players.length) };
}

export function scoreCategory(review) {
  const voters = review.rows.reduce((count, row) => count + row.entries.length, review.zero.length);
  const rejected = review.rows.filter(row => vetoCount(row) >= (review.votesNeeded ?? majorityNeeded(voters)));
  const bonus = 50 * (review.zero.length + rejected.reduce((count, row) => count + row.entries.length, 0));
  return [
    ...review.rows.flatMap(row => row.entries.map(({ id, text }) => ({
      id, text, base: rejected.includes(row) ? 0 : row.entries.length > 1 ? 50 : 100,
      bonus: rejected.includes(row) ? 0 : bonus,
    }))),
    ...review.zero.map(({ id, text }) => ({ id, text, base: 0, bonus: 0 })),
  ];
}
