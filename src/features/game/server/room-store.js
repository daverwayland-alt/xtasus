// Store en memoria (requiere un servidor Node persistente — no serverless).
// globalThis evita que HMR reinicie el estado en desarrollo.
import { initPlayerLives } from '../engine/lives';

const g = globalThis;

if (!g.xtasisGames) g.xtasisGames = {};
if (!g.xtasisSubs) g.xtasisSubs = {};
const contentOwners = g.xtasisContentOwners ??= new Map();
const bastaMembers = g.xtasisBastaMembers ??= new Map();

/* ── Pub/Sub para SSE ── */
/**
 * subscribe — Registra un observador y devuelve una función para cancelarlo.
 * @param {string} id Código de la sala.
 * @param {Function} fn Observador que recibe cada instantánea de sala.
 * @returns {Function} Función que retira el observador.
 */
export function subscribe(id, fn) {
  (g.xtasisSubs[id] ||= new Set()).add(fn);
  return () => {
    g.xtasisSubs[id]?.delete(fn);
    if (g.xtasisSubs[id]?.size === 0) delete g.xtasisSubs[id];
  };
}

/**
 * notify — Envía la instantánea de la sala a los observadores conectados.
 * @param {string} id Código de la sala.
 * @returns {void} Sin valor de retorno.
 */
function notify(id) {
  const game = g.xtasisGames[id];
  if (!game) return;
  g.xtasisSubs[id]?.forEach(fn => {
    try {
      fn(game);
    } catch {}
  });
}

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I para evitar confusión

/**
 * newId — Genera un código de cuatro caracteres de invitación.
 *
 * Sin parámetros.
 * @returns {string} Código de cuatro caracteres.
 */
export const newId = () => {
  let id = '';
  for (let i = 0; i < 4; i++) id += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  return id;
};

/* Limpia salas inactivas (6 h) para no crecer sin límite */
/**
 * sweep — Retira salas que superaron la ventana de inactividad.
 *
 * Sin parámetros.
 * @returns {void} Sin valor de retorno.
 */
function sweep() {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const id of Object.keys(g.xtasisGames)) {
    if ((g.xtasisGames[id].updatedAt ?? 0) < cutoff) {
      delete g.xtasisGames[id];
      contentOwners.delete(id);
      bastaMembers.delete(id);
    }
  }
}

/**
 * createGame — Crea y guarda el estado inicial de una sala con un código disponible.
 *
 * @param {object} contentConfig Catálogo inicial.
 * @param {string} ownerToken Credencial privada del navegador que creó la sala.
 * @returns {object} Estado inicial de la sala registrada.
 */
export function buildRoom(id, contentConfig, basta) {
  return {
    id,
    status: 'lobby',
    ...(basta ? { basta } : {}),
    contentConfig,
    contentRevision: 0,
    players: [],
    currentLevel: 1,
    currentTurnPlayerId: null,
    currentCard: null,
    playedCards: [],
    turnCount: 0,

    playerLives: {},
    revanchaUsed: {},
    eliminatedOrder: [],
    winnerId: null,

    playerTools: {},
    playerDareStreak: {},
    playerEffects: {},
    lastToolEffect: null,

    lightningMode: false,
    goldenCardsLeft: 2,
    playerGoldenCards: {},

    voteState: null,
    duelState: null,
    revanchaState: null,
    pendingCardType: null,

    lastCompletedCard: null,
    stats: { cardsPlayed: 0, skips: 0, votesFailed: 0, perPlayer: {} },

    /* ── v3: modos de fiesta ── */
    customCards: [],
    rules: [], // [{ id, text, by }]
    mlt: null, // "¿Quién es más probable?"
    nhie: null, // "Yo nunca"
    bomb: null, // "Papa caliente"
    chaos: null, // evento de caos activo
    waterBreak: null, // pausa de agua
    missions: {}, // { [pid]: { text, done } }
    reactions: [], // [{ id, pid, emoji, t }]
    drinks: {}, // contador de tragos compartido { [pid]: n }
    partyOptions: { chaos: true, water: true, punish: true, happy: true, bonds: true, autoLevel: true },

    /* ── v3.1 ── */
    questionCount: 0, // verdades consecutivas en la mesa
    forcedDarePending: false, // el próximo turno es reto obligatorio
    twistChoice: null, // { pid, card, options[3] } — elegir carta complemento
    lastTwist: null,
    punish: null, // ruleta de castigo
    heat: 0, // termómetro de la fiesta (0-100)
    climax: null, // reto de clímax para toda la mesa
    climaxCount: 0,
    happyHour: null, // { startedAt, endsAt }
    bonds: [], // almas gemelas [{ a, b, until }]
    bondAnnounce: null,
    reflex: null,
    bottle: null,
    paranoia: null,
    hotSeat: null,
    auction: null,
    impostor: null,

    updatedAt: Date.now(),
  };
}

export const createGame = (contentConfig = {}, ownerToken, basta) => {
  sweep();
  let id = newId();
  while (g.xtasisGames[id]) id = newId();
  const state = buildRoom(id, contentConfig, basta);
  g.xtasisGames[id] = state;
  if (ownerToken) contentOwners.set(id, ownerToken);
  return state;
};

/**
 * isContentOwner — Comprueba la credencial privada de edición de la sala.
 * @param {string} id Código de invitación.
 * @param {string} token Credencial recibida del navegador.
 * @returns {boolean} Indica si el navegador creó la sala.
 */
export const isContentOwner = (id, token) => Boolean(token && contentOwners.get(id) === token);

export function registerBastaMember(roomId, playerId) {
  const token = crypto.randomUUID();
  if (!bastaMembers.has(roomId)) bastaMembers.set(roomId, new Map());
  bastaMembers.get(roomId).set(token, playerId);
  return token;
}

export function getBastaMember(game, token) {
  const playerId = bastaMembers.get(game.id)?.get(token);
  return game.players.find(player => player.id === playerId);
}

/**
 * getGame — Lee la sala asociada a un código de invitación.
 * @param {string} id Código de la sala.
 * @returns {(object|null)} Estado de la sala o null si el código no existe.
 */
export const getGame = id => g.xtasisGames[id] || null;

/**
 * updateGame — Integra un parche, actualiza la hora de actividad y notifica a los suscriptores.
 * @param {string} id Código de la sala.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @returns {(object|null)} Estado actualizado o null si la sala no existe.
 */
export const updateGame = (id, updates) => {
  if (!g.xtasisGames[id]) return null;
  g.xtasisGames[id] = { ...g.xtasisGames[id], ...updates, updatedAt: Date.now() };
  notify(id);
  return g.xtasisGames[id];
};

/**
 * joinGame — Añade al participante a la sala y actualiza las vidas de inicio.
 * @param {string} gameId Código de invitación de la sala.
 * @param {object} player Registro del participante.
 * @returns {(object|null)} Estado actualizado con el participante o null si la sala no existe.
 */
export function addPlayer(game, player) {
  if (!game) return null;
  if (game.status !== 'lobby') return { error: 'La partida ya empezó.' };
  if (game.players.length >= 8) return { error: 'La sala está llena (máx. 8).' };
  if (typeof player?.name !== 'string' || !player.name.trim()) return { error: 'Escribe tu nombre.' };

  const existing = game.players.find(p => p.name.toLowerCase() === player.name.toLowerCase());
  if (existing) return { error: 'El nombre ya está en uso en esta sala.' };

  const newPlayer = {
    id: crypto.randomUUID(),
    name: player.name,
    avatar: player.avatar || '👽',
    isHost: game.players.length === 0,
  };

  const players = [...game.players, newPlayer];
  return {
    player: newPlayer,
    updates: { players, playerLives: initPlayerLives(players), revanchaUsed: { ...game.revanchaUsed, [newPlayer.id]: false } },
  };
}

export const joinGame = (gameId, input) => {
  const result = addPlayer(getGame(gameId), input);
  if (!result || result.error) return result;
  return { game: updateGame(gameId, result.updates), player: result.player };
};
