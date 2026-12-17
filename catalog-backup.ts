import { timingSafeEqual } from 'node:crypto';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, enableChannelBinding: true });
pool.on('error', error => console.error('Postgres connection lost', error.code));

export default async function backup(request: Request): Promise<Response> {
  const expected = Buffer.from('Bearer ' + process.env.XTASIS_BACKUP_SECRET);
  const actual = Buffer.from(request.headers.get('Authorization') || '');
  if (!process.env.XTASIS_BACKUP_SECRET || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return new Response(null, { status: 401 });
  }
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });

  const { rows: [catalog] } = await pool.query('SELECT revision, base, changes FROM xtasis_catalog WHERE id = 1');
  return Response.json(catalog, { headers: { 'Cache-Control': 'no-store' } });
}
