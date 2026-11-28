import { MAX_LIVES } from './rules';

/**
 * initPlayerLives — Construye el mapa inicial de vidas por participante.
 * @param {object[]} players Participantes de la mesa.
 * @returns {Object<string, number>} Mapa de vidas iniciales, indexado por participante.
 */
export function initPlayerLives(players) {
  const lives = {};
  players.forEach(p => { lives[p.id] = MAX_LIVES; });
  return lives;
}

/**
 * isAlive — Comprueba si el participante tiene al menos una vida.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @param {string} playerId Identificador del participante.
 * @returns {boolean} Resultado de la comprobación.
 */
function isAlive(lives, playerId) {
  return (lives[playerId] ?? 0) > 0;
}

/**
 * getAlivePlayers — Devuelve los participantes que todavía tienen vidas.
 * @param {object[]} players Participantes de la mesa.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @returns {object[]} Lista de participantes con al menos una vida.
 */
export function getAlivePlayers(players, lives) {
  return players.filter(p => isAlive(lives, p.id));
}

/**
 * loseLife — Descuenta vidas del participante con un mínimo de cero.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @param {string} playerId Identificador del participante.
 * @param {number} [amount] Cantidad de vidas que se suma o descuenta.
 * @returns {Object<string, number>} Mapa nuevo con las vidas descontadas.
 */
export function loseLife(lives, playerId, amount = 1) {
  const current = lives[playerId] ?? 0;
  const next = Math.max(0, current - amount);
  return { ...lives, [playerId]: next };
}

/**
 * gainLife — Añade vidas al participante hasta el máximo configurado.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @param {string} playerId Identificador del participante.
 * @param {number} [amount] Cantidad de vidas que se suma o descuenta.
 * @returns {Object<string, number>} Mapa nuevo con las vidas concedidas.
 */
export function gainLife(lives, playerId, amount = 1) {
  const current = lives[playerId] ?? 0;
  const next = Math.min(MAX_LIVES, current + amount);
  return { ...lives, [playerId]: next };
}

/**
 * getWinnerId — Identifica al ganador cuando solo queda un participante con vidas.
 * @param {object[]} players Participantes de la mesa.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @returns {(string|null)} ID del único participante en pie o null.
 */
export function getWinnerId(players, lives) {
  const alive = getAlivePlayers(players, lives);
  return alive.length === 1 ? alive[0].id : null;
}