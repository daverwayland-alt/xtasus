import { getGame, subscribe, updateGame } from '@/features/game/server/room-store';
import { publicGame, syncBasta } from '@/features/basta/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* SSE: empuja el estado completo de la sala en cada cambio (sin polling).
   El cliente cae a polling automáticamente si la conexión se corta. */
/**
 * GET — Lee una sala existente o abre su canal de eventos según la ruta solicitada.
 * @param {Request} req Solicitud HTTP entrante.
 * @param {object} context Contexto del segmento de Next.js.
 * @param {Promise<{id: string}>} context.params Parámetros asíncronos del segmento de Next.js.
 * @returns {Promise<Response>} Estado en JSON, flujo SSE o respuesta de error.
 */
export async function GET(req, { params }) {
  const { id } = await params;
  const gameId = id.toUpperCase();
  if (!getGame(gameId)) return new Response('Juego no encontrado', { status: 404 });

  const encoder = new TextEncoder();
  /**
   * unsubscribe — Libera o representa la suscripción al estado de una sala.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  let unsubscribe = () => {};
  let heartbeat;

  const stream = new ReadableStream({
    /**
     * start — Abre la suscripción SSE, envía el estado inicial y prepara los latidos.
     * @param {ReadableStreamDefaultController} controller Controlador del flujo de eventos.
     * @returns {void} Sin valor de retorno.
     */
    start(controller) {
      /**
       * send — Codifica el estado de sala como un evento SSE y lo encola.
       * @param {object} game Estado completo que se envía al cliente SSE.
       * @returns {void} Sin valor de retorno.
       */
      const send = game => controller.enqueue(encoder.encode(`data: ${JSON.stringify(publicGame(game))}\n\n`));
      /**
       * cleanup — Detiene el latido, cancela la suscripción y cierra la transmisión.
       *
       * Sin parámetros.
       * @returns {void} Sin valor de retorno.
       */
      const cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      };

      send(syncBasta(gameId, getGame, updateGame));
      unsubscribe = subscribe(gameId, send);
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          cleanup();
        }
      }, 15000);

      req.signal.addEventListener('abort', cleanup);
    },
    /**
     * cancel — Libera los recursos del flujo cuando el navegador lo cancela.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    cancel() {
      clearInterval(heartbeat);
      unsubscribe();
    },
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
