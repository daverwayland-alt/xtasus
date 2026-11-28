import { configuredDeck } from '@/features/game/content/configuration';

/**
 * shuffle — Devuelve la colección en orden aleatorio según el algoritmo local.
 * @param {Array} array Colección que se ordenará de forma aleatoria.
 * @returns {Array} Colección en el orden aleatorio obtenido.
 */
function shuffle(array) {
  let currentIndex = array.length,
    randomIndex;
  while (currentIndex != 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;
    [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
  }
  return array;
}

/**
 * getRandomCard — Extrae una carta usando nivel, tipo, historial y cartas anónimas y sustituye los marcadores de participante.
 * @param {number} level Nivel de intensidad de la carta o vista.
 * @param {string} type Tipo de carta o subtipo solicitado por la operación.
 * @param {object[]} players Participantes de la mesa.
 * @param {string} currentPlayer Nombre del participante que juega el turno.
 * @param {Array<number|string>} [playedCardIds] Identificadores de cartas ya mostradas.
 * @param {object[]} [customCards] Cartas anónimas que se combinan con el mazo.
 * @param {object} [contentConfig] Configuración del catálogo de la partida.
 * @returns {object} Carta seleccionada con su texto resuelto o carta de agotamiento.
 */
export const getRandomCard = (level, type, players, currentPlayer, playedCardIds = [], customCards = [], contentConfig) => {
  /**
   * typeMatch — Comprueba que la carta coincide con el tipo solicitado.
   * @param {object} c Carta candidata durante el filtrado.
   * @returns {boolean} Resultado de la comprobación.
   */
  const typeMatch = c => !type || type === 'random' || c.type === type;
  /**
   * notPlayed — Comprueba que la carta no aparece entre los IDs ya jugados.
   * @param {object} c Carta candidata durante el filtrado.
   * @returns {boolean} Resultado de la comprobación.
   */
  const notPlayed = c => !playedCardIds.includes(c.id);

  const allCards = [...configuredDeck(contentConfig), ...customCards.map(c => ({ ...c, level }))];

  let pool = allCards.filter(c => c.level === level && typeMatch(c) && notPlayed(c));

  if (pool.length === 0) {
    pool = allCards.filter(c => typeMatch(c) && notPlayed(c));
  }

  if (pool.length === 0) {
    pool = allCards.filter(c => c.level === level && typeMatch(c));
  }

  if (pool.length === 0) {
    return { id: `error_${Date.now()}`, type: type === 'truth' ? 'truth' : 'dare', level, text: '¡Se agotaron todas las cartas! Suban de nivel.' };
  }

  const card = pool[Math.floor(Math.random() * pool.length)];

  let text = card.text;
  const otherPlayers = shuffle(players.filter(p => p !== currentPlayer));

  if (text.includes('{player1}')) {
    text = text.replace(/{player1}/g, otherPlayers[0] ?? 'Jugador de la derecha');
  }
  if (text.includes('{player2}')) {
    text = text.replace(/{player2}/g, otherPlayers[1] ?? otherPlayers[0] ?? 'Jugador de la izquierda');
  }

  return { ...card, text };
};
