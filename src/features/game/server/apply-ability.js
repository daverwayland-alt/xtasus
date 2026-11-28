import { loseLife, gainLife } from '@/features/game/engine/lives';
import { MAX_LIVES } from '@/features/game/engine/rules';
import { applyExtraTool } from '@/features/game/engine/special-modes';
import { contentPool } from '@/features/game/content/configuration';
import { drawTool } from '@/features/game/engine/abilities';
import { getRandomCard } from '@/features/game/engine/draw-card';

/**
 * pickOne — Elige un elemento al azar del catálogo de eventos.
 * @param {Array} arr Colección de origen.
 * @returns {*} Elemento seleccionado o undefined si la colección está vacía.
 */
const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];
const toolHelpers = {
  /**
   * bombCategory — Selecciona una categoría para la bomba activada por comodín.
   *
   * @param {object} game Estado de la sala.
   * @returns {string} Categoría elegida del catálogo.
   */
  bombCategory: game => pickOne(contentPool(game.contentConfig, 'bomb')),
  /**
   * chaosEvent — Selecciona el evento de caos que activa el comodín.
   *
   * @param {object} game Estado de la sala.
   * @returns {object} Definición de evento elegida del catálogo.
   */
  chaosEvent: game => pickOne(contentPool(game.contentConfig, 'chaos')),
};

/**
 * applyToolEffects — Aplica un comodín en una sala y entrega el parche de efectos sin escribir el almacén.
 * @param {object} game Instantánea de la sala.
 * @param {object} tool Comodín con identidad, efecto y reglas de uso.
 * @param {string} pid Identificador del participante que origina la acción.
 * @param {(string|null)} targetId Identificador del destinatario cuando corresponde.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @returns {object} Parche de vidas, efectos, inventario u otros campos según el comodín.
 */
export function applyToolEffects(game, tool, pid, targetId, updates) {
  const lives = { ...(updates.playerLives || game.playerLives || {}) };
  const effects = { ...(updates.playerEffects || game.playerEffects || {}) };
  const currentTools = updates.playerTools || JSON.parse(JSON.stringify(game.playerTools || {}));

  switch (tool.effect) {
    case 'gain_life':
      updates.playerLives = gainLife(lives, pid, 1);
      break;
    case 'heal_life':
      if (targetId) updates.playerLives = gainLife(lives, targetId, 1);
      break;
    case 'curse_life':
      if (targetId) updates.playerLives = loseLife(lives, targetId, 1);
      break;
    case 'free_pass':
      effects[pid] = { ...(effects[pid] || {}), freePass: true };
      updates.playerEffects = effects;
      break;
    case 'nullify_dare':
      if (targetId && game.currentTurnPlayerId === targetId) {
        updates.currentCard = null;
      }
      break;
    case 'redirect_dare':
      if (targetId && game.currentCard) {
        updates.currentTurnPlayerId = targetId;
      }
      break;
    case 'mirror_dare':
      effects[pid] = { ...(effects[pid] || {}), mirrorActive: true };
      updates.playerEffects = effects;
      break;
    case 'steal_tool':
      if (targetId) {
        const targetList = currentTools[targetId] || [];
        if (targetList.length > 0) {
          const idx = Math.floor(Math.random() * targetList.length);
          const stolen = targetList[idx];
          currentTools[targetId] = targetList.filter(t => t.id !== stolen.id);
          currentTools[pid] = [...(currentTools[pid] || []), stolen];
        }
        updates.playerTools = currentTools;
      }
      break;
    case 'double_penalty':
      if (targetId) {
        effects[targetId] = { ...(effects[targetId] || {}), doublePenalty: true };
        updates.playerEffects = effects;
      }
      break;
    case 'amnesia':
      updates.playedCards = [];
      break;
    case 'swap_turn':
      if (targetId) {
        updates.currentTurnPlayerId = targetId;
        updates.currentCard = null;
      }
      break;
    case 'revive':
      if (targetId && (lives[targetId] ?? 0) <= 0) {
        updates.playerLives = { ...lives, [targetId]: MAX_LIVES };
        updates.eliminatedOrder = (updates.eliminatedOrder || game.eliminatedOrder || []).filter(id => id !== targetId);
        effects[targetId] = {};
        updates.playerEffects = effects;
      }
      break;
    case 'gift_tool':
      if (targetId) {
        const extra = [drawTool(game.contentConfig)];
        currentTools[targetId] = [...(currentTools[targetId] || []), ...extra];
        updates.playerTools = currentTools;
      }
      break;
    case 'force_duel': {
      if (!targetId) break;
      const level = game.currentLevel;
      const names = game.players.map(p => p.name);
      const card = getRandomCard(level, 'dare', names, game.players.find(player => player.id === pid)?.name, game.playedCards || [], game.customCards || [], game.contentConfig);
      updates.duelState = {
        player1Id: pid,
        player2Id: targetId,
        card,
        votes: {},
        phase: 'active',
        startedAt: Date.now(),
      };
      updates.currentCard = null;
      break;
    }
    case 'turbo':
      if (targetId) {
        effects[targetId] = { ...(effects[targetId] || {}), turbo: true };
        updates.playerEffects = effects;
      }
      break;
    case 'force_truth':
      if (targetId) {
        effects[targetId] = { ...(effects[targetId] || {}), forceTruthLevel: 3 };
        updates.playerEffects = effects;
      }
      break;
    case 'silence':
      if (targetId) {
        effects[targetId] = { ...(effects[targetId] || {}), silence: true };
        updates.playerEffects = effects;
      }
      break;
    case 'life_shield':
      effects[pid] = { ...(effects[pid] || {}), immuneTurns: 2 };
      updates.playerEffects = effects;
      break;
    case 'choose_card':
      if (targetId) {
        updates.pendingCardType = { chooserId: pid, targetId, type: null };
      }
      break;
    case 'alliance':
      if (targetId) {
        effects[pid] = { ...(effects[pid] || {}), allianceWith: targetId };
        effects[targetId] = { ...(effects[targetId] || {}), allianceWith: pid };
        updates.playerEffects = effects;
      }
      break;
    default:
      return applyExtraTool(game, tool, pid, targetId, updates, toolHelpers);
  }

  return updates;
}
