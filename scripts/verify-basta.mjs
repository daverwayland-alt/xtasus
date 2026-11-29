import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { DEFAULT_CONFIG, drawCategories, normalize, reviewRows, scoreCategory, validateConfig } from '../src/features/basta/rules.js';

const base = process.env.XTASIS_QA_URL || 'http://localhost:3000';
const peer = process.env.XTASIS_QA_PEER_URL || base;

function browser(origin = base) {
  const cookies = new Map();
  return async (path, body) => {
    const response = await fetch(origin + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: [...cookies].map(([name, value]) => name + '=' + value).join('; '),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(';')[0].split('=');
      cookies.set(name, value);
    }
    const data = await response.json();
    return { status: response.status, data };
  };
}

assert.equal(normalize('  ÁGUILA! '), 'aguila');
assert.equal(normalize('N\u0303ANDÚ'), 'ñandu');
assert.equal(DEFAULT_CONFIG.categories.length, 12);
assert.equal(DEFAULT_CONFIG.cells, 12);
const grouped = reviewRows([{ id: 'a' }, { id: 'b' }, { id: 'c' }], {
  a: { answers: ['Perro'] }, b: { answers: ['Perros'] }, c: { answers: ['Perro de agua'] },
}, 0, 'P');
assert.equal(grouped.rows.length, 2);
assert.equal(grouped.rows[0].entries.length, 2);
assert.deepEqual(scoreCategory(grouped).map(item => item.base), [50, 50, 100]);
const categoryConfig = { mode: 'mixed', cells: 3, categories: [
  { name: 'Fija', fixed: true }, ...['A', 'B', 'C', 'D'].map(name => ({ name, fixed: false })),
] };
const first = drawCategories(categoryConfig, [], () => 0);
assert.deepEqual(first.categories, ['Fija', 'A', 'B']);
assert.deepEqual(drawCategories(categoryConfig, first.used, () => 0).categories, ['Fija', 'C', 'D']);
const allRandom = { ...DEFAULT_CONFIG, categories: DEFAULT_CONFIG.categories.map(item => ({ ...item, fixed: false })) };
assert.ok(validateConfig(allRandom).config);
for (const seconds of [1, 420]) assert.equal(validateConfig({ ...DEFAULT_CONFIG, seconds }).config.seconds, seconds);
assert.ok(validateConfig({ ...DEFAULT_CONFIG, seconds: 421 }).error);
const allFixed = { ...DEFAULT_CONFIG, categories: DEFAULT_CONFIG.categories.map(item => ({ ...item, fixed: true })) };
assert.equal(drawCategories(validateConfig(allFixed).config, []).categories.length, 12);
const short = reviewRows([{ id: 'a' }], { a: { answers: ['P'] } }, 0, 'P');
assert.equal(short.zero[0].reason, 'short');

const clients = Array.from({ length: 5 }, (_, index) => browser(index % 2 ? peer : base));
const names = ['Ana', 'Luis', 'Sofía', 'Diego', 'Carla'];
const created = await clients[0]('/api/game', { mode: 'basta' });
assert.equal(created.status, 201);
const path = '/api/game/' + created.data.id;
const post = (index, action, extra) => clients[index](path, { action, ...extra });
assert.equal((await post(1, 'join', { player: { name: names[1] } })).status, 409);
const ids = [];
for (let i = 0; i < clients.length; i++) {
  const joined = await post(i, 'join', { player: { name: names[i] } });
  assert.equal(joined.status, 200);
  ids.push(joined.data.player.id);
}
const initial = created.data.basta.config;
const configured = { ...initial, rounds: 2, seconds: 20, cells: 3, letters: 'PM', level: 2,
  mode: 'fixed', penalty: 'roulette', roulette: ['custom'], custom: ['Haz un brindis creativo.'],
  categories: ['Animal', 'Nombre', 'Lugar'].map(name => ({ name, fixed: true })),
};
assert.equal((await post(1, 'bastaConfigure', { config: configured, configRevision: 0, playerId: ids[0] })).status, 403);
assert.equal((await post(0, 'bastaConfigure', { config: configured, configRevision: 0 })).status, 200);
assert.equal((await post(0, 'bastaConfigure', { config: configured, configRevision: 0 })).status, 409);

let response = await post(0, 'bastaStart');
assert.equal(response.status, 200);
let current = response.data.basta;
const firstLetter = current.letter;
assert.deepEqual(current.categories, ['Animal', 'Nombre', 'Lugar']);
await delay(Math.max(0, current.startsAt - Date.now() + 20));
const words = firstLetter === 'P'
  ? [['Perro', 'Paula', 'Puebla'], ['Perros', 'Paula', 'Puebla'], ['Pantera', '', ''], ['', '', ''], ['París', '', '']]
  : [['Mono', 'María', 'Mérida'], ['Monos', 'María', 'Mérida'], ['Murciélago', '', ''], ['', '', ''], ['Madrid', '', '']];
const write = (i, action, sequence, answers) => post(i, action, { roundId: current.roundId, sequence, answers });
await Promise.all(words.map((answers, i) => write(i, 'bastaSave', 5, answers).then(result => assert.equal(result.status, 200))));
await write(0, 'bastaSave', 4, ['viejo']);
const live = await clients[1](path);
const publicData = JSON.stringify(live.data);
assert.ok(!Object.hasOwn(live.data, 'bastaDrafts'));
assert.ok(!publicData.includes(words[0][0]));
const stream = new AbortController();
try {
  const res = await fetch(peer + path + '/stream', { signal: stream.signal });
  const reader = res.body.getReader();
  const firstEvent = new TextDecoder().decode((await reader.read()).value);
  assert.ok(!firstEvent.includes(words[0][0]));
  assert.ok(!firstEvent.includes('bastaDrafts'));
} finally { stream.abort(); }
const restored = await post(0, 'bastaRestore', { roundId: current.roundId, playerId: ids[2] });
assert.deepEqual(restored.data.answers, words[0]);
assert.equal((await browser()(path, { action: 'bastaRestore', roundId: current.roundId, playerId: ids[0] })).status, 403);
assert.equal((await write(2, 'bastaStop', 6, words[2])).status, 409);
const stop = await Promise.all([write(0, 'bastaStop', 6, words[0]), write(1, 'bastaStop', 6, words[1])]);
assert.deepEqual(stop.map(item => item.status).sort(), [200, 409]);
current = stop.find(item => item.status === 200).data.basta;
assert.equal(current.phase, 'closed');
assert.equal(current.review, null);
assert.ok(!JSON.stringify(current).includes(words[0][0]));
current = await waitForStage(clients[0], path, current, 'review');
assert.equal(current.review.rows[0].entries.length, 2);
const reject = current.review.rows.find(row => row.entries[0].id === ids[4]);
const ballot = { roundId: current.roundId, ballot: current.review.ballot, rowId: reject.id };
const firstVeto = await post(0, 'bastaVote', { ...ballot, valid: false });
assert.equal(firstVeto.data.basta.review.votesNeeded, 3);
assert.equal(scoreCategory(firstVeto.data.basta.review).find(item => item.id === ids[4]).base, 100);
const restoredVote = await post(0, 'bastaVote', { ...ballot, valid: true });
assert.equal(Object.hasOwn(restoredVote.data.basta.review.rows.find(row => row.id === reject.id).votes, ids[0]), false);
for (const index of [0, 1, 2]) {
  const voted = await post(index, 'bastaVote', { roundId: current.roundId, ballot: current.review.ballot, rowId: reject.id, valid: false });
  assert.equal(voted.status, 200);
}

while (current.phase === 'review') {
  const ballot = current.review.ballot;
  for (let i = 0; i < clients.length; i++) {
    response = await post(i, 'bastaReviewReady', { roundId: current.roundId, ballot });
    assert.equal(response.status, 200);
  }
  current = response.data.basta;
}
assert.equal(current.phase, 'ranking');
assert.equal(current.interlude.endsAt, null);
const animal = Object.fromEntries(current.results[0].entries.map(item => [item.id, item.base + item.bonus]));
assert.deepEqual(ids.map(id => animal[id]), [150, 150, 200, 0, 0]);
assert.ok([ids[3], ids[4]].includes(current.interlude.playerId));
const selected = ids.indexOf(current.interlude.playerId);
const roundId = current.roundId;
assert.equal((await post(selected, 'bastaSpin', { roundId })).status, 409);
current = await waitForStage(clients[selected], path, current, 'interlude');
assert.ok(current.interlude.endsAt - Date.now() > 110_000);
assert.equal((await post(0, 'bastaSpin', { roundId })).status, 409);
response = await post(selected, 'bastaSpin', { roundId });
assert.equal(response.data.basta.interlude.kind, 'custom');
assert.equal(response.data.basta.interlude.task, configured.custom[0]);
response = await post(selected, 'bastaFinishCard', { roundId, outcome: 'completed' });
assert.equal(response.data.basta.phase, 'between');
response = await post(0, 'bastaConfigure', {
  config: { ...configured, penalty: 'truth', categories: configured.categories.map((category, i) => i === 2 ? { ...category, name: 'Lugar de México' } : category) },
  configRevision: response.data.basta.configRevision,
});
assert.equal(response.status, 200);
response = await post(0, 'bastaNext', { roundId });
current = response.data.basta;
assert.notEqual(current.letter, firstLetter);
assert.equal(current.categories[2], 'Lugar de México');
assert.equal(current.history[0].results[2].category, 'Lugar');
await delay(Math.max(0, current.startsAt - Date.now() + 20));
const secondWords = current.letter === 'P' ? ['Pantera', 'Paula', 'Puebla'] : ['Mono', 'María', 'Mérida'];
response = await write(0, 'bastaStop', 1, secondWords);
current = await waitForStage(clients[0], path, response.data.basta, 'review');
while (current.phase === 'review') {
  const ballot = current.review.ballot;
  for (let i = 0; i < clients.length; i++) {
    response = await post(i, 'bastaReviewReady', { roundId: current.roundId, ballot });
    assert.equal(response.status, 200);
  }
  current = response.data.basta;
}
assert.equal(current.phase, 'ranking');
current = await waitForStage(clients[0], path, current, 'interlude');
const last = ids.indexOf(current.interlude.playerId);
assert.notEqual(last, 0);
assert.equal((await post(0, 'bastaDraw', { roundId: current.roundId, type: 'truth' })).status, 409);
response = await post(last, 'bastaDraw', { roundId: current.roundId, type: 'truth' });
assert.equal(response.data.basta.interlude.card.type, 'truth');
assert.equal(response.data.basta.interlude.card.level, 2);
assert.equal((await clients[1](path)).data.basta.interlude.card.id, response.data.basta.interlude.card.id);
response = await post(last, 'bastaFinishCard', { roundId: current.roundId, outcome: 'passed' });
assert.equal(response.data.basta.phase, 'finished');
response = await post(0, 'bastaRematch', { roundId: current.roundId });
assert.equal(response.data.basta.number, 1);
assert.deepEqual(response.data.basta.history, []);
assert.deepEqual(response.data.basta.scores, {});
assert.deepEqual(response.data.playedCards, []);

async function waitForStage(client, path, current, expected) {
  assert.ok(current.stageEndsAt > current.stageStartsAt);
  await delay(Math.max(0, current.stageEndsAt - Date.now() + 50));
  const next = (await client(path)).data.basta;
  assert.equal(next.phase, expected);
  return next;
}

async function testStopRule(stopRule) {
  const players = [browser(), browser(), browser()];
  const room = await players[0]('/api/game', { mode: 'basta' });
  const address = '/api/game/' + room.data.id;
  const action = (index, name, payload) => players[index](address, { action: name, ...payload });
  for (const [index, name] of ['Ana', 'Luis', 'Carla'].entries()) {
    const joined = await action(index, 'join', { player: { name } });
    assert.equal(joined.status, 200);
  }
  const seconds = stopRule === 'timer' ? 3 : 420;
  assert.equal((await action(0, 'bastaConfigure', {
    configRevision: 0, config: { ...configured, seconds, stopRule, rounds: 1, letters: 'P' },
  })).status, 200);
  const started = (await action(0, 'bastaStart')).data.basta;
  assert.equal(started.endsAt - started.startsAt, seconds * 1000);
  await delay(Math.max(0, started.startsAt - Date.now() + 25));
  const draft = { roundId: started.roundId, sequence: 1, answers: ['Perro', 'Paula', 'Puebla'] };
  assert.equal((await action(0, 'bastaSave', draft)).status, 200);
  const first = await action(0, 'bastaStop', draft);
  if (stopRule === 'timer') {
    assert.equal(first.status, 409);
    assert.equal((await players[0](address)).data.basta.phase, 'writing');
    await delay(Math.max(0, started.endsAt - Date.now() + 50));
    const closed = (await players[0](address)).data.basta;
    assert.equal(closed.phase, 'closed');
    const timed = await waitForStage(players[0], address, closed, 'review');
    assert.equal(timed.closedBy, null);
    assert.equal(timed.review.rows[0].entries[0].text, 'Perro');
    return;
  }
  assert.equal(first.data.basta.phase, 'writing');
  assert.equal(first.data.basta.stopVotes.length, 1);
  const duplicate = await action(0, 'bastaStop', { ...draft, sequence: 2, answers: ['Puma', 'Pablo', 'Perú'] });
  assert.equal(duplicate.data.basta.stopVotes.length, 1);
  assert.equal((await action(0, 'bastaRestore', draft)).data.answers[0], 'Perro');
  const majority = await action(1, 'bastaStop', draft);
  assert.equal(majority.data.basta.phase, 'closed');
  assert.equal(majority.data.basta.stopVotes.length, 2);
}

await Promise.all([testStopRule('timer'), testStopRule('majority')]);

const host = browser(base);
const guest = browser(peer);
const classic = await host('/api/game', { mode: 'cards' });
assert.equal(classic.status, 201);
const classicPath = '/api/game/' + classic.data.id;
assert.equal((await host(classicPath, { action: 'join', player: { name: 'Anfitrión QA' } })).status, 200);
const classicStream = new AbortController();
const streamTimeout = setTimeout(() => classicStream.abort(), 10_000);
try {
  const response = await fetch(peer + classicPath + '/stream', { signal: classicStream.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const decode = new TextDecoder();
  assert.ok(decode.decode((await reader.read()).value).includes('Anfitrión QA'));
  assert.equal((await guest(classicPath, { action: 'join', player: { name: 'Invitado QA' } })).status, 200);
  let seenGuest = false;
  while (!seenGuest) {
    const frame = await reader.read();
    assert.equal(frame.done, false);
    seenGuest = decode.decode(frame.value, { stream: true }).includes('Invitado QA');
  }
  const reads = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? guest : host)(classicPath)));
  for (const read of reads) {
    assert.equal(read.status, 200);
    assert.equal(read.data.players.length, 2);
    assert.ok(!Object.hasOwn(read.data, 'ownerToken'));
  }
} finally {
  clearTimeout(streamTimeout);
  classicStream.abort();
}

console.log('PASS: categorías, privacidad GET/SSE, recuperación, cierre concurrente, votos, bonos, ruleta, mazo y revancha.');
console.log('PASS: cierre animado, clasificación antes del castigo, voto único, hoja bloqueada y duración de 1 a 420 s.');
console.log('PASS: sala clásica, lecturas concurrentes y eventos SSE entre servidores.');
