import { contentPool } from '@/features/game/content/configuration';

/**
 * getRandomTools — Obtiene una muestra aleatoria de comodines del catálogo.
 * @param {number} [count] Cantidad de elementos o valor del contador.
 * @param {object} [contentConfig] Configuración del catálogo.
 * @returns {object[]} Comodines elegidos, hasta el máximo disponible en el catálogo.
 */
export function getRandomTools(count = 1, contentConfig) {
  const tools = contentPool(contentConfig, 'abilities');
  const shuffled = [...tools].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, tools.length));
}

/* Un cóctel al azar con un id único, para poder acumular copias sin choques de `key`. */
/**
 * drawTool — Clona un comodín aleatorio con una identidad nueva para el inventario.
 *
 * @param {object} [contentConfig] Configuración del catálogo.
 * @returns {object} Ficha copiada con un ID único en el inventario.
 */
export function drawTool(contentConfig) {
  const tools = contentPool(contentConfig, 'abilities');
  const tool = tools[Math.floor(Math.random() * tools.length)];
  return { ...tool, id: `${tool.id}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
}

/**
 * buildToastText — Sustituye los participantes en el mensaje del comodín.
 * @param {object} tool Comodín con identidad, efecto y reglas de uso.
 * @param {string} userName Nombre de quien usa el comodín.
 * @param {string} [targetName] Nombre visible del destinatario.
 * @returns {string} Mensaje final con los marcadores de usuario y destinatario sustituidos.
 */
export function buildToastText(tool, userName, targetName = '') {
  return (tool.toastTemplate || `${userName} usó ${tool.name}`).replace(/\{user\}/g, userName).replace(/\{target\}/g, targetName || '???');
}
