import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { readRoom, joinGame, withGame } from '@/features/game/server/room-store';
import { saveCatalog } from '@/features/game/server/catalog-store';
import { getEditor } from '@/features/game/server/auth';
import { commitBasta, handleBasta, publicGame } from '@/features/basta/server';
import { getRandomTools, drawTool, buildToastText } from '@/features/game/engine/abilities';
import { TOOLS_AT_START, DARE_STREAK_GOAL } from '@/features/game/content/abilities';
import { awardDareStreak, resetDareStreak } from '@/features/game/engine/rewards';
import { loseLife, getAlivePlayers, getWinnerId } from '@/features/game/engine/lives';
import { VOTE_DURATION_MS, MAX_LIVES, RETURN_DECISION_MS } from '@/features/game/engine/rules';
import { handleParty, injectEvents, assignMissions, bump, addHeat } from '@/features/game/engine/party';
import {
  handleExtras, trackQuestions, makePunishment, injectExtraEvents, resolveTwistOnVote, happyActive,
} from '@/features/game/engine/special-modes';
import { QUESTIONS_FOR_FORCED_DARE } from '@/features/game/content/special-modes';
import { applyToolEffects } from '@/features/game/server/apply-ability';

/**
 * GET — Lee una sala existente o abre su canal de eventos según la ruta solicitada.
 * @param {Request} _req Solicitud HTTP requerida por la firma de Next.js.
 * @param {object} context Contexto del segmento de Next.js.
 * @param {Promise<{id: string}>} context.params Parámetros asíncronos del segmento de Next.js.
 * @returns {Promise<Response>} Estado en JSON, flujo SSE o respuesta de error.
 */
export async function GET(_req, { params }) {
  const { id } = await params;
  const gameId = id.toUpperCase();
  try {
    const game = await readRoom(gameId);
    if (!game) return NextResponse.json({ error: 'Juego no encontrado' }, { status: 404 });
    return NextResponse.json(publicGame(game), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'No se pudo cargar la sala. Inténtalo de nuevo.' }, { status: 503 });
  }
}

/**
 * playerName — Resuelve el nombre visible de un participante del estado de sala.
 * @param {object} game Instantánea de la sala.
 * @param {string} id Identificador del registro consultado.
 * @returns {string} Nombre registrado o «Alguien».
 */
function playerName(game, id) {
  return game.players.find(p => p.id === id)?.name || 'Alguien';
}

/**
 * checkElimination — Evalúa la caída de un participante y prepara su regreso o eliminación.
 * @param {object} game Instantánea de la sala.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @param {string} playerId Identificador del participante.
 * @param {object} updates Parche de estado acumulado para la sala.
 * @returns {object} Actualizaciones de sala. En modo local el resultado es booleano.
 */
function checkElimination(game, lives, playerId, updates) {
  if ((lives[playerId] ?? 0) > 0) return updates;

  /* Primera caída de cada jugador: se le ofrece volver con todas sus vidas. */
  const revanchaUsed = { ...(updates.revanchaUsed || game.revanchaUsed || {}) };
  if (!revanchaUsed[playerId] && getAlivePlayers(game.players, lives).length >= 1) {
    revanchaUsed[playerId] = true;
    updates.revanchaUsed = revanchaUsed;
    updates.revanchaState = { playerId, phase: 'offer', startedAt: Date.now(), expiresAt: Date.now() + RETURN_DECISION_MS };
    return updates;
  }

  const eliminated = [...(updates.eliminatedOrder || game.eliminatedOrder || [])];
  if (!eliminated.includes(playerId)) eliminated.push(playerId);
  updates.eliminatedOrder = eliminated;

  const winner = getWinnerId(game.players, lives);
  if (winner) updates.winnerId = winner;

  return updates;
}

/**
 * POST — Recibe la solicitud HTTP y crea una sala o procesa una acción del juego según la ruta.
 * @param {import('next/server').NextRequest} req Solicitud HTTP entrante.
 * @param {object} context Contexto del segmento de Next.js.
 * @param {Promise<{id: string}>} context.params Parámetros asíncronos del segmento de Next.js.
 * @returns {Promise<Response>} Respuesta HTTP con el estado, jugador o error de la operación.
 */
export async function POST(req, { params }) {
  const { id } = await params;
  const gameId = id.toUpperCase();
  const body = await req.json().catch(() => null);
  if (typeof body?.action !== 'string') return NextResponse.json({ error: 'Acción inválida.' }, { status: 400 });

  try {
    const token = req.cookies.get('xtasis_room_owner')?.value;
    const editor = body.action === 'configureContent' ? await getEditor() : null;
    return await withGame(gameId, (game, updateGame, ownerToken, db, members) => applyAction({
      game, body, updateGame, ownerToken, token, editor, db, members, req,
    }));
  } catch {
    return NextResponse.json({ error: 'No se pudo guardar el cambio. Inténtalo de nuevo.' }, { status: 503 });
  }
}

async function applyAction({ game, body, updateGame, ownerToken, token, editor, db, members, req }) {
  if (!game) return NextResponse.json({ error: 'Juego no encontrado' }, { status: 404 });

  if (game.basta) {
    const playerId = members[req.cookies.get('xtasis_basta_player')?.value];
    const actor = game.players.find(player => player.id === playerId);
    if (body.action === 'join' || body.action === 'rejoin') {
      if (actor) return NextResponse.json({ game: publicGame(game), player: actor });
      if (body.action === 'rejoin') return NextResponse.json({ error: 'Vuelve a entrar con tu invitación.' }, { status: 403 });
      if (!game.players.length && token !== ownerToken) {
        return NextResponse.json({ error: 'Espera a que el anfitrión entre a la sala.' }, { status: 409 });
      }
      const { game: joined, player, error } = joinGame(game, body.player, updateGame);
      if (error) return NextResponse.json({ error }, { status: 400 });
      const member = randomUUID();
      members[member] = player.id;
      const response = NextResponse.json({ game: publicGame(joined), player });
      response.cookies.set('xtasis_basta_player', member, {
        httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'strict',
        path: '/api/game/' + game.id, maxAge: 21600,
      });
      return response;
    }
    if (body.action !== 'configureContent') {
      const result = handleBasta(game, body, actor);
      if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });
      if (result.draft) return NextResponse.json(result.draft);
      if (result.unchanged) return NextResponse.json(publicGame(game));
      return NextResponse.json(publicGame(commitBasta(game, result.next, result.updates, () => game, (_, updates) => updateGame(updates), false)));
    }
    if (actor?.id !== body.playerId) {
      return NextResponse.json({ error: 'Solo el anfitrión puede editar el contenido.' }, { status: 403 });
    }
  }

  if (body.action === 'configureContent') {
    if (!token || token !== ownerToken || !game.players.some(p => p.isHost && p.id === body.playerId)) {
      return NextResponse.json({ error: 'Solo el anfitrión puede editar el contenido.' }, { status: 403 });
    }
    if (!editor) return NextResponse.json({ error: 'Inicia sesión para guardar contenido compartido.' }, { status: 401 });
    const result = await saveCatalog(body.config, body.revision, db);
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(publicGame({ ...game, ...result }));
  }

  if (body.action === 'join') {
    const result = await joinGame(game, body.player, updateGame);
    if (result?.error) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result);
  }

  if (body.action === 'rejoin') {
    const player = game.players.find(p => p.id === body.playerId);
    if (!player) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 });
    return NextResponse.json({ game, player });
  }

  const party = handleParty(game, body, { checkElimination });
  if (party) {
    if (party.error) return NextResponse.json({ error: party.error }, { status: 400 });
    const hasUpdates = Object.keys(party.updates || {}).length > 0;
    return NextResponse.json(hasUpdates ? await updateGame(party.updates) : game);
  }

  const extra = handleExtras(game, body);
  if (extra) {
    if (extra.error) return NextResponse.json({ error: extra.error }, { status: 400 });
    const hasUpdates = Object.keys(extra.updates || {}).length > 0;
    return NextResponse.json(hasUpdates ? await updateGame(extra.updates) : game);
  }

  if (body.action === 'update') {
    let updates = { ...body.updates };
    if (['contentConfig', 'contentRevision', 'basta', 'bastaDrafts', 'roomRevision'].some(key => Object.hasOwn(updates, key))) {
      return NextResponse.json({ error: 'Usa el editor de contenido de Ajustes.' }, { status: 400 });
    }
    if (body.drawRevision && (body.drawRevision.catalog !== game.contentRevision || body.drawRevision.room !== game.roomRevision)) {
      return NextResponse.json({ error: 'La partida cambió. Vuelve a sacar una carta.' }, { status: 409 });
    }
    updates = trackQuestions(game, updates, QUESTIONS_FOR_FORCED_DARE);
    /* Con reto obligatorio pendiente no se puede robar verdad/reto a mano. */
    const pendingForced = game.forcedDarePending || game.playerEffects?.[game.currentTurnPlayerId]?.forcedDare || game.twistChoice;
    if (updates.currentCard && !game.currentCard && pendingForced) {
      return NextResponse.json({ error: 'Te toca reto obligatorio' }, { status: 400 });
    }
    /* Al arrancar la partida: misiones secretas para todos */
    if (updates.status === 'playing' && game.status === 'lobby') {
      updates.missions = assignMissions(game.players, game.contentConfig);
    }
    const updated = await updateGame(updates);
    return NextResponse.json(updated);
  }

  if (body.action === 'initTools') {
    if (Object.keys(game.playerTools || {}).length === 0 && game.players.length > 0) {
      const playerTools = {};
      game.players.forEach(p => { playerTools[p.id] = getRandomTools(TOOLS_AT_START, game.contentConfig); });
      return NextResponse.json(await updateGame({ playerTools }));
    }
    return NextResponse.json(game);
  }

  if (body.action === 'useTool') {
    const { playerId: pid, tool, targetId } = body;
    const currentTools = JSON.parse(JSON.stringify(game.playerTools || {}));
    currentTools[pid] = (currentTools[pid] || []).filter(t => t.id !== tool.id);

    let updates = { playerTools: currentTools };
    updates = applyToolEffects(game, tool, pid, targetId, updates);

    /* Un cóctel puede dejar a alguien sin vidas: mismo trato que cualquier otra caída. */
    if (updates.playerLives) {
      for (const p of game.players) {
        const fell = (game.playerLives?.[p.id] ?? 0) > 0 && (updates.playerLives[p.id] ?? 0) <= 0;
        if (fell && !updates.revanchaState) updates = checkElimination(game, updates.playerLives, p.id, updates);
      }
    }

    const toastText = buildToastText(tool, playerName(game, pid), playerName(game, targetId));
    updates.lastToolEffect = {
      usedBy: pid,
      toolName: tool.name,
      toolEmoji: tool.emoji,
      toolDescription: tool.description,
      effect: tool.effect,
      kind: 'cocktail',
      targetId: targetId || null,
      toastText,
      timestamp: Date.now(),
    };
    updates.stats = bump(updates.stats ?? game.stats, pid, 'cocktails');
    updates = addHeat(game, updates, 5);

    return NextResponse.json(await updateGame(updates));
  }

  if (body.action === 'completeCard') {
    const { playerId: pid } = body;
    let lives = { ...game.playerLives };
    const effects = { ...(game.playerEffects || {}) };
    const alive = getAlivePlayers(game.players, lives).filter(p => p.id !== pid);
    const voteState = alive.length > 0 ? {
      targetId: pid,
      cardId: game.currentCard?.id,
      votes: {},
      startedAt: Date.now(),
      expiresAt: Date.now() + VOTE_DURATION_MS,
    } : null;

    return NextResponse.json(await updateGame({
      playerEffects: effects,
      playerLives: lives,
      voteState,
      lastCompletedCard: game.currentCard,
      stats: { ...game.stats, cardsPlayed: (game.stats?.cardsPlayed || 0) + 1 },
    }));
  }

  if (body.action === 'skipCard') {
    const { playerId: pid } = body;
    let lives = { ...game.playerLives };
    const effects = { ...(game.playerEffects || {}) };
    const myFx = effects[pid] || {};
    let penalty = 1;

    if (myFx.immuneTurns > 0) {
      effects[pid] = { ...myFx, immuneTurns: myFx.immuneTurns - 1 };
    } else if (myFx.freePass) {
      delete effects[pid].freePass;
      penalty = 0;
    } else {
      if (myFx.doublePenalty) {
        penalty = 2;
        delete effects[pid].doublePenalty;
      }
      if (game.currentCard?.twist?.effect === 'risk') penalty += 1;
      lives = loseLife(lives, pid, penalty);
    }

    let updates = {
      playerLives: lives,
      playerEffects: effects,
      playerDareStreak: resetDareStreak(game.playerDareStreak || {}, pid),
      currentCard: null,
      stats: bump({ ...game.stats, skips: (game.stats?.skips || 0) + 1 }, pid, 'skips'),
      turnCount: (game.turnCount || 0) + 1,
    };
    updates = checkElimination(game, lives, pid, updates);
    updates = injectEvents(game, updates);
    updates = injectExtraEvents(game, updates);
    updates = addHeat(game, updates, 2);

    const winner = updates.revanchaState ? null : getWinnerId(game.players, lives);
    if (winner) updates.winnerId = winner;
    /* Ruleta de castigo para quien se rajó (si sigue en pie). */
    if (!winner && !updates.revanchaState && (lives[pid] ?? 0) > 0 && game.partyOptions?.punish !== false) {
      updates = makePunishment(game, updates, pid);
    }

    const aliveAfter = getAlivePlayers(game.players, lives);
    if (!winner && !updates.revanchaState && aliveAfter.length > 0) {
      const pool = aliveAfter.filter(p => p.id !== game.currentTurnPlayerId);
      const next = (pool.length > 0 ? pool : aliveAfter)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : aliveAfter.length))];
      updates.currentTurnPlayerId = next.id;
    }

    return NextResponse.json(await updateGame(updates));
  }

  if (body.action === 'vote') {
    const { playerId: pid, vote } = body;
    const vs = game.voteState;
    if (!vs) return NextResponse.json(game);

    const votes = { ...vs.votes, [pid]: vote };
    const alive = getAlivePlayers(game.players, game.playerLives).filter(p => p.id !== vs.targetId);
    const allVoted = alive.every(p => votes[p.id]);

    if (!allVoted && Date.now() < vs.expiresAt) {
      return NextResponse.json(await updateGame({ voteState: { ...vs, votes } }));
    }

    const noVotes = Object.values(votes).filter(v => v === 'no').length;
    const yesVotes = Object.values(votes).filter(v => v === 'yes').length;
    let lives = { ...game.playerLives };
    let updates = { voteState: null, currentCard: null };
    const passed = noVotes <= yesVotes;

    if (noVotes > yesVotes) {
      lives = loseLife(lives, vs.targetId, 1);
      updates.stats = { ...game.stats, votesFailed: (game.stats?.votesFailed || 0) + 1 };
      updates.playerDareStreak = resetDareStreak(game.playerDareStreak || {}, vs.targetId);
      updates = checkElimination(game, lives, vs.targetId, updates);
    } else if (game.currentCard?.type === 'dare') {
      const won = awardDareStreak(game.playerDareStreak || {}, game.playerTools || {}, vs.targetId, game.contentConfig);
      updates.playerDareStreak = won.streaks;
      if (won.reward) {
        updates.playerTools = won.tools;
        updates.lastToolEffect = {
          usedBy: vs.targetId,
          toolName: won.reward.name,
          toolEmoji: won.reward.emoji,
          effect: 'reward',
          targetId: null,
          toastText: `${playerName(game, vs.targetId)} cumplió ${DARE_STREAK_GOAL} retos seguidos y ganó ${won.reward.name}`,
          timestamp: Date.now(),
        };
      }
    }

    /* Hora feliz: cada reto cumplido regala un cóctel. */
    if (passed && game.currentCard?.type === 'dare' && happyActive(game)) {
      const tools = { ...(updates.playerTools ?? game.playerTools ?? {}) };
      const gift = drawTool(game.contentConfig);
      tools[vs.targetId] = [...(tools[vs.targetId] || []), gift];
      updates.playerTools = tools;
      updates.lastToolEffect = {
        usedBy: vs.targetId, toolName: gift.name, toolEmoji: gift.emoji, effect: 'reward', targetId: null,
        toastText: `Hora feliz: ${playerName(game, vs.targetId)} ganó ${gift.name}`, timestamp: Date.now(),
      };
    }

    updates.playerLives = lives;
    /* Cartas complemento del reto obligatorio (premio, todo o nada, +1 reto). */
    const twist = resolveTwistOnVote(game, updates, passed);
    if (updates.playerLives !== lives) {
      lives = updates.playerLives;
      if ((lives[vs.targetId] ?? 0) <= 0 && !updates.revanchaState) updates = checkElimination(game, lives, vs.targetId, updates);
    }
    updates.turnCount = (game.turnCount || 0) + 1;
    updates.currentCard = null;
    updates = injectEvents(game, updates);
    updates = injectExtraEvents(game, updates);
    updates = addHeat(game, updates, passed ? (game.currentCard?.type === 'dare' ? 8 : 4) : 3);

    const aliveAfter = getAlivePlayers(game.players, lives);
    if (aliveAfter.length <= 1 && !updates.revanchaState) {
      updates.winnerId = aliveAfter[0]?.id || null;
      return NextResponse.json(await updateGame(updates));
    }

    if (twist.keepTurn && !updates.revanchaState) {
      updates.currentCard = twist.nextCard;
      updates.questionCount = 0;
      updates.playedCards = [...(game.playedCards || []), twist.nextCard.id];
      return NextResponse.json(await updateGame(updates));
    }

    if (!updates.duelState && !updates.revanchaState) {
      const pool = aliveAfter.filter(p => p.id !== game.currentTurnPlayerId);
      const next = (pool.length > 0 ? pool : aliveAfter)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : aliveAfter.length))];
      updates.currentTurnPlayerId = next.id;
    }

    return NextResponse.json(await updateGame(updates));
  }

  if (body.action === 'duelVote') {
    const { playerId: pid, winnerId } = body;
    const ds = game.duelState;
    if (!ds) return NextResponse.json(game);

    const votes = { ...ds.votes, [pid]: winnerId };
    const voters = getAlivePlayers(game.players, game.playerLives).filter(
      p => p.id !== ds.player1Id && p.id !== ds.player2Id,
    );
    const allVoted = voters.length === 0 || voters.every(p => votes[p.id]);

    if (!allVoted) {
      return NextResponse.json(await updateGame({ duelState: { ...ds, votes } }));
    }

    const p1Votes = Object.values(votes).filter(v => v === ds.player1Id).length;
    const p2Votes = Object.values(votes).filter(v => v === ds.player2Id).length;
    let loserId = ds.player2Id;
    if (p1Votes > p2Votes) loserId = ds.player2Id;
    else if (p2Votes > p1Votes) loserId = ds.player1Id;
    else loserId = Math.random() < 0.5 ? ds.player1Id : ds.player2Id;

    let lives = loseLife({ ...game.playerLives }, loserId, 1);
    let updates = { duelState: null, playerLives: lives };
    updates = checkElimination(game, lives, loserId, updates);

    const winner = updates.revanchaState ? null : getWinnerId(game.players, lives);
    if (winner) updates.winnerId = winner;

    return NextResponse.json(await updateGame(updates));
  }

  if (body.action === 'returnChoice') {
    const rs = game.revanchaState;
    if (!rs) return NextResponse.json(game);
    const pid = rs.playerId;
    const lives = { ...game.playerLives };
    const updates = { revanchaState: null };
    const name = playerName(game, pid);

    if (body.accept) {
      lives[pid] = MAX_LIVES;
      updates.playerLives = lives;
    } else {
      const eliminated = [...(game.eliminatedOrder || [])];
      if (!eliminated.includes(pid)) eliminated.push(pid);
      updates.eliminatedOrder = eliminated;
      const winner = getWinnerId(game.players, lives);
      if (winner) updates.winnerId = winner;
    }
    updates.lastToolEffect = {
      usedBy: pid,
      toolName: 'Regreso',
      toolEmoji: body.accept ? 'heart' : 'moon',
      effect: body.accept ? 'return' : 'out',
      targetId: null,
      toastText: body.accept ? `${name} volvió al juego con ${MAX_LIVES} vidas` : `${name} se queda fuera de la partida`,
      timestamp: Date.now(),
    };

    /* Si la caída ocurrió en su turno, el turno pasa al siguiente. */
    if (!updates.winnerId && pid === game.currentTurnPlayerId) {
      const alive = getAlivePlayers(game.players, lives);
      const pool = alive.filter(p => p.id !== pid);
      const list = pool.length ? pool : alive;
      const next = list[Math.floor(Math.random() * list.length)];
      if (next) {
        updates.currentTurnPlayerId = next.id;
        updates.currentCard = null;
      }
    }

    return NextResponse.json(await updateGame(updates));
  }

  if (body.action === 'nextTurn') {
    const alive = getAlivePlayers(game.players, game.playerLives);
    if (alive.length === 0) return NextResponse.json(game);

    const pool = alive.filter(p => p.id !== game.currentTurnPlayerId);
    const next = (pool.length > 0 ? pool : alive)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : alive.length))];


    return NextResponse.json(await updateGame({
      currentTurnPlayerId: next.id,
      currentCard: null,
    }));
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
