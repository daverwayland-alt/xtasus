import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createGame } from '@/features/game/server/room-store';
import { initialBasta } from '@/features/basta/server';

/**
 * POST — Crea una sala nueva y devuelve su código de invitación.
 *
 * @param {import('next/server').NextRequest} req Solicitud para crear una sala.
 * @returns {Promise<Response>} Estado inicial con HTTP 201 o detalle del fallo con HTTP 500.
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => null);
    const token = randomUUID();
    const game = await createGame(token, body?.mode === 'basta' ? initialBasta() : undefined);
    const response = NextResponse.json(game, { status: 201 });
    response.cookies.set('xtasis_room_owner', token, {
      httpOnly: true,
      secure: req.nextUrl.protocol === 'https:',
      sameSite: 'strict',
      path: '/api/game/' + game.id,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Failed to create game' }, { status: 500 });
  }
}
