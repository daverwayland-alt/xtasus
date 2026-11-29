import { readRoom, subscribeToRoom } from '@/features/game/server/shared-rooms';
import { publicGame } from '@/features/basta/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req, { params }) {
  const { id } = await params;
  const gameId = id.toUpperCase();
  let initial;
  try {
    initial = await readRoom(gameId);
  } catch {
    return new Response('No se pudo conectar con la sala', { status: 503 });
  }
  if (!initial) return new Response('Juego no encontrado', { status: 404 });

  const encoder = new TextEncoder();
  let unsubscribe;
  let heartbeat;
  let close;
  let active = true;

  function cleanup() {
    if (!active) return;
    active = false;
    clearInterval(heartbeat);
    unsubscribe?.();
    req.signal.removeEventListener('abort', cleanup);
    try { close?.(); } catch {}
  }

  const stream = new ReadableStream({
    start(controller) {
      close = () => controller.close();
      if (req.signal.aborted) return cleanup();
      const enqueue = chunk => {
        if (!active) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch { cleanup(); }
      };
      const send = game => enqueue(`data: ${JSON.stringify(publicGame(game))}\n\n`);
      send(initial);
      if (!active) return;
      unsubscribe = subscribeToRoom(gameId, initial, send, cleanup);
      heartbeat = setInterval(() => enqueue(': ping\n\n'), 15000);
      req.signal.addEventListener('abort', cleanup, { once: true });
    },
    cancel: cleanup,
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
