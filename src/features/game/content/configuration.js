import { cards } from './deck.js';
import { TOOLS } from './abilities.js';
import { MLT_PROMPTS, NHIE_PROMPTS, CHAOS_EVENTS, MISSIONS, BOMB_CATEGORIES, WATER_LINES } from './modes.js';
import { TWISTS, PUNISHMENTS, BOTTLE_DARES, PARANOIA_QUESTIONS, HOTSEAT_SEEDS, IMPOSTOR_WORDS, CLIMAX_DARES } from './special-modes.js';

const byLevel = [
  ['truth1', 'Verdades', 'truth', 1],
  ['dare1', 'Retos', 'dare', 1],
  ['truth2', 'Verdades', 'truth', 2],
  ['dare2', 'Retos', 'dare', 2],
  ['truth3', 'Verdades', 'truth', 3],
  ['dare3', 'Retos', 'dare', 3],
];

export const EDITABLE_POOLS = Object.fromEntries([
  ...byLevel.map(([key, label, type, level]) => [key, {
    label, type, level, fields: ['text'], canAdd: true, min: 1,
    entries: cards.filter(card => card.type === type && card.level === level),
  }]),
  ['abilities', { label: 'Comodines', fields: ['name', 'description'], min: 1, entries: TOOLS }],
  ['twists', { label: 'Complementos del reto', fields: ['title', 'text'], min: 3, entries: TWISTS }],
  ['punishments', { label: 'Ruleta de castigo', fields: ['text'], min: 2, entries: PUNISHMENTS }],
  ['mlt', { label: 'Quién es más probable', fields: ['text'], canAdd: true, min: 1, entries: MLT_PROMPTS }],
  ['nhie', { label: 'Yo nunca', fields: ['text'], canAdd: true, min: 1, entries: NHIE_PROMPTS }],
  ['bomb', { label: 'Categorías de la bomba', fields: ['text'], canAdd: true, min: 1, entries: BOMB_CATEGORIES }],
  ['bottle', { label: 'Retos de Botella', fields: ['text'], canAdd: true, min: 1, entries: BOTTLE_DARES }],
  ['paranoia', { label: 'Preguntas de Paranoia', fields: ['text'], canAdd: true, min: 1, entries: PARANOIA_QUESTIONS }],
  ['hotSeat', { label: 'Silla caliente', fields: ['text'], canAdd: true, min: 1, entries: HOTSEAT_SEEDS }],
  ['impostor', { label: 'Palabras de Impostor', fields: ['word', 'cat'], canAdd: true, min: 1, entries: IMPOSTOR_WORDS }],
  ['missions', { label: 'Misiones secretas', fields: ['text'], canAdd: true, min: 1, entries: MISSIONS }],
  ['chaos', { label: 'Eventos de caos', fields: ['title', 'text'], min: 1, entries: CHAOS_EVENTS }],
  ['water', { label: 'Pausas de agua', fields: ['text'], canAdd: true, min: 1, entries: WATER_LINES }],
  ['climax', { label: 'Retos colectivos', fields: ['text'], canAdd: true, min: 1, entries: CLIMAX_DARES }],
]);

export const DEFAULT_CONTENT = Object.freeze({});

/**
 * catalogRows — Combina el catálogo de edición con los cambios locales.
 * @param {string} key Clave de la sección.
 * @param {object} [config] Cambios del catálogo.
 * @returns {object[]} Filas editables con identidad, estado y valores visibles.
 */
export function catalogRows(key, config = DEFAULT_CONTENT) {
  const pool = EDITABLE_POOLS[key];
  const changes = config?.[key] || {};
  const base = (config.base?.[key] ?? pool.entries).map((entry, index) => {
    const id = String(entry.id ?? index);
    const values = typeof entry === 'string' ? { text: entry } : entry;
    return { id, original: entry, values: { ...values, ...changes.edits?.[id] }, enabled: changes.edits?.[id]?.enabled !== false };
  });
  return [...base, ...(changes.added || []).map(values => ({ id: values.id, values, enabled: values.enabled !== false }))];
}

/**
 * contentPool — Obtiene las opciones activas que consume la lógica del juego.
 * @param {object} config Cambios validados del catálogo de la sala o dispositivo.
 * @param {string} key Clave de la sección.
 * @returns {Array} Opciones con su forma original y sus textos actualizados.
 */
export function contentPool(config, key) {
  const pool = EDITABLE_POOLS[key];
  if (!config?.[key]) return config?.base?.[key] ?? pool.entries;
  return catalogRows(key, config).filter(row => row.enabled).map(({ id, original, values }) => {
    if (typeof original === 'string' || (!original && !pool.type && pool.fields.length === 1)) return values.text;
    const fields = { ...values };
    delete fields.enabled;
    if (pool.type) return { ...fields, id: original?.id ?? id, type: pool.type, level: pool.level };
    return fields;
  });
}

/**
 * configuredDeck — Devuelve el mazo activo con sus niveles y tipos.
 * @param {object} [config] Cambios validados sobre el mazo.
 * @returns {object[]} Cartas activas con IDs estables.
 */
export function configuredDeck(config) {
  if (!config?.base && !byLevel.some(([key]) => config?.[key])) return cards;
  return byLevel.flatMap(([key]) => contentPool(config, key));
}

/**
 * normalizeContent — Valida los cambios y limita la edición a los campos de texto autorizados.
 * @param {unknown} input Catálogo recibido de almacenamiento o de la interfaz.
 * @returns {{config?:object,error?:string}} Cambios listos para usar o mensaje de validación.
 */
export function normalizeContent(input, base) {
  if (input === undefined) return { config: DEFAULT_CONTENT };
  if (!input || typeof input !== 'object' || Array.isArray(input) || JSON.stringify(input).length > 160000) {
    return { error: 'El catálogo no tiene un formato válido o es demasiado grande.' };
  }
  const config = {};
  for (const [key, section] of Object.entries(input)) {
    if (!Object.hasOwn(EDITABLE_POOLS, key) || !section || typeof section !== 'object' || Array.isArray(section)) return { error: 'Hay una sección de contenido desconocida.' };
    const pool = EDITABLE_POOLS[key];
    const ids = new Set((base?.[key] ?? pool.entries).map((item, index) => String(item.id ?? index)));
    const edits = {};
    const added = [];
    /**
     * fieldsFor — Conserva los campos editables y comprueba sus longitudes.
     * @param {object} values Valores propuestos para una fila.
     * @param {boolean} complete Indica si todos los campos son obligatorios.
     * @returns {object|null} Campos saneados o null cuando un valor es inválido.
     */
    function fieldsFor(values, complete) {
      if (!values || typeof values !== 'object' || Array.isArray(values)) return null;
      const result = values.enabled === false ? { enabled: false } : {};
      for (const field of pool.fields) {
        if (!complete && !Object.hasOwn(values, field)) continue;
        const limit = ['text', 'description'].includes(field) ? 400 : 90;
        if (typeof values[field] !== 'string' || !values[field].trim() || values[field].trim().length > limit) return null;
        result[field] = values[field].trim();
      }
      return result;
    }
    if (section.edits !== undefined && (!section.edits || typeof section.edits !== 'object' || Array.isArray(section.edits))) {
      return { error: 'Hay cambios de contenido con un formato inválido.' };
    }
    for (const [id, values] of Object.entries(section.edits || {})) {
      const fields = fieldsFor(values, false);
      if (!ids.has(id) || !fields) return { error: 'Revisa los campos de ' + pool.label.toLowerCase() + '.' };
      if (Object.keys(fields).length) edits[id] = fields;
    }
    if (section.added !== undefined && (!pool.canAdd || !Array.isArray(section.added) || section.added.length > 80)) {
      return { error: 'La sección tiene demasiadas entradas nuevas o no admite altas.' };
    }
    for (const item of section.added || []) {
      const fields = fieldsFor(item, true);
      const id = item?.id;
      if (!fields || typeof id !== 'string' || !/^custom_[a-z0-9-]{8,50}$/.test(id) || ids.has(id)) return { error: 'Revisa las entradas nuevas de ' + pool.label.toLowerCase() + '.' };
      ids.add(id);
      added.push({ ...fields, id });
    }
    if (Object.keys(edits).length || added.length) config[key] = { ...(Object.keys(edits).length ? { edits } : {}), ...(added.length ? { added } : {}) };
    if (contentPool({ ...config, base }, key).length < pool.min) return { error: pool.label + ' requiere al menos ' + pool.min + ' opciones activas.' };
  }
  return { config };
}
