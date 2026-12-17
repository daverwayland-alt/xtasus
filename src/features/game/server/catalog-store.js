import { normalizeContent } from '../content/configuration';
import { database } from './database';

export function catalogSnapshot({ base, changes, revision }) {
  return { contentConfig: { ...changes, base }, contentRevision: revision };
}

export async function getCatalog(db = database()) {
  const { rows: [row] } = await db.query('SELECT base, changes, revision FROM xtasis_catalog WHERE id = 1');
  return catalogSnapshot(row);
}

export async function saveCatalog(input, revision, db = database()) {
  if (input === undefined || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) {
    return { error: 'El catálogo o su revisión no son válidos.', status: 400 };
  }
  const current = await getCatalog(db);
  const { config, error } = normalizeContent(input, current.contentConfig.base);
  if (error) return { error, status: 400 };

  const { rows: [row] } = await db.query(`
    UPDATE xtasis_catalog SET changes = $1, revision = revision + 1
    WHERE id = 1 AND revision = $2 RETURNING base, changes, revision
  `, [config, revision]);
  if (!row) return { error: 'El contenido cambió. Vuelve a abrir el editor para cargar la última versión.', status: 409 };
  return catalogSnapshot(row);
}
