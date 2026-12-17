import { Pool } from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { EDITABLE_POOLS } from '../content/configuration.js';

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!globalThis.xtasisPool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      enableChannelBinding: true,
      connectionTimeoutMillis: 10000,
    }).on('error', error => console.error('Postgres connection lost', error.code));
    if (process.env.VERCEL) attachDatabasePool(pool);
    globalThis.xtasisPool = pool;
  }
  return globalThis.xtasisPool;
}

export async function transaction(pool, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate(pool) {
  const base = Object.fromEntries(Object.entries(EDITABLE_POOLS).map(([key, pool]) => [key, pool.entries]));
  await transaction(pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock(927546301)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS xtasis_catalog (
        id integer PRIMARY KEY CHECK (id = 1),
        revision integer NOT NULL DEFAULT 0,
        base jsonb NOT NULL,
        changes jsonb NOT NULL DEFAULT '{}'
      );
      CREATE TABLE IF NOT EXISTS xtasis_rooms (
        id text PRIMARY KEY,
        owner_token text NOT NULL,
        revision integer NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now(),
        state jsonb NOT NULL
      );
      CREATE INDEX IF NOT EXISTS xtasis_rooms_activity ON xtasis_rooms (updated_at);
      ALTER TABLE xtasis_rooms ADD COLUMN IF NOT EXISTS members jsonb NOT NULL DEFAULT '{}';
    `);
    await client.query('INSERT INTO xtasis_catalog (id, base) VALUES (1, $1) ON CONFLICT DO NOTHING', [base]);
  });
}
