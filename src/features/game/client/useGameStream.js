'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

/* Estado en vivo de la sala: SSE con reconexión automática y polling de respaldo. */
/**
 * useGameStream — Sincroniza una sala mediante SSE y activa sondeo cuando falla la conexión.
 * @param {string} gameId Código de invitación de la sala.
 * @param {object} [options] Datos de configuración para la operación.
 * @param {Function} options.onGone Acción que se ejecuta si desaparece la sala.
 * @returns {object} Estado actual, indicador de conexión y función para incorporar una respuesta.
 */
export function useGameStream(gameId, { onGone } = {}) {
  const [game, setGame] = useState(null);
  const [live, setLive] = useState(false);
  const goneRef = useRef(onGone);
  useEffect(() => {
    goneRef.current = onGone;
  });

  /**
   * apply — Adopta un estado nuevo y conserva la referencia si su contenido es idéntico.
   * @param {object} data Datos recibidos para actualizar o presentar.
   * @returns {void} Sin valor de retorno.
   */
  const apply = useCallback(data => {
    setGame(prev => {
      if (prev?.id !== data.id) return data;
      if (data.roomRevision < prev.roomRevision) {
        return data.contentRevision > prev.contentRevision
          ? { ...prev, contentConfig: data.contentConfig, contentRevision: data.contentRevision }
          : prev;
      }
      if (data.contentRevision < prev.contentRevision) {
        return { ...data, contentConfig: prev.contentConfig, contentRevision: prev.contentRevision };
      }
      return data.roomRevision === prev.roomRevision && data.contentRevision === prev.contentRevision ? prev : data;
    });
  }, []);

  useEffect(() => {
    let closed = false;
    let es = null;
    let pollTimer = null;
    let retry = null;

    /* Un 404 suelto no significa que la sala murió (varias instancias, reinicios, red móvil):
       solo se da por perdida tras varios 404 seguidos. */
    let misses = 0;
    /**
     * poll — Consulta la sala por HTTP y acumula ausencias antes de declarar pérdida.
     *
     * Sin parámetros.
     * @returns {Promise<void>} Se resuelve al terminar la operación.
     */
    const poll = async () => {
      try {
        const res = await fetch(`/api/game/${gameId}`, { cache: 'no-store' });
        if (res.status === 404) {
          if (++misses >= 5 && !closed) goneRef.current?.();
          return;
        }
        if (res.ok && !closed) {
          misses = 0;
          apply(await res.json());
        }
      } catch {}
    };

    /**
     * startPolling — Inicia el sondeo de respaldo una sola vez.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const startPolling = () => {
      if (pollTimer) return;
      poll();
      pollTimer = setInterval(poll, 1500);
    };
    /**
     * stopPolling — Cancela el sondeo de respaldo y libera el intervalo.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const stopPolling = () => {
      clearInterval(pollTimer);
      pollTimer = null;
    };

    /**
     * connect — Abre EventSource, escucha cambios y prepara la reconexión ante errores.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const connect = () => {
      if (closed || typeof EventSource === 'undefined') return startPolling();
      es = new EventSource(`/api/game/${gameId}/stream`);
      es.onopen = () => {
        setLive(true);
        stopPolling();
      };
      es.onmessage = e => {
        try {
          apply(JSON.parse(e.data));
        } catch {}
      };
      es.onerror = () => {
        setLive(false);
        es?.close();
        startPolling();
        retry = setTimeout(connect, 4000);
      };
    };

    poll(); // primer estado inmediato, sin esperar al stream
    connect();

    return () => {
      closed = true;
      es?.close();
      stopPolling();
      clearTimeout(retry);
    };
  }, [gameId, apply]);

  /* Aplicar respuesta de un POST al instante (optimista) */
  /**
   * push — Incorpora inmediatamente el estado recibido tras una operación HTTP.
   * @param {object} data Datos recibidos para actualizar o presentar.
   * @returns {void} Sin valor de retorno.
   */
  const push = useCallback(data => data && apply(data), [apply]);

  return { game, live, push };
}

/* POST helper para acciones del juego */
/**
 * act — Envía una acción JSON a la sala y normaliza la respuesta o error de red.
 * @param {string} gameId Código de invitación de la sala.
 * @param {object} body Cuerpo JSON con la acción y sus argumentos.
 * @returns {Promise<(object|null)>} Estado, objeto de error o null si falla el transporte.
 */
export async function act(gameId, body) {
  try {
    const res = await fetch(`/api/game/${gameId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * roomContentSettings — Prepara el acceso al editor de contenido de una sala.
 * @param {object} game Estado compartido de la sala.
 * @param {string} playerId Jugador del navegador.
 * @param {Function} push Aplica el estado confirmado en la interfaz.
 * @returns {object} Catálogo, permisos, revisión y operación de guardado.
 */
export function roomContentSettings(game, playerId, push) {
  return {
    canEdit: Boolean(game?.players.some(player => player.id === playerId && player.isHost)),
    config: game?.contentConfig,
    revision: game?.contentRevision ?? 0,
    /**
     * save — Actualiza el catálogo si la revisión sigue vigente.
     * @param {object} config Catálogo validado.
     * @param {number} revision Revisión desde la que se editó.
     * @returns {Promise<object>} Revisión confirmada o error visible.
     */
    async save(config, revision) {
      const result = await act(game.id, { action: 'configureContent', playerId, config, revision });
      if (!result?.id) return { error: result?.error || 'No se pudo guardar el catálogo compartido.' };
      push(result);
      return { revision: result.contentRevision };
    },
  };
}
