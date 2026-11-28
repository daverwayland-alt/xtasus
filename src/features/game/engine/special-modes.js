import { contentPool } from '@/features/game/content/configuration';
import { nextTruthStreak } from '@/features/game/engine/rules';
/* ═══════════════════════════════════════════════════════════
   MOTOR v3.1 (lado servidor): reto obligatorio con cartas complemento,
   ruleta de castigo, clímax, hora feliz, almas gemelas y los modos
   Reflejos · Botella · Paranoia · Silla caliente · Subasta · Impostor.
   Devuelve { updates } para aplicar con updateGame, o { error }, o null.
   ═══════════════════════════════════════════════════════════ */
import { getRandomCard } from '@/features/game/engine/draw-card';
import { drawTool } from '@/features/game/engine/abilities';
import {
  HAPPY_HOUR_MS, BOND_TURNS, REFLEX_TIMEOUT_MS, AUCTION_MS, AUCTION_EXTEND_MS,
} from '@/features/game/content/special-modes';
import { getAlivePlayers } from '@/features/game/engine/lives';
import { addDrinks, addHeat, anyMiniGame, bump } from '@/features/game/engine/party';

const BOND_EVERY_TURNS = 9;
const HAPPY_EVERY_TURNS = 16;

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
 * nameOf — Obtiene el nombre visible de un participante de la sala.
 * @param {object} game Instantánea de la sala.
 * @param {string} id Identificador del registro consultado.
 * @returns {string} Nombre visible o «Alguien».
 */
const nameOf = (game, id) => game.players.find(p => p.id === id)?.name || 'Alguien';

/**
 * happyActive — Detecta si el intervalo de hora feliz sigue vigente.
 * @param {object} game Instantánea de la sala.
 * @returns {boolean} Resultado de la comprobación.
 */
export const happyActive = game => !!game.happyHour && Date.now() < game.happyHour.endsAt;

/* ¿Al jugador le toca reto obligatorio? (3 preguntas en la mesa o un Sex on the Beach). */
/**
 * forcedDareFor — Comprueba si hay un reto obligatorio global o asignado al participante.
 * @param {object} game Instantánea de la sala.
 * @param {string} pid Identificador del participante que origina la acción.
 * @returns {boolean} Resultado de la comprobación.
 */
const forcedDareFor = (game, pid) => !!game.forcedDarePending || !!game.playerEffects?.[pid]?.forcedDare;

/* Lleva la cuenta de preguntas: cada carta de verdad nueva suma; a la tercera, el siguiente turno es reto obligatorio. */
/**
 * trackQuestions — Registra una carta nueva y activa el reto obligatorio al completar la racha.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {number} goal Umbral de verdades para habilitar un reto obligatorio.
 * @returns {object} Parche con el contador o con el reto pendiente, según la racha.
 */
export function trackQuestions(game, updates, goal) {
  const card = updates.currentCard;
  if (!card || card.id === game.currentCard?.id) return updates;
  const n = nextTruthStreak(game.questionCount, card.type);
  if (n >= goal) {
    updates.questionCount = 0;
    updates.forcedDarePending = true;
  } else {
    updates.questionCount = n;
  }
  return updates;
}

/* Ruleta de castigo tras un "no me atrevo". Los tragos se suman al girar. */
/**
 * makePunishment — Prepara una ruleta y registra la consecuencia del participante.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {string} loserId Identificador del participante que recibe la consecuencia.
 * @returns {object} Parche con la ruleta y el registro de su coste.
 */
export function makePunishment(game, updates, loserId) {
  const options = shuffle(contentPool(game.contentConfig, 'punishments')).slice(0, 8);
  const resultIdx = Math.floor(Math.random() * options.length);
  const result = options[resultIdx];
  let drinks = result.drinks || 0;
  if (happyActive(game)) drinks += 1;
  updates.punish = { loserId, options, resultIdx, startedAt: Date.now(), key: uid(), extraDrinks: drinks };
  if (drinks) updates = addDrinks({ ...game, ...updates }, updates, loserId, drinks);
  return updates;
}

/* Eventos por turno: almas gemelas y hora feliz. */
/**
 * injectExtraEvents — Añade vínculos y hora feliz según la cadencia de los turnos.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @returns {object} Parche con los eventos adicionales que corresponden al turno.
 */
export function injectExtraEvents(game, updates) {
  const turn = updates.turnCount ?? game.turnCount ?? 0;
  if (turn <= 0 || turn === game.turnCount) return updates;
  const opts = game.partyOptions || {};
  const alive = getAlivePlayers(game.players, updates.playerLives ?? game.playerLives ?? {});

  if (opts.happy !== false && turn % HAPPY_EVERY_TURNS === 0 && !happyActive(game)) {
    updates.happyHour = { startedAt: Date.now(), endsAt: Date.now() + HAPPY_HOUR_MS, key: uid() };
  } else if (opts.bonds !== false && turn % BOND_EVERY_TURNS === 0 && alive.length >= 3) {
    const [a, b] = shuffle(alive);
    updates.bonds = [...(game.bonds || []).filter(x => x.until > turn), { a: a.id, b: b.id, until: turn + BOND_TURNS, key: uid() }];
    updates.bondAnnounce = { a: a.id, b: b.id, key: uid(), startedAt: Date.now() };
  }
  return updates;
}

/* Efectos del reto obligatorio al cerrar la votación. Devuelve { keepTurn, nextCard }. */
/**
 * resolveTwistOnVote — Resuelve el complemento según el resultado de la votación.
 * @param {object} game Instantánea de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {boolean} passed Indica si se aprobó la carta mediante votación.
 * @returns {object} Resultado del complemento e información sobre la continuidad del turno.
 */
export function resolveTwistOnVote(game, updates, passed) {
  const card = game.currentCard;
  const tw = card?.twist;
  if (!tw) return { keepTurn: false };
  const pid = game.currentTurnPlayerId;
  if (tw.effect === 'reward' && passed) {
    const tools = { ...(updates.playerTools ?? game.playerTools ?? {}) };
    tools[pid] = [...(tools[pid] || []), drawTool(game.contentConfig)];
    updates.playerTools = tools;
  }
  if (tw.effect === 'risk') {
    const lives = { ...(updates.playerLives ?? game.playerLives) };
    lives[pid] = passed ? Math.min(3, (lives[pid] ?? 0) + 1) : Math.max(0, (lives[pid] ?? 0) - 1);
    updates.playerLives = lives;
  }
  if (tw.effect === 'extra' && passed) {
    const names = game.players.map(p => p.name);
    const next = getRandomCard(game.currentLevel, 'dare', names, nameOf(game, pid), [...(game.playedCards || [])], game.customCards || [], game.contentConfig);
    return { keepTurn: true, nextCard: { ...next, chained: true } };
  }
  return { keepTurn: false };
}

/**
 * handleExtras — Procesa retos obligatorios, anuncios y modos especiales.
 * @param {object} game Estado actual de la sala.
 * @param {object} body Acción y argumentos de la petición.
 * @returns {(object|null)} Parche de estado, error de validación o null si la acción no corresponde al módulo.
 */
export function handleExtras(game, body) {
  const { action, playerId: pid } = body;
  const alive = getAlivePlayers(game.players, game.playerLives || {});
  const isHost = game.players.find(p => p.id === pid)?.isHost;
  const busyErr = { error: 'Ya hay un mini-juego activo' };

  switch (action) {
    /* ═════════ Reto obligatorio + cartas complemento ═════════ */
    case 'startForcedDare': {
      if (pid !== game.currentTurnPlayerId || game.currentCard || game.twistChoice) return { updates: {} };
      if (!forcedDareFor(game, pid)) return { updates: {} };
      const names = game.players.map(p => p.name);
      const card = getRandomCard(game.currentLevel, 'dare', names, nameOf(game, pid), game.playedCards || [], game.customCards || [], game.contentConfig);
      const effects = { ...(game.playerEffects || {}) };
      const bySex = !!effects[pid]?.forcedDare;
      if (bySex) effects[pid] = { ...effects[pid], forcedDare: false };
      return {
        updates: {
          twistChoice: { pid, card, options: shuffle(contentPool(game.contentConfig, 'twists')).slice(0, 3), startedAt: Date.now(), reason: bySex && !game.forcedDarePending ? 'cocktail' : 'questions' },
          forcedDarePending: false,
          playerEffects: effects,
        },
      };
    }
    case 'pickTwist': {
      const tc = game.twistChoice;
      if (!tc || tc.pid !== pid) return { updates: {} };
      const twist = tc.options.find(o => o.id === body.twistId) || tc.options[0];
      let updates = {
        twistChoice: null,
        questionCount: 0,
        currentCard: { ...tc.card, forced: true, twist },
        playedCards: [...(game.playedCards || []), tc.card.id],
        stats: bump(game.stats, pid, 'dares'),
        lastTwist: { pid, twist, key: uid() },
      };
      if (twist.effect === 'shot') updates = addDrinks(game, updates, pid, twist.n || 1);
      return { updates: addHeat(game, updates, 5) };
    }

    /* ═════════ Cierres de anuncios ═════════ */
    case 'punishDone':
      return { updates: { punish: null } };
    case 'climaxDone':
      return { updates: { climax: null } };
    case 'bondDismiss':
      return { updates: { bondAnnounce: null } };
    case 'startHappyHour': {
      if (!isHost) return { error: 'Solo el host' };
      return { updates: { happyHour: { startedAt: Date.now(), endsAt: Date.now() + HAPPY_HOUR_MS, key: uid() } } };
    }

    /* ═════════ ¡Reflejos! ═════════ */
    case 'startReflex': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 2) return { error: 'Faltan jugadores' };
      const now = Date.now();
      return { updates: { reflex: { phase: 'wait', startedAt: now, goAt: now + 2500 + Math.random() * 3500, taps: {} } } };
    }
    case 'reflexTap': {
      const r = game.reflex;
      if (!r || r.phase !== 'wait' || r.taps[pid] !== undefined || !alive.some(p => p.id === pid)) return { updates: {} };
      const taps = { ...r.taps, [pid]: Date.now() - r.goAt };
      const done = alive.every(p => taps[p.id] !== undefined);
      return { updates: done ? resolveReflex(game, { ...r, taps }) : { reflex: { ...r, taps } } };
    }
    case 'reflexCheck': {
      const r = game.reflex;
      if (!r || r.phase !== 'wait' || Date.now() < r.goAt + REFLEX_TIMEOUT_MS) return { updates: {} };
      return { updates: resolveReflex(game, r) };
    }

    /* ═════════ Botella giratoria ═════════ */
    case 'startBottle': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 2) return { error: 'Faltan jugadores' };
      const spinner = alive.find(p => p.id === pid) || pick(alive);
      const target = pick(alive.filter(p => p.id !== spinner.id));
      const dare = pick(contentPool(game.contentConfig, 'bottle')).replace(/\{a\}/g, spinner.name).replace(/\{b\}/g, target.name);
      return {
        updates: addHeat(game, {
          bottle: { spinnerId: spinner.id, targetId: target.id, dare, turns: 4 + Math.floor(Math.random() * 3), startedAt: Date.now(), key: uid() },
        }, 6),
      };
    }

    /* ═════════ Paranoia ═════════ */
    case 'startParanoia': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 3) return { error: 'Paranoia necesita al menos 3 jugadores' };
      const asker = pick(alive);
      return { updates: { paranoia: { askerId: asker.id, question: pick(contentPool(game.contentConfig, 'paranoia')), phase: 'ask', startedAt: Date.now() } } };
    }
    case 'paranoiaPick': {
      const p = game.paranoia;
      if (!p || p.phase !== 'ask' || p.askerId !== pid || !body.targetId) return { updates: {} };
      return { updates: { paranoia: { ...p, chosenId: body.targetId, phase: 'chosen' } } };
    }
    case 'paranoiaFlip': {
      const p = game.paranoia;
      if (!p || p.phase !== 'chosen' || p.chosenId !== pid) return { updates: {} };
      const revealed = Math.random() < 0.5;
      let updates = { paranoia: { ...p, phase: 'flip', revealed, flipKey: uid() } };
      updates = addDrinks(game, updates, pid, 1);
      return { updates: addHeat(game, updates, revealed ? 8 : 3) };
    }
    case 'paranoiaPass': {
      const p = game.paranoia;
      if (!p || p.phase !== 'chosen' || p.chosenId !== pid) return { updates: {} };
      return { updates: { paranoia: { ...p, phase: 'flip', revealed: false, passed: true } } };
    }

    /* ═════════ Silla caliente ═════════ */
    case 'startHotSeat': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 2) return { error: 'Faltan jugadores' };
      const turnP = alive.find(p => p.id === game.currentTurnPlayerId);
      const target = turnP || pick(alive);
      return { updates: { hotSeat: { targetId: target.id, questions: [], submitted: {}, idx: 0, phase: 'collect', startedAt: Date.now() } } };
    }
    case 'hotSeatAsk': {
      const h = game.hotSeat;
      if (!h || h.phase !== 'collect' || pid === h.targetId || h.submitted[pid]) return { updates: {} };
      const text = String(body.text || '').trim().slice(0, 140);
      if (!text) return { error: 'Escribe una pregunta' };
      const questions = shuffle([...h.questions, { id: uid(), text }]);
      const submitted = { ...h.submitted, [pid]: true };
      const askers = alive.filter(p => p.id !== h.targetId);
      const all = askers.every(p => submitted[p.id]);
      return { updates: { hotSeat: { ...h, questions, submitted, phase: all ? 'answer' : 'collect' } } };
    }
    case 'hotSeatBegin': {
      const h = game.hotSeat;
      if (!h || h.phase !== 'collect' || !(isHost || pid === h.targetId)) return { updates: {} };
      const questions = h.questions.length ? h.questions : shuffle(contentPool(game.contentConfig, 'hotSeat')).slice(0, 3).map(text => ({ id: uid(), text, seed: true }));
      return { updates: { hotSeat: { ...h, questions, phase: 'answer' } } };
    }
    case 'hotSeatNext': {
      const h = game.hotSeat;
      if (!h || h.phase !== 'answer' || !(pid === h.targetId || isHost)) return { updates: {} };
      let updates = {};
      if (body.drink) updates = addDrinks(game, updates, h.targetId, 2);
      else updates = addHeat(game, updates, 4);
      const answered = [...(h.answered || []), body.drink ? 'drink' : 'answer'];
      const idx = h.idx + 1;
      updates.hotSeat = { ...h, idx, answered, phase: idx >= h.questions.length ? 'done' : 'answer' };
      return { updates };
    }

    /* ═════════ Subasta de la barra ═════════ */
    case 'startAuction': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 2) return { error: 'Faltan jugadores' };
      return { updates: { auction: { tool: drawTool(game.contentConfig), bid: 0, bidderId: null, history: [], endsAt: Date.now() + AUCTION_MS, phase: 'live', startedAt: Date.now() } } };
    }
    case 'auctionBid': {
      const a = game.auction;
      if (!a || a.phase !== 'live' || Date.now() >= a.endsAt || a.bidderId === pid || !alive.some(p => p.id === pid)) return { updates: {} };
      const bid = a.bid + 1;
      return {
        updates: {
          auction: { ...a, bid, bidderId: pid, history: [...a.history, { pid, bid }].slice(-6), endsAt: Math.max(a.endsAt, Date.now() + AUCTION_EXTEND_MS) },
        },
      };
    }
    case 'auctionCheck': {
      const a = game.auction;
      if (!a || a.phase !== 'live' || Date.now() < a.endsAt) return { updates: {} };
      let updates = { auction: { ...a, phase: 'sold' } };
      if (a.bidderId) {
        const tools = { ...(game.playerTools || {}) };
        tools[a.bidderId] = [...(tools[a.bidderId] || []), a.tool];
        updates.playerTools = tools;
        updates = addDrinks(game, updates, a.bidderId, a.bid);
      }
      return { updates };
    }

    /* ═════════ El Impostor ═════════ */
    case 'startImpostor': {
      if (anyMiniGame(game)) return busyErr;
      if (alive.length < 3) return { error: 'El Impostor necesita al menos 3 jugadores' };
      const w = pick(contentPool(game.contentConfig, 'impostor'));
      return { updates: { impostor: { impostorId: pick(alive).id, cat: w.cat, word: w.word, votes: {}, phase: 'clues', startedAt: Date.now() } } };
    }
    case 'impostorToVote': {
      const im = game.impostor;
      if (!im || im.phase !== 'clues') return { updates: {} };
      return { updates: { impostor: { ...im, phase: 'vote' } } };
    }
    case 'impostorVote': {
      const im = game.impostor;
      if (!im || im.phase !== 'vote' || !body.targetId || !alive.some(p => p.id === pid)) return { updates: {} };
      const votes = { ...im.votes, [pid]: body.targetId };
      if (!alive.every(p => votes[p.id])) return { updates: { impostor: { ...im, votes } } };
      const counts = {};
      Object.values(votes).forEach(t => (counts[t] = (counts[t] || 0) + 1));
      const max = Math.max(...Object.values(counts));
      const top = Object.keys(counts).filter(k => counts[k] === max);
      const caught = top.length === 1 && top[0] === im.impostorId;
      let updates = { impostor: { ...im, votes, phase: 'result', counts, caught, accusedId: top.length === 1 ? top[0] : null } };
      if (caught) updates = addDrinks(game, updates, im.impostorId, 3);
      else alive.filter(p => p.id !== im.impostorId).forEach(p => { updates = addDrinks({ ...game, ...updates }, updates, p.id, 1); });
      updates.stats = bump(updates.stats ?? game.stats, im.impostorId, caught ? 'impostorCaught' : 'impostorWins');
      return { updates: addHeat(game, updates, 8) };
    }

    default:
      return null;
  }
}

/**
 * resolveReflex — Ordena los tiempos de Reflejos y registra el resultado y las consecuencias.
 * @param {object} game Instantánea de la sala.
 * @param {object} r Estado de la ronda con los tiempos registrados.
 * @returns {object} Resultado de Reflejos y efectos sobre los participantes.
 */
function resolveReflex(game, r) {
  const alive = getAlivePlayers(game.players, game.playerLives || {});
  const taps = { ...r.taps };
  const early = alive.filter(p => taps[p.id] !== undefined && taps[p.id] < 0).map(p => p.id);
  let losers;
  if (early.length) losers = early;
  else {
    /**
     * score — Obtiene la marca del participante para clasificar su tiempo de reacción.
     * @param {string} id Identificador del registro consultado.
     * @returns {number} Tiempo almacenado o valor de respaldo para un participante sin marca.
     */
    const score = id => (taps[id] === undefined ? Infinity : taps[id]);
    const worst = Math.max(...alive.map(p => score(p.id)));
    losers = alive.filter(p => score(p.id) === worst).map(p => p.id);
  }
  const valid = alive.filter(p => taps[p.id] !== undefined && taps[p.id] >= 0);
  const winnerId = valid.length ? valid.reduce((a, b) => (taps[a.id] <= taps[b.id] ? a : b)).id : null;
  let updates = { reflex: { ...r, taps, phase: 'result', losers, winnerId, early: early.length > 0 } };
  losers.forEach(id => { updates = addDrinks({ ...game, ...updates }, updates, id, 2); });
  return addHeat(game, updates, 6);
}

/* Efectos de los cócteles v3.1 (los llama applyToolEffects del route). */
/**
 * applyExtraTool — Incorpora al estado los efectos especiales de un comodín.
 * @param {object} game Instantánea de la sala.
 * @param {object} tool Comodín con identidad, efecto y reglas de uso.
 * @param {string} pid Identificador del participante que origina la acción.
 * @param {(string|null)} targetId Identificador del destinatario cuando corresponde.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @param {object} helpers Operaciones auxiliares proporcionadas por el llamador.
 * @returns {object} Parche que incorpora el efecto especial reconocido.
 */
export function applyExtraTool(game, tool, pid, targetId, updates, helpers) {
  const lives = { ...(updates.playerLives || game.playerLives || {}) };
  switch (tool.effect) {
    case 'drink_all': {
      getAlivePlayers(game.players, lives).filter(p => p.id !== pid).forEach(p => { updates = addDrinks({ ...game, ...updates }, updates, p.id, 1); });
      return updates;
    }
    case 'shot_target':
      return targetId ? addDrinks(game, updates, targetId, 2) : updates;
    case 'heal_all': {
      const next = { ...lives };
      game.players.forEach(p => { if ((next[p.id] ?? 0) > 0) next[p.id] = Math.min(3, next[p.id] + 1); });
      updates.playerLives = next;
      return updates;
    }
    case 'steal_life': {
      if (!targetId || (lives[targetId] ?? 0) <= 0) return updates;
      const next = { ...lives, [targetId]: lives[targetId] - 1, [pid]: Math.min(3, (lives[pid] ?? 0) + 1) };
      updates.playerLives = next;
      return updates;
    }
    case 'kamikaze': {
      if (!targetId) return updates;
      updates.playerLives = { ...lives, [targetId]: Math.max(0, (lives[targetId] ?? 0) - 1), [pid]: Math.max(0, (lives[pid] ?? 0) - 1) };
      return updates;
    }
    case 'shuffle_tools': {
      const all = updates.playerTools || JSON.parse(JSON.stringify(game.playerTools || {}));
      const pool = shuffle(Object.values(all).flat());
      const holders = getAlivePlayers(game.players, lives);
      const out = Object.fromEntries(game.players.map(p => [p.id, []]));
      pool.forEach((t, i) => out[holders[i % holders.length].id].push(t));
      updates.playerTools = out;
      return updates;
    }
    case 'force_dare_target': {
      if (!targetId) return updates;
      const effects = { ...(updates.playerEffects || game.playerEffects || {}) };
      effects[targetId] = { ...(effects[targetId] || {}), forcedDare: true };
      updates.playerEffects = effects;
      return updates;
    }
    case 'start_bomb': {
      if (!targetId || anyMiniGame(game)) return updates;
      const fuse = 14000 + Math.random() * 18000;
      updates.bomb = { holderId: targetId, category: helpers.bombCategory(game), startedAt: Date.now(), explodesAt: Date.now() + fuse, passes: 0, phase: 'live', history: [targetId] };
      return updates;
    }
    case 'chaos_now':
      updates.chaos = { ...helpers.chaosEvent(game), startedAt: Date.now(), key: uid() };
      return updates;
    case 'happy_hour':
      updates.happyHour = { startedAt: Date.now(), endsAt: Date.now() + HAPPY_HOUR_MS, key: uid() };
      return updates;
    case 'bond': {
      if (!targetId) return updates;
      const turn = game.turnCount || 0;
      updates.bonds = [...(game.bonds || []).filter(b => b.until > turn && b.a !== pid && b.b !== pid), { a: pid, b: targetId, until: turn + BOND_TURNS, key: uid() }];
      updates.bondAnnounce = { a: pid, b: targetId, key: uid(), startedAt: Date.now() };
      return updates;
    }
    default:
      return updates;
  }
}
