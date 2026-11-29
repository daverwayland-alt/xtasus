import { randomUUID } from 'node:crypto';
import { normalizeContent } from '@/features/game/content/configuration';
import { NextResponse } from 'next/server';
import { createRoom } from '@/features/game/server/shared-rooms';
import { initialBasta } from '@/features/basta/server';

/**
 * POST — Crea una sala nueva y devuelve su código de invitación.
 *
 * @param {import('next/server').NextRequest} req Solicitud con el catálogo inicial opcional.
 * @returns {Promise<Response>} Estado inicial con HTTP 201 o detalle del fallo con HTTP 500.
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { config, error } = normalizeContent(body?.contentConfig);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const token = randomUUID();
    const game = await createRoom(config, token, body?.mode === 'basta' ? initialBasta() : undefined);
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
