import { readRoom } from '@/features/game/server/room-store';
import { publicGame } from '@/features/basta/server';
import { stateStream } from '@/features/game/server/state-stream';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
  const { id } = await params;
  const gameId = id.toUpperCase();
  const read = async () => publicGame(await readRoom(gameId));
  const game = await read();
  if (!game) return new Response('Juego no encontrado', { status: 404 });
  return stateStream(request, game, read, `
    SELECT room.revision AS room_revision, catalog.revision AS catalog_revision
    FROM xtasis_rooms room CROSS JOIN xtasis_catalog catalog
    WHERE room.id = $1 AND catalog.id = 1
  `, [gameId], state => state.roomRevision + '/' + state.contentRevision, {
    liveCheckMs: game.basta ? 1000 : 20000,
  });
}
