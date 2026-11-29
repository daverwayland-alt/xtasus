import { Redis } from '@upstash/redis';
import { metric } from '@vercel/functions';
import { setTimeout as delay } from 'node:timers/promises';
import { syncBasta } from '@/features/basta/server';
import * as local from './room-store';

const ROOM_TTL = 6 * 60 * 60;
const MAX_ATTEMPTS = 12;
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const sharedRooms = Boolean(url && token);

const redis = sharedRooms ? new Redis({ url, token, automaticDeserialization: false }) : null;
const keyFor = id => 'xtasis:room:v1:' + id;
const watchers = new Map();
const localStore = { ...local, schedule: true };

const compareAndSave = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
  return 1
`;

async function measured(operation, task) {
  const start = performance.now();
  let outcome = 'ok';
  try {
    return await task();
  } catch (error) {
    outcome = 'error';
    throw error;
  } finally {
    metric('xtasis.room_store.operations', 1, { operation, outcome });
    metric('xtasis.room_store.duration_ms', performance.now() - start, { operation, outcome });
  }
}

export async function createRoom(contentConfig, ownerToken, basta) {
  if (!sharedRooms) return local.createGame(contentConfig, ownerToken, basta);
  return measured('create', async () => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const game = local.buildRoom(local.newId(), contentConfig, basta);
      const record = { game, ownerToken, members: {} };
      const created = await redis.set(keyFor(game.id), JSON.stringify(record), { nx: true, ex: ROOM_TTL });
      if (created) return game;
    }
    throw new Error('A room code could not be reserved.');
  });
}

function transactionStore(record) {
  let changed = false;
  const updateGame = (_, updates) => {
    if (!record) return null;
    record.game = { ...record.game, ...updates, updatedAt: Math.max(Date.now(), record.game.updatedAt + 1) };
    changed = true;
    return record.game;
  };
  return {
    get changed() { return changed; },
    schedule: false,
    getGame: () => record?.game ?? null,
    updateGame,
    isContentOwner: (_, value) => Boolean(value && record?.ownerToken === value),
    joinGame(id, input) {
      const result = local.addPlayer(record?.game, input);
      if (!result || result.error) return result;
      return { game: updateGame(id, result.updates), player: result.player };
    },
    getBastaMember(game, value) {
      const id = value && record?.members[value];
      return game.players.find(player => player.id === id);
    },
    registerBastaMember(_, playerId) {
      const memberToken = crypto.randomUUID();
      record.members[memberToken] = playerId;
      changed = true;
      return memberToken;
    },
  };
}

async function transact(id, action) {
  const key = keyFor(id);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const previous = await redis.get(key);
    const record = previous === null ? null : JSON.parse(previous);
    const store = transactionStore(record);
    const result = action(store);
    if (!store.changed) return result;
    const saved = await redis.eval(compareAndSave, [key], [previous, JSON.stringify(record), ROOM_TTL]);
    if (saved === 1) return result;
    await delay(12 + Math.random() * 20);
  }
  throw new Error('Concurrent room changes exceeded the retry limit.');
}

// The action may run again after a concurrent write. Only return its response once committed.
export function withRoom(id, action) {
  return sharedRooms ? measured('action', () => transact(id, action)) : action(localStore);
}

export function readRoom(id) {
  const read = ({ getGame, updateGame, schedule }) => syncBasta(id, getGame, updateGame, schedule);
  return sharedRooms ? measured('read', () => transact(id, read)) : read(localStore);
}

export function subscribeToRoom(id, initial, onState, onEnd) {
  if (!sharedRooms) return local.subscribe(id, onState);
  let watcher = watchers.get(id);
  if (!watcher) {
    watcher = { listeners: new Set(), timer: null, updatedAt: 0, failures: 0 };
    watchers.set(id, watcher);
    const poll = async () => {
      try {
        const game = await transact(id, ({ getGame, updateGame }) => syncBasta(id, getGame, updateGame, false));
        watcher.failures = 0;
        if (!game) {
          for (const listener of watcher.listeners) listener.onEnd();
        } else if (game.updatedAt > watcher.updatedAt) {
          watcher.updatedAt = game.updatedAt;
          for (const listener of watcher.listeners) listener.onState(game);
        }
      } catch {
        if (++watcher.failures >= 3) {
          metric('xtasis.room_store.operations', 1, { operation: 'stream', outcome: 'error' });
          for (const listener of watcher.listeners) listener.onEnd();
        }
      } finally {
        if (watcher.listeners.size) watcher.timer = setTimeout(poll, 1000);
      }
    };
    watcher.timer = setTimeout(poll, 1000);
  }
  let updatedAt = initial.updatedAt;
  const listener = {
    onState(game) {
      if (game.updatedAt <= updatedAt) return;
      updatedAt = game.updatedAt;
      onState(game);
    },
    onEnd,
  };
  watcher.listeners.add(listener);
  return () => {
    watcher.listeners.delete(listener);
    if (!watcher.listeners.size) {
      clearTimeout(watcher.timer);
      watchers.delete(id);
    }
  };
}
