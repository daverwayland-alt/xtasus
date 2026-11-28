import { drawTool } from '@/features/game/engine/abilities';
import { DARE_STREAK_GOAL } from '@/features/game/content/abilities';

/* Racha de retos: cada DARE_STREAK_GOAL retos cumplidos seguidos regala un cóctel al azar (sin tope). */
/**
 * awardDareStreak — Registra un reto superado y otorga un comodín al completar la racha.
 * @param {Object<string, number>} streaks Rachas de retos superados por participante.
 * @param {object} tools Colección o inventario de comodines utilizado.
 * @param {string} pid Identificador del participante que origina la acción.
 * @param {object} [contentConfig] Configuración del catálogo.
 * @returns {object} Rachas e inventario resultantes, con el premio si se otorgó.
 */
export function awardDareStreak(streaks, tools, pid, contentConfig) {
  const next = (streaks[pid] || 0) + 1;
  if (next < DARE_STREAK_GOAL) return { streaks: { ...streaks, [pid]: next }, tools, reward: null };
  const reward = drawTool(contentConfig);
  return {
    streaks: { ...streaks, [pid]: 0 },
    tools: { ...tools, [pid]: [...(tools[pid] || []), reward] },
    reward,
  };
}

/**
 * resetDareStreak — Reinicia la racha de retos de un participante.
 * @param {Object<string, number>} streaks Rachas de retos superados por participante.
 * @param {string} pid Identificador del participante que origina la acción.
 * @returns {object} Mapa de rachas con el contador del participante reiniciado.
 */
export function resetDareStreak(streaks, pid) {
  return streaks[pid] ? { ...streaks, [pid]: 0 } : streaks;
}
