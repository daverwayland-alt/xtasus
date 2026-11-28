'use client';
import { useSyncExternalStore } from 'react';

const KEY = 'xtasis_settings';
const DEFAULTS = { sound: true, haptics: true, narrator: false, contentConfig: Object.freeze({}) };

let cache = null;
const listeners = new Set();

/**
 * read — Lee y combina las preferencias del dispositivo con sus valores iniciales.
 *
 * Sin parámetros.
 * @returns {object} Preferencias combinadas que se usan en el dispositivo.
 */
function read() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

/**
 * getSettings — Devuelve la instantánea actual de preferencias del dispositivo.
 *
 * Sin parámetros.
 * @returns {object} Instantánea almacenada de las preferencias.
 */
export function getSettings() {
  return typeof window === 'undefined' ? DEFAULTS : read();
}

/**
 * setSetting — Actualiza, persiste y publica una preferencia del dispositivo.
 * @param {string} key Clave de la opción o estadística que cambia.
 * @param {*} value Dato recibido o nuevo valor.
 * @returns {void} Sin valor de retorno.
 */
export function setSetting(key, value) {
  cache = { ...read(), [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach(l => l());
}

/**
 * subscribe — Registra un observador y devuelve una función para cancelarlo.
 * @param {Function} cb Observador al que se notifica un cambio.
 * @returns {Function} Función que retira el observador.
 */
const subscribe = cb => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/**
 * useSettings — Suscribe el componente React a las preferencias del dispositivo.
 *
 * Sin parámetros.
 * @returns {object} Preferencias vigentes suscritas en React.
 */
export function useSettings() {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULTS);
}
