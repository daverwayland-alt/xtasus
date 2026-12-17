import { Pool } from 'pg';
import { existsSync } from 'node:fs';
import { Redis } from '@upstash/redis';
import { migrate } from '../src/features/game/server/database.js';

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) throw new Error('Define DATABASE_URL_UNPOOLED o DATABASE_URL.');

const pool = new Pool({ connectionString, enableChannelBinding: true, connectionTimeoutMillis: 15000 });

async function importRedisRooms() {
  const legacyUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const legacyToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!legacyUrl || !legacyToken) throw new Error('Faltan las credenciales del almacén Redis anterior.');
  const redis = new Redis({ url: legacyUrl, token: legacyToken, automaticDeserialization: false });
  const prefix = 'xtasis:room:v1:';
  let cursor = '0';
  let imported = 0;
  do {
    const [next, keys] = await redis.scan(cursor, { match: prefix + '*', count: 100 });
    cursor = String(next);
    if (!keys.length) continue;
    const records = await redis.mget(...keys);
    for (const [index, value] of records.entries()) {
      if (!value) continue;
      const id = keys[index].slice(prefix.length);
      const { game, ownerToken, members } = JSON.parse(value);
      if (game?.id !== id || !Number.isFinite(game.updatedAt) || typeof ownerToken !== 'string') continue;
      const result = await pool.query(`
        INSERT INTO xtasis_rooms (id, state, owner_token, members, updated_at)
        SELECT $1, $2, $3, $4, $5::timestamptz WHERE $5::timestamptz >= now() - interval '6 hours'
        ON CONFLICT DO NOTHING
      `, [id, game, ownerToken, members ?? {}, new Date(game.updatedAt)]);
      imported += result.rowCount;
    }
  } while (cursor !== '0');
  console.log(`Redis → Neon: ${imported} salas activas importadas.`);
}

try {
  await migrate(pool);
  const { rows: [catalog] } = await pool.query('SELECT revision, base FROM xtasis_catalog WHERE id = 1');
  const sections = Object.values(catalog.base);
  const entries = sections.reduce((count, section) => count + section.length, 0);
  console.log(`Neon Postgres: ${entries} entradas en ${sections.length} secciones, revisión ${catalog.revision}; tabla de salas lista.`);
  if (process.argv.includes('--import-redis')) await importRedisRooms();
} catch (error) {
  console.error('No se pudo migrar Neon Postgres:', error.code || error.name, error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
