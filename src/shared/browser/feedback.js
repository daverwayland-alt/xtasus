'use client';
import { getSettings } from './settings';

/* Sonido sintetizado con WebAudio (sin archivos) + vibración háptica. */
let ctx = null;

/**
 * audio — Obtiene el contexto de audio del navegador si está disponible.
 *
 * Sin parámetros.
 * @returns {(AudioContext|null)} Contexto de audio disponible o null.
 */
function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/**
 * tone — Programa una nota sintetizada con frecuencia, volumen y duración configurables.
 * @param {object} note Datos de configuración para la operación.
 * @param {number} [note.f] Frecuencia inicial de la nota en hercios.
 * @param {number} note.to Frecuencia final de la nota en hercios.
 * @param {number} [note.dur] Duración de la nota en segundos.
 * @param {string} [note.type] Tipo de carta o subtipo solicitado por la operación.
 * @param {number} [note.vol] Volumen relativo de la nota.
 * @param {number} [note.delay] Demora previa al efecto.
 * @returns {void} Sin valor de retorno.
 */
function tone({ f = 440, to, dur = 0.12, type = 'sine', vol = 0.08, delay = 0 }) {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  /**
   * click — Reproduce el sonido breve de interacción.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  click: () => tone({ f: 520, to: 380, dur: 0.07, type: 'triangle', vol: 0.06 }),
  /**
   * tick — Actualiza la cuenta atrás a partir del reloj actual.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  tick: () => tone({ f: 900, dur: 0.04, type: 'square', vol: 0.03 }),
  /**
   * pop — Reproduce el sonido de extraer una carta.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  pop: () => tone({ f: 300, to: 760, dur: 0.1, type: 'sine', vol: 0.08 }),
  /**
   * reveal — Reproduce el sonido de revelación.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  reveal: () => {
    tone({ f: 330, to: 660, dur: 0.18, type: 'sawtooth', vol: 0.05 });
    tone({ f: 660, to: 990, dur: 0.22, type: 'triangle', vol: 0.05, delay: 0.1 });
  },
  /**
   * success — Reproduce la secuencia sonora de acierto.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  success: () => [523, 659, 784].forEach((f, i) => tone({ f, dur: 0.16, type: 'triangle', vol: 0.07, delay: i * 0.08 })),
  /**
   * fail — Reproduce la secuencia sonora de fallo.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  fail: () => {
    tone({ f: 220, to: 90, dur: 0.35, type: 'sawtooth', vol: 0.07 });
    tone({ f: 165, to: 70, dur: 0.4, type: 'square', vol: 0.04, delay: 0.05 });
  },
  /**
   * levelup — Reproduce la secuencia sonora de cambio de nivel.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  levelup: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone({ f, dur: 0.2, type: 'sawtooth', vol: 0.05, delay: i * 0.09 })),
  /**
   * bomb — Reproduce la alerta sonora de la bomba.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  bomb: () => tone({ f: 1200, dur: 0.05, type: 'square', vol: 0.05 }),
  /**
   * boom — Reproduce el sonido de explosión.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  boom: () => {
    tone({ f: 140, to: 30, dur: 0.7, type: 'sawtooth', vol: 0.18 });
    tone({ f: 80, to: 20, dur: 0.8, type: 'square', vol: 0.12 });
  },
  /**
   * chaos — Reproduce la señal sonora de evento sorpresa.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  chaos: () => {
    [200, 300, 200, 400].forEach((f, i) => tone({ f, to: f * 1.6, dur: 0.12, type: 'square', vol: 0.05, delay: i * 0.07 }));
  },
  /**
   * water — Reproduce el sonido asociado a la pausa.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  water: () => {
    tone({ f: 700, to: 1100, dur: 0.12, type: 'sine', vol: 0.06 });
    tone({ f: 900, to: 1400, dur: 0.14, type: 'sine', vol: 0.05, delay: 0.1 });
  },
};

/**
 * sfx — Ejecuta el efecto de audio elegido cuando está habilitado.
 * @param {string} name Nombre visible o clave de efecto.
 * @returns {void} Sin valor de retorno.
 */
export function sfx(name) {
  if (!getSettings().sound) return;
  try {
    SOUNDS[name]?.();
  } catch {}
}

const PATTERNS = {
  light: 10,
  medium: 22,
  heavy: [40, 30, 60],
  success: [15, 40, 15],
  fail: [70, 40, 70, 40, 120],
  boom: [160, 60, 220],
  tick: 6,
};

/**
 * haptic — Activa el patrón de vibración permitido por los ajustes y el navegador.
 * @param {string} [kind] Clave del modo de juego o patrón háptico.
 * @returns {void} Sin valor de retorno.
 */
function haptic(kind = 'light') {
  if (!getSettings().haptics) return;
  try {
    navigator.vibrate?.(PATTERNS[kind] ?? 10);
  } catch {}
}

/* Combo útil: sonido + vibración */
/**
 * feel — Combina un efecto sonoro con confirmación háptica.
 * @param {string} sound Nombre del efecto sonoro.
 * @param {string} [vibe] Clave del patrón de vibración.
 * @returns {void} Sin valor de retorno.
 */
export function feel(sound, vibe = 'light') {
  sfx(sound);
  haptic(vibe);
}

/* Narrador (speechSynthesis) */
/**
 * speak — Lee un texto con la voz del navegador si el narrador está activo.
 * @param {string} text Texto que se escribe, comparte o pronuncia.
 * @returns {void} Sin valor de retorno.
 */
export function speak(text) {
  if (typeof window === 'undefined' || !getSettings().narrator || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-MX';
    u.rate = 1.02;
    u.pitch = 0.9;
    window.speechSynthesis.speak(u);
  } catch {}
}

/**
 * stopSpeaking — Cancela la locución en curso.
 *
 * Sin parámetros.
 * @returns {void} Sin valor de retorno.
 */
export function stopSpeaking() {
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
