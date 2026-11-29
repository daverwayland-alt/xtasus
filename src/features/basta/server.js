import { getRandomCard } from '@/features/game/engine/draw-card';
import { DEFAULT_CONFIG, PRIZES, drawCategories, hasAnswer, majorityNeeded, reviewRows, scoreCategory, validateConfig } from './rules';

const REVIEW_MS = 10_000;
const INTERLUDE_MS = 120_000;
const CLOSE_MS = 2400;
const RANKING_MS = 8000;
const timers = globalThis.xtasisBastaTimers ??= new Map();
const pick = items => items[Math.floor(Math.random() * items.length)];

export function initialBasta(config = DEFAULT_CONFIG) {
  return {
    config, revision: 0, configRevision: 0, phase: 'lobby', number: 0, roundId: null,
    letter: '', lettersUsed: [], categories: [], categoryCycle: [],
    startsAt: null, endsAt: null, stageStartsAt: null, stageEndsAt: null, progress: {}, stopVotes: [], review: null, results: [],
    scores: {}, history: [], interlude: null,
  };
}

export function publicGame(game) {
  if (!game?.basta) return game;
  const { bastaDrafts, ...publicRoom } = game;
  void bastaDrafts;
  return publicRoom;
}

function startRound(basta, now) {
  const { config } = basta;
  const letters = [...config.letters].filter(letter => !basta.lettersUsed.includes(letter));
  const letter = letters[Math.floor(Math.random() * letters.length)];
  const { categories, used } = drawCategories(config, basta.categoryCycle);
  const startsAt = now + 4000;
  return {
    ...basta, phase: 'writing', number: basta.number + 1, roundId: crypto.randomUUID(),
    letter, lettersUsed: [...basta.lettersUsed, letter], categories, categoryCycle: used, drawLetters: letters,
    startsAt, endsAt: startsAt + config.seconds * 1000, stageStartsAt: null, stageEndsAt: null, progress: {}, stopVotes: [],
    review: null, results: [], interlude: null, closedBy: null,
  };
}

function beginReview(game, index, now) {
  const { basta } = game;
  const review = reviewRows(game.players, game.bastaDrafts || {}, index, basta.letter);
  return {
    ...review, index, ballot: crypto.randomUUID(), ready: [], startsAt: now,
    endsAt: now + (review.rows.length ? REVIEW_MS : 5000),
  };
}

function closeWriting(game, playerId, now) {
  return { ...game.basta, phase: 'closed', closedBy: playerId, stageStartsAt: now, stageEndsAt: now + CLOSE_MS };
}

function finishCategory(game, now) {
  const { basta, players } = game;
  const { index } = basta.review;
  const results = [...basta.results, { category: basta.categories[index], entries: scoreCategory(basta.review) }];
  if (index + 1 < basta.categories.length) {
    return { ...basta, results, review: beginReview(game, index + 1, now) };
  }

  const roundScores = Object.fromEntries(players.map(({ id }) => [id, 0]));
  for (const { entries } of results) {
    for (const { id, base, bonus } of entries) roundScores[id] += base + bonus;
  }
  const scores = Object.fromEntries(players.map(({ id }) => [id, (basta.scores[id] || 0) + roundScores[id]]));
  const lowest = Math.min(...Object.values(roundScores));
  const tied = players.filter(({ id }) => roundScores[id] === lowest).map(({ id }) => id);
  const playerId = pick(tied);
  const { penalty, roulette, custom } = basta.config;
  const kind = penalty === 'roulette' ? null : penalty;
  const task = kind && kind !== 'truth' ? pick(kind === 'custom' ? custom : PRIZES[kind]) : null;
  return {
    ...basta, phase: 'ranking', stageStartsAt: now, stageEndsAt: now + RANKING_MS, review: null, results, scores,
    history: [...basta.history, { number: basta.number, letter: basta.letter, results, scores: roundScores, playerId }],
    interlude: { playerId, tied, kind, task, roulette: penalty === 'roulette' ? roulette : null, card: null, outcome: null, endsAt: null },
  };
}

function finishInterlude(basta, outcome) {
  return {
    ...basta, phase: basta.number >= basta.config.rounds ? 'finished' : 'between',
    interlude: { ...basta.interlude, outcome, endsAt: null },
  };
}

export function advanceBasta(game, now = Date.now()) {
  const b = game?.basta;
  if (!b) return null;
  if (b.phase === 'writing' && now >= b.endsAt) return closeWriting(game, null, now);
  if (b.phase === 'closed' && now >= b.stageEndsAt) {
    return { ...b, phase: 'review', stageStartsAt: null, stageEndsAt: null, review: beginReview(game, 0, now) };
  }
  if (b.phase === 'review' && now >= b.review.endsAt) return finishCategory(game, now);
  if (b.phase === 'ranking' && now >= b.stageEndsAt) {
    return { ...b, phase: 'interlude', stageStartsAt: null, stageEndsAt: null, interlude: { ...b.interlude, endsAt: now + INTERLUDE_MS } };
  }
  if (b.phase === 'interlude' && now >= b.interlude.endsAt) return finishInterlude(b, 'timeout');
  return null;
}

export function syncBasta(gameId, getGame, updateGame, schedule = true) {
  const game = getGame(gameId);
  const next = advanceBasta(game);
  if (next) return commitBasta(game, next, {}, getGame, updateGame, schedule);
  return game;
}

export function commitBasta(game, next, updates, getGame, updateGame, schedule = true) {
  const saved = updateGame(game.id, {
    ...updates,
    basta: { ...next, revision: game.basta.revision + 1 },
    ...(!['writing', 'closed', 'review'].includes(next.phase) ? { bastaDrafts: {} } : {}),
  });
  if (!schedule) return saved;
  const deadline = next.phase === 'writing' ? next.endsAt : next.stageEndsAt ?? next.review?.endsAt ?? next.interlude?.endsAt;
  if (timers.get(game.id)?.deadline !== deadline) {
    clearTimeout(timers.get(game.id)?.timer);
    timers.delete(game.id);
    if (deadline) {
      const timer = setTimeout(() => {
        timers.delete(game.id);
        syncBasta(game.id, getGame, updateGame);
      }, Math.max(1, deadline - Date.now()));
      timer.unref?.();
      timers.set(game.id, { deadline, timer });
    }
  }
  return saved;
}

const fail = (error, status = 409) => ({ error, status });

export function handleBasta(game, body, actor, now = Date.now()) {
  const b = game.basta;
  const { action } = body;
  const id = actor?.id;
  if (!id) return fail('Entra a la sala para jugar.', 403);
  if (['bastaConfigure', 'bastaStart', 'bastaNext', 'bastaRematch'].includes(action) && !actor.isHost) {
    return fail('Solo el anfitrión puede hacer este cambio.', 403);
  }

  if (action === 'bastaConfigure') {
    if (!['lobby', 'between'].includes(b.phase)) return fail('Edita las categorías entre rondas.');
    if (body.configRevision !== b.configRevision) return fail('La configuración cambió. Abre el editor nuevamente.');
    const { config, error } = validateConfig(body.config);
    if (error) return fail(error, 400);
    if (b.phase === 'between' && (config.rounds !== b.config.rounds ||
      [...config.letters].filter(letter => !b.lettersUsed.includes(letter)).length < config.rounds - b.number)) {
      return fail('Conserva el número de rondas y deja suficientes letras sin jugar.', 400);
    }
    return { next: { ...b, config, configRevision: b.configRevision + 1 } };
  }

  if ((action === 'bastaStart' && b.phase === 'lobby') || (action === 'bastaNext' && b.phase === 'between' && body.roundId === b.roundId)) {
    if (game.players.length < 2) return fail('Se necesitan al menos dos jugadores.');
    return { next: startRound(b, now), updates: { status: 'playing', bastaDrafts: {} } };
  }

  if (action === 'bastaRematch' && b.phase === 'finished' && body.roundId === b.roundId) {
    return {
      next: startRound({ ...initialBasta(b.config), configRevision: b.configRevision }, now),
      updates: { bastaDrafts: {}, playedCards: [] },
    };
  }

  if (body.roundId !== b.roundId) return fail('La ronda ya cambió.');

  if (b.phase === 'writing') {
    const old = game.bastaDrafts?.[id];
    if (action === 'bastaRestore') return { draft: old || { sequence: 0, answers: [] } };
    if (['bastaSave', 'bastaStop'].includes(action)) {
      if (now < b.startsAt) return fail('Espera a que comience la ronda.');
      const stopRule = b.config.stopRule ?? DEFAULT_CONFIG.stopRule;
      const stopVotes = b.stopVotes ?? [];
      const stopping = action === 'bastaStop';
      if (stopping && stopRule === 'timer') return fail('La ronda se cierra cuando termina el tiempo.');
      if (stopVotes.includes(id)) return { unchanged: true };
      if (!Array.isArray(body.answers) || !Number.isSafeInteger(body.sequence) || body.sequence < 1) {
        return fail('La hoja de respuestas no es válida.', 400);
      }
      const answers = b.categories.map((_, i) => typeof body.answers[i] === 'string' ? body.answers[i].slice(0, 80).trim() : '');
      const draft = old && old.sequence >= body.sequence ? old : { sequence: body.sequence, answers };
      if (stopping && !draft.answers.every(hasAnswer)) return fail('Completa cada casilla con al menos dos letras para pulsar ¡Basta!');
      const bastaDrafts = { ...game.bastaDrafts, [id]: draft };
      const count = draft.answers.filter(hasAnswer).length;
      const writing = { ...b, progress: { ...b.progress, [id]: count }, stopVotes: stopping ? [...stopVotes, id] : stopVotes };
      const closes = stopping && (stopRule === 'first' || writing.stopVotes.length >= majorityNeeded(game.players.length));
      const next = closes ? closeWriting({ ...game, basta: writing, bastaDrafts }, id, now) : writing;
      return { next, updates: { bastaDrafts } };
    }
  }

  if (b.phase === 'review' && body.ballot === b.review.ballot) {
    const { review } = b;
    const row = review.rows.find(item => item.id === body.rowId);
    if (action === 'bastaVote' && row && typeof body.valid === 'boolean' && !review.ready.includes(id)) {
      const votes = { ...row.votes };
      if (body.valid) delete votes[id];
      else votes[id] = false;
      return { next: { ...b, review: { ...review, rows: review.rows.map(item => item === row ? { ...row, votes } : item) } } };
    }
    if (action === 'bastaSplit' && row && !review.ready.includes(id)) {
      const groups = Map.groupBy(row.entries, entry => entry.key);
      if (groups.size < 2) return fail('Estas respuestas coinciden.');
      const rows = review.rows.flatMap(item => item === row
        ? [...groups.values()].map(entries => ({ id: entries[0].id, entries, votes: {} }))
        : [item]);
      return { next: { ...b, review: { ...review, rows, ballot: crypto.randomUUID(), ready: [], startsAt: now, endsAt: now + REVIEW_MS } } };
    }
    if (action === 'bastaReviewReady') {
      const ready = [...new Set([...review.ready, id])];
      const next = ready.length === game.players.length
        ? finishCategory(game, now) : { ...b, review: { ...review, ready } };
      return { next };
    }
  }

  if (b.phase === 'interlude' && id === b.interlude.playerId) {
    if (action === 'bastaSpin' && !b.interlude.kind) {
      const kind = pick(b.interlude.roulette);
      const task = kind === 'truth' ? null : pick(kind === 'custom' ? b.config.custom : PRIZES[kind]);
      return { next: { ...b, interlude: { ...b.interlude, kind, task, endsAt: now + INTERLUDE_MS } } };
    }
    if (action === 'bastaDraw' && b.interlude.kind === 'truth' && !b.interlude.card && ['truth', 'dare'].includes(body.type)) {
      const card = getRandomCard(b.config.level, body.type, game.players.map(p => p.name), actor.name,
        game.playedCards, game.customCards, game.contentConfig);
      return {
        next: { ...b, interlude: { ...b.interlude, card, endsAt: now + INTERLUDE_MS } },
        updates: { playedCards: [...game.playedCards, card.id] },
      };
    }
    if (action === 'bastaFinishCard' && (body.outcome === 'passed' || (body.outcome === 'completed' && (b.interlude.card || b.interlude.task)))) {
      return { next: finishInterlude(b, body.outcome) };
    }
  }
  return fail('Esta acción ya no está disponible.');
}
