export const MAX_LIVES = 3;
export const VOTE_DURATION_MS = 5000;
export const RETURN_DECISION_MS = 30000;
/**
 * nextTruthStreak — Incrementa la racha en una verdad y la reinicia con otro tipo de carta.
 * @param {number} count Cantidad de elementos o valor del contador.
 * @param {string} cardType Tipo de la carta incorporada a la racha.
 * @returns {number} Cuenta tras la carta nueva, con cero si se interrumpió la racha.
 */
export function nextTruthStreak(count, cardType) {
  return cardType === 'truth' ? (count || 0) + 1 : 0;
}
