'use client';
import { useEffect } from 'react';

/* Mantiene la pantalla encendida mientras `active` (se re-solicita al volver a la pestaña). */
/**
 * useWakeLock — Solicita mantener la pantalla activa durante la partida y libera el bloqueo al salir.
 * @param {boolean} [active] Indica que el elemento o ciclo está activo.
 * @returns {void} Sin valor de retorno.
 */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock = null;
    let cancelled = false;

    /**
     * request — Solicita el bloqueo de pantalla si la API está disponible.
     *
     * Sin parámetros.
     * @returns {Promise<void>} Se resuelve al terminar la operación.
     */
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) lock.release().catch(() => {});
      } catch {}
    };
    /**
     * onVisible — Restablece el bloqueo de pantalla cuando la página vuelve a estar visible.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const onVisible = () => document.visibilityState === 'visible' && request();

    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
