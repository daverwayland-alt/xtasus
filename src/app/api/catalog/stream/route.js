import { getCatalog } from '@/features/game/server/catalog-store';
import { stateStream } from '@/features/game/server/state-stream';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  return stateStream(request, await getCatalog(), getCatalog,
    'SELECT revision FROM xtasis_catalog WHERE id = 1', [], catalog => catalog.contentRevision);
}
