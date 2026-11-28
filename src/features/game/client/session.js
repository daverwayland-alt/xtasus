'use client';

/* Sesión persistente: permite reconectar a la sala si se cierra la pestaña o se bloquea el celular. */
const KEY = 'xtasis_session';

/**
 * saveSession — Guarda la identidad local de la partida en localStorage y sessionStorage.
 * @param {object} session Datos de configuración para la operación.
 * @param {string} session.gameId Código de invitación de la sala.
 * @param {string} session.playerId Identificador del participante.
 * @param {boolean} session.isHost Indica si el jugador es anfitrión.
 * @param {string} session.name Nombre visible o clave de efecto.
 * @returns {void} Sin valor de retorno.
 */
export function saveSession({ gameId, playerId, isHost, name }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ gameId, playerId, isHost: !!isHost, name, at: Date.now() }));
    sessionStorage.setItem('playerId', playerId);
    sessionStorage.setItem('isHost', isHost ? 'true' : 'false');
    if (name) sessionStorage.setItem('playerName', name);
  } catch {}
}

/**
 * loadSession — Lee y valida la vigencia de la última identidad guardada.
 *
 * Sin parámetros.
 * @returns {(object|null)} Datos de la sesión vigente o null.
 */
export function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s || Date.now() - s.at > 6 * 60 * 60 * 1000) return null;
    return s;
  } catch {
    return null;
  }
}

/**
 * clearSession — Borra la identidad de Xtasis de los dos almacenes del navegador.
 *
 * Sin parámetros.
 * @returns {void} Sin valor de retorno.
 */
export function clearSession() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem('playerId');
    sessionStorage.removeItem('isHost');
    sessionStorage.removeItem('playerName');
  } catch {}
}

/* Identidad vigente para la sala actual (sessionStorage primero, luego localStorage). */
/**
 * currentIdentity — Resuelve la identidad de la pestaña o recupera la de la sala desde localStorage.
 * @param {string} gameId Código de invitación de la sala.
 * @returns {object} ID de jugador y condición de anfitrión.
 */
export function currentIdentity(gameId) {
  try {
    const pid = sessionStorage.getItem('playerId');
    if (pid) return { playerId: pid, isHost: sessionStorage.getItem('isHost') === 'true' };
    const s = loadSession();
    if (s && s.gameId === gameId) {
      sessionStorage.setItem('playerId', s.playerId);
      sessionStorage.setItem('isHost', s.isHost ? 'true' : 'false');
      return { playerId: s.playerId, isHost: s.isHost };
    }
  } catch {}
  return { playerId: '', isHost: false };
}
