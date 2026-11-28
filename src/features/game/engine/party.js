/* ═══════════════════════════════════════════════════════════
   MOTOR DE MODOS DE FIESTA (lado servidor)
   Devuelve { updates } para aplicar con updateGame, o { error }.
   ═══════════════════════════════════════════════════════════ */
import { contentPool } from '@/features/game/content/configuration';
import { HEAT_MAX } from '@/features/game/content/special-modes';
import { getAlivePlayers, loseLife } from '@/features/game/engine/lives';

const CHAOS_EVERY_TURNS = 7;
const WATER_EVERY_TURNS = 11;
const BOMB_MIN_MS = 14000;
const BOMB_MAX_MS = 32000;

/* Mini-juegos que ocupan la mesa (solo uno a la vez). */
const MINI_KEYS = ['mlt', 'nhie', 'bomb', 'reflex', 'bottle', 'paranoia', 'hotSeat', 'auction', 'impostor'];
/**
 * anyMiniGame — Indica si hay un minijuego activo en el estado de sala.
 * @param {object} game Instantánea de la sala.
 * @returns {boolean} Resultado de la comprobación.
 */
export const anyMiniGame = game => MINI_KEYS.some(k => !!game[k]);
/**
 * closeAllMini — Prepara el cierre de todos los estados de minijuego.
 *
 * Sin parámetros.
 * @returns {object} Parche que restablece los minijuegos a null.
 */
const closeAllMini = () => Object.fromEntries(MINI_KEYS.map(k => [k, null]));

/**
 * pick — Selecciona un elemento aleatorio de la colección.
 * @param {Array} arr Colección de origen.
 * @returns {*} Elemento seleccionado o undefined si la colección está vacía.
 */
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
/**
 * shuffle — Devuelve la colección en orden aleatorio según el algoritmo local.
 * @param {Array} arr Colección de origen.
 * @returns {Array} Colección en el orden aleatorio obtenido.
 */
const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
/**
 * uid — Construye un identificador breve para distinguir eventos.
 *
 * Sin parámetros.
 * @returns {string} Clave temporal para distinguir sucesos.
 */
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * bump — Incrementa un contador de estadísticas del participante.
 * @param {object} stats Contadores globales y por participante.
 * @param {string} pid Identificador del participante que origina la acción.
 * @param {string} key Clave de la opción o estadística que cambia.
 * @param {number} [n] Cantidad que se agrega al contador.
 * @returns {object} Estadísticas con el contador actualizado del participante.
 */
export function bump(stats, pid, key, n = 1) {
  const perPlayer = { ...(stats?.perPlayer || {}) };
  perPlayer[pid] = { ...(perPlayer[pid] || {}), [key]: (perPlayer[pid]?.[key] || 0) + n };
  return { ...stats, perPlayer };
}

/* Almas gemelas vigentes (Copa para dos / evento de vínculo). */
/**
 * activeBonds — Devuelve los vínculos vigentes tras aplicar cambios pendientes.
 * @param {object} game Instantánea de la sala.
 * @param {object} [updates] Parche de estado acumulado para la sala.
 * @returns {object[]} Vínculos que siguen vigentes en el turno evaluado.
 */
function activeBonds(game, updates = {}) {
  const turn = updates.turnCount ?? game.turnCount ?? 0;
  return (updates.bonds ?? game.bonds ?? []).filter(b => b.until > turn);
}

/* Suma tragos al contador compartido. Si el jugador tiene alma gemela, ella bebe lo mismo. */
/**
 * addDrinks — Actualiza el contador y propaga el incremento a un participante vinculado.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {string} pid Identificador del participante que origina la acción.
 * @param {number} [n] Cantidad que se agrega al contador.
 * @returns {object} Parche con contadores y estadísticas actualizados.
 */
export function addDrinks(game, updates, pid, n = 1) {
  if (!pid || n <= 0) return updates;
  const drinks = { ...(updates.drinks ?? game.drinks ?? {}) };
  let stats = updates.stats ?? game.stats;
  /**
   * hit — Registra el incremento de tragos y estadísticas para el participante.
   * @param {string} id Identificador del registro consultado.
   * @param {number} k Cantidad aplicada en la operación puntual.
   * @returns {void} Sin valor de retorno.
   */
  const hit = (id, k) => {
    drinks[id] = (drinks[id] || 0) + k;
    stats = bump(stats, id, 'drinks', k);
  };
  hit(pid, n);
  activeBonds(game, updates).forEach(b => {
    if (b.a === pid) hit(b.b, n);
    else if (b.b === pid) hit(b.a, n);
  });
  updates.drinks = drinks;
  updates.stats = stats;
  return addHeat(game, updates, 2 * n);
}

/* Termómetro de la fiesta: al llegar a HEAT_MAX estalla el clímax (sube de nivel + reto para todos). */
/**
 * addHeat — Aumenta el calor y prepara el reto colectivo al llegar al umbral.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {number} n Cantidad que se agrega al contador.
 * @returns {object} Parche con calor actualizado y, si corresponde, el reto colectivo.
 */
export function addHeat(game, updates, n) {
  const cur = updates.heat ?? game.heat ?? 0;
  const next = cur + n;
  if (next < HEAT_MAX || updates.climax || game.climax) {
    updates.heat = Math.min(HEAT_MAX, next);
    return updates;
  }
  const level = updates.currentLevel ?? game.currentLevel ?? 1;
  const opts = game.partyOptions || {};
  updates.heat = 0;
  updates.climaxCount = (game.climaxCount || 0) + 1;
  if (opts.autoLevel !== false && level < 3) updates.currentLevel = level + 1;
  updates.climax = { dare: pick(contentPool(game.contentConfig, 'climax')), startedAt: Date.now(), key: uid(), levelUp: opts.autoLevel !== false && level < 3 };
  return updates;
}

/**
 * assignMissions — Distribuye una misión secreta por participante.
 * @param {object[]} players Participantes de la mesa.
 * @param {object} [contentConfig] Configuración del catálogo.
 * @returns {object} Mapa con una misión para cada participante.
 */
export function assignMissions(players, contentConfig) {
  const pool = shuffle(contentPool(contentConfig, 'missions'));
  const out = {};
  players.forEach((p, i) => {
    out[p.id] = { text: pool[i % pool.length], done: false };
  });
  return out;
}

/* Inyecta caos / pausa de agua cuando avanza el contador de turnos. */
/**
 * injectEvents — Añade eventos de caos o pausa de agua cuando se cumple la cadencia.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @returns {object} Parche con los eventos periódicos que corresponden.
 */
export function injectEvents(game, updates) {
  const turn = updates.turnCount ?? game.turnCount ?? 0;
  const opts = game.partyOptions || {};
  if (turn <= 0 || turn === game.turnCount) return updates;

  if (opts.water !== false && turn % WATER_EVERY_TURNS === 0) {
    updates.waterBreak = { startedAt: Date.now(), line: pick(contentPool(game.contentConfig, 'water')), acks: {} };
  } else if (opts.chaos !== false && turn % CHAOS_EVERY_TURNS === 0 && !game.chaos) {
    updates.chaos = { ...pick(contentPool(game.contentConfig, 'chaos')), startedAt: Date.now(), key: uid() };
  }
  return updates;
}

/**
 * handleParty — Procesa el menú grupal, reglas, votaciones y modos clásicos de la sala.
 * @param {object} game Estado actual de la sala.
 * @param {object} body Acción y argumentos de la petición.
 * @param {object} helpers Operaciones compartidas de resolución, incluida la eliminación.
 * @returns {(object|null)} Parche de estado, error de validación o null si la acción no corresponde al módulo.
 */
export function handleParty(game, body, helpers) {
  const { action, playerId: pid } = body;
  const alive = getAlivePlayers(game.players, game.playerLives || {});
  const isHost = game.players.find(p => p.id === pid)?.isHost;

  switch (action) {
    /* ─────────── Reacciones en vivo ─────────── */
    case 'react': {
      if (!pid || !body.emoji) return { error: 'Reacción inválida' };
      const reactions = [...(game.reactions || []), { id: uid(), pid, emoji: String(body.emoji).slice(0, 4), t: Date.now() }].slice(-16);
      return { updates: addHeat(game, { reactions, stats: bump(game.stats, pid, 'reactions') }, 0.5) };
    }

    /* ─────────── Contador de tragos compartido ─────────── */
    case 'drink': {
      const target = body.targetId || pid;
      if (!game.players.some(p => p.id === target)) return { error: 'Jugador inválido' };
      const delta = body.delta > 0 ? 1 : -1;
      const cur = game.drinks?.[target] || 0;
      const next = Math.max(0, cur + delta);
      if (next === cur) return { updates: {} };
      if (delta > 0) return { updates: addDrinks(game, {}, target, 1) };
      return {
        updates: {
          drinks: { ...(game.drinks || {}), [target]: next },
          stats: bump(game.stats, target, 'drinks', next - cur),
        },
      };
    }

    /* ─────────── Confesionario anónimo ─────────── */
    case 'submitConfession': {
      const text = String(body.text || '').trim().slice(0, 160);
      if (!text) return { error: 'Escribe algo' };
      if ((game.customCards || []).length >= 60) return { error: 'El confesionario está lleno' };
      const type = body.type === 'truth' ? 'truth' : 'dare';
      const card = { id: `anon_${uid()}`, type, text, level: 1, custom: true, anon: true };
      return { updates: { customCards: [...(game.customCards || []), card] } };
    }

    /* ─────────── Leyes del juego ─────────── */
    case 'addRule': {
      const text = String(body.text || '').trim().slice(0, 90);
      if (!text) return { error: 'Escribe la ley' };
      const rules = [...(game.rules || []), { id: uid(), text, by: pid }].slice(-5);
      return { updates: { rules } };
    }
    case 'removeRule': {
      if (!isHost) return { error: 'Solo el host puede derogar leyes' };
      return { updates: { rules: (game.rules || []).filter(r => r.id !== body.ruleId) } };
    }

    /* ─────────── Opciones (host) ─────────── */
    case 'setPartyOptions': {
      if (!isHost) return { error: 'Solo el host' };
      return { updates: { partyOptions: { ...(game.partyOptions || {}), ...(body.options || {}) } } };
    }

    /* ─────────── Caos / agua ─────────── */
    case 'chaosDismiss':
      return { updates: { chaos: null } };
    case 'triggerChaos': {
      if (!isHost) return { error: 'Solo el host' };
      return { updates: { chaos: { ...pick(contentPool(game.contentConfig, 'chaos')), startedAt: Date.now(), key: uid() } } };
    }
    case 'waterAck': {
      const wb = game.waterBreak;
      if (!wb) return { updates: {} };
      const acks = { ...wb.acks, [pid]: true };
      const done = alive.every(p => acks[p.id]);
      return { updates: { waterBreak: done ? null : { ...wb, acks } } };
    }
    case 'waterDone':
      return { updates: { waterBreak: null } };

    /* ─────────── Misiones secretas ─────────── */
    case 'missionDone': {
      const m = game.missions?.[pid];
      if (!m || m.done) return { updates: {} };
      return {
        updates: {
          missions: { ...game.missions, [pid]: { ...m, done: true } },
          stats: bump(game.stats, pid, 'missions'),
        },
      };
    }

    /* ─────────── ¿Quién es más probable? ─────────── */
    case 'startMlt': {
      if (anyMiniGame(game)) return { error: 'Ya hay un mini-juego activo' };
      const prompt = pick(contentPool(game.contentConfig, 'mlt'));
      return { updates: { mlt: { prompt, votes: {}, phase: 'vote', startedAt: Date.now() }, currentCard: null } };
    }
    case 'mltVote': {
      const m = game.mlt;
      if (!m || m.phase !== 'vote') return { updates: {} };
      const votes = { ...m.votes, [pid]: body.targetId };
      if (!alive.every(p => votes[p.id])) return { updates: { mlt: { ...m, votes } } };

      const counts = {};
      Object.values(votes).forEach(t => (counts[t] = (counts[t] || 0) + 1));
      const max = Math.max(...Object.values(counts));
      const winnerIds = Object.keys(counts).filter(k => counts[k] === max);
      let stats = game.stats;
      winnerIds.forEach(w => (stats = bump(stats, w, 'mltVotes', max)));
      return { updates: addHeat(game, { mlt: { ...m, votes, phase: 'result', result: { counts, winnerIds } }, stats }, 6) };
    }

    /* ─────────── Yo nunca ─────────── */
    case 'startNhie': {
      if (anyMiniGame(game)) return { error: 'Ya hay un mini-juego activo' };
      return { updates: { nhie: { prompt: pick(contentPool(game.contentConfig, 'nhie')), answers: {}, phase: 'answer', startedAt: Date.now() }, currentCard: null } };
    }
    case 'nhieAnswer': {
      const n = game.nhie;
      if (!n || n.phase !== 'answer') return { updates: {} };
      const answers = { ...n.answers, [pid]: !!body.did };
      if (!alive.every(p => p.id in answers)) return { updates: { nhie: { ...n, answers } } };
      const drinkers = Object.keys(answers).filter(k => answers[k]);
      return { updates: addHeat(game, { nhie: { ...n, answers, phase: 'result', result: { drinkers } } }, 6) };
    }

    /* ─────────── Papa caliente (bomba) ─────────── */
    case 'startBomb': {
      if (anyMiniGame(game)) return { error: 'Ya hay un mini-juego activo' };
      if (alive.length < 2) return { error: 'Faltan jugadores' };
      const holder = pid && alive.find(p => p.id === pid) ? pid : pick(alive).id;
      const fuse = BOMB_MIN_MS + Math.random() * (BOMB_MAX_MS - BOMB_MIN_MS);
      return {
        updates: {
          bomb: {
            holderId: holder,
            category: pick(contentPool(game.contentConfig, 'bomb')),
            startedAt: Date.now(),
            explodesAt: Date.now() + fuse,
            passes: 0,
            phase: 'live',
            history: [holder],
          },
          currentCard: null,
        },
      };
    }
    case 'bombPass': {
      const b = game.bomb;
      if (!b || b.phase !== 'live' || b.holderId !== pid) return { updates: {} };
      if (Date.now() >= b.explodesAt) return { updates: {} };
      if (!body.targetId || body.targetId === pid) return { error: 'Elige a otro jugador' };
      return { updates: { bomb: { ...b, holderId: body.targetId, passes: b.passes + 1, history: [...b.history, body.targetId] } } };
    }
    case 'bombCheck': {
      const b = game.bomb;
      if (!b || b.phase !== 'live' || Date.now() < b.explodesAt) return { updates: {} };
      let lives = loseLife({ ...game.playerLives }, b.holderId, 1);
      let updates = {
        bomb: { ...b, phase: 'boom', loserId: b.holderId },
        playerLives: lives,
        stats: bump(game.stats, b.holderId, 'bombs'),
      };
      updates = helpers.checkElimination({ ...game, stats: updates.stats }, lives, b.holderId, updates);
      return { updates };
    }

    /* ─────────── Cerrar mini-juegos ─────────── */
    case 'partyClose': {
      if (!anyMiniGame(game)) return { updates: {} };
      return { updates: closeAllMini() };
    }

    default:
      return null;
  }
}

/* ── Premios de la noche (se calculan en cliente y servidor con la misma lógica) ── */
/**
 * computeAwards — Calcula premios del resumen a partir de las estadísticas.
 * @param {object[]} players Participantes de la mesa.
 * @param {object} stats Contadores globales y por participante.
 * @param {object[]} defs Definiciones de premios que se calculan.
 * @returns {object[]} Premios calculados con sus participantes ganadores.
 */
export function computeAwards(players, stats, defs) {
  const per = stats?.perPlayer || {};
  const out = [];
  defs.forEach(def => {
    let best = null;
    let bestN = 0;
    players.forEach(p => {
      const n = per[p.id]?.[def.key] || 0;
      if (n > bestN) {
        best = p;
        bestN = n;
      }
    });
    if (best) out.push({ ...def, player: best, value: bestN });
  });
  return out;
}
