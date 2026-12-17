import { randomInt, randomUUID } from 'node:crypto';
import { syncBasta } from '@/features/basta/server';
import { initPlayerLives } from '../engine/lives';
import { catalogSnapshot, getCatalog } from './catalog-store';
import { database, transaction } from './database';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const active = "updated_at >= now() - interval '6 hours'";

function initialState(id, basta) {
  return {
    id,
    status: 'lobby',
    ...(basta ? { basta } : {}),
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

export async function createGame(ownerToken, basta) {
  return transaction(database(), async db => {
    const catalog = await getCatalog(db);
    await db.query(`DELETE FROM xtasis_rooms WHERE updated_at < now() - interval '6 hours'`);
    for (let attempt = 0; attempt < 20; attempt++) {
      const id = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join('');
      const state = initialState(id, basta);
      const result = await db.query(
        'INSERT INTO xtasis_rooms (id, owner_token, state) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [id, ownerToken, state],
      );
      if (result.rowCount) return { ...state, ...catalog, roomRevision: 0 };
    }
    throw new Error('Unable to allocate room code');
  });
}

export async function readRoom(id) {
  const { rows: [row] } = await database().query(`
    SELECT room.state, room.revision AS room_revision, catalog.base, catalog.changes, catalog.revision
    FROM xtasis_rooms room CROSS JOIN xtasis_catalog catalog
    WHERE room.id = $1 AND catalog.id = 1 AND room.${active}
  `, [id]);
  if (!row) return null;
  const game = { ...row.state, ...catalogSnapshot(row), roomRevision: row.room_revision };
  if (!bastaDeadlineReached(game.basta)) return game;
  return withGame(id, game => game);
}

function bastaDeadlineReached(basta) {
  if (!basta) return false;
  const deadline = basta.phase === 'writing' ? basta.endsAt
    : basta.stageEndsAt ?? basta.review?.endsAt ?? basta.interlude?.endsAt;
  return deadline != null && deadline <= Date.now();
}

export function withGame(id, operation) {
  return transaction(database(), async db => {
    const { rows: [room] } = await db.query(
      `SELECT state, owner_token, members, revision FROM xtasis_rooms WHERE id = $1 AND ${active} FOR UPDATE`, [id],
    );
    if (!room) return operation(null);
    const catalog = await getCatalog(db);
    let state = room.state;
    let revision = room.revision;
    const current = () => ({ ...state, ...catalog, roomRevision: revision });
    const updateGame = updates => {
      state = { ...state, ...updates, id, updatedAt: Math.max(Date.now(), state.updatedAt + 1) };
      revision = room.revision + 1;
      return current();
    };
    const game = syncBasta(id, current, (_, updates) => updateGame(updates), false);
    const result = await operation(game, updateGame, room.owner_token, db, room.members);
    if (state !== room.state) {
      await db.query(`
        UPDATE xtasis_rooms SET state = $2, updated_at = now(), revision = $3, members = $4 WHERE id = $1
      `, [id, state, revision, room.members]);
    }
    return result;
  });
}

export function joinGame(game, player, updateGame) {
  if (typeof player?.name !== 'string' || !player.name.trim()) return { error: 'Escribe un nombre.' };
  if (game.status !== 'lobby') return { error: 'La partida ya empezó.' };
  if (game.players.length >= 8) return { error: 'La sala está llena (máx. 8).' };

  const existing = game.players.find(p => p.name.toLowerCase() === player.name.toLowerCase());
  if (existing) return { error: 'El nombre ya está en uso en esta sala.' };

  const newPlayer = {
    id: randomUUID(),
    name: player.name,
    avatar: player.avatar || '👽',
    isHost: game.players.length === 0,
  };

  const players = [...game.players, newPlayer];
  const updated = updateGame({
    players,
    playerLives: initPlayerLives(players),
    revanchaUsed: { ...game.revanchaUsed, [newPlayer.id]: false },
  });
  return { game: updated, player: newPlayer };
}
