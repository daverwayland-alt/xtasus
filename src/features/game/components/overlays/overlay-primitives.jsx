'use client';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Avatar } from '@/features/game/components/players/Avatar';
import { feel } from '@/shared/browser/feedback';

const NO_PLAYER = { id: '', name: '', avatar: '' };
/**
 * find — Busca al participante por ID y devuelve un objeto vacío seguro si no existe.
 * @param {object[]} players Participantes de la mesa.
 * @param {string} id Identificador del registro consultado.
 * @returns {object} Participante encontrado o un registro vacío seguro.
 */
export const find = (players, id) => players.find(p => p.id === id) ?? NO_PLAYER;
/**
 * aliveOf — Filtra los participantes sin vidas disponibles para el modo.
 * @param {object[]} players Participantes de la mesa.
 * @param {Object<string, number>} lives Mapa de vidas por participante.
 * @returns {object[]} Participantes aptos según el mapa de vidas.
 */
export const aliveOf = (players, lives) => players.filter(p => (lives[p.id] ?? 1) > 0);

const pop = {
  initial: { opacity: 0, scale: 0.8, y: 30 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.9, y: 20 },
  transition: { type: 'spring', stiffness: 300, damping: 24 },
};

/**
 * Shell — Presenta el marco animado y el fondo de una superposición.
 * @param {object} props Propiedades de la vista.
 * @param {import('react').ReactNode} props.children Contenido hijo que se renderiza.
 * @param {string} [props.accent] Color de énfasis del marco.
 * @param {number} props.z Nivel de apilamiento opcional de la superposición.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Shell({ children, accent = 'var(--accent)', z }) {
  return (
    <motion.div className="overlay" style={z ? { zIndex: z } : undefined} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div {...pop} className="sheet text-center" style={{ borderColor: accent, boxShadow: `0 0 70px color-mix(in srgb, ${accent} 35%, transparent), 0 30px 90px rgba(0,0,0,.7)` }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * PlayerGrid — Presenta una cuadrícula de participantes seleccionables.
 * @param {object} props Propiedades de la vista.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Function} props.onPick Recibe el identificador elegido.
 * @param {string} props.disabledId Identificador deshabilitado en la cuadrícula.
 * @param {string} props.pickedId Identificador marcado como elegido.
 * @param {number} [props.cols] Columnas de la cuadrícula.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function PlayerGrid({ players, onPick, disabledId, pickedId, cols = 3 }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {players.map(p => {
        const disabled = p.id === disabledId;
        const picked = p.id === pickedId;
        return (
          <motion.button
            key={p.id}
            type="button"
            whileTap={{ scale: disabled ? 1 : 0.88 }}
            disabled={disabled}
            onClick={() => { feel('pop', 'medium'); onPick(p.id); }}
            className="panel-2 flex flex-col items-center gap-1.5 py-3"
            style={{ cursor: disabled ? 'default' : 'pointer', color: 'var(--paper)', opacity: disabled ? 0.35 : 1, borderColor: picked ? 'var(--accent)' : undefined }}>
            <Avatar player={p} size="md" active={picked} />
            <span className="text-[0.7rem] font-bold truncate max-w-full px-1">{p.name}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/* Diferencia de reloj servidor-cliente: el estado llega casi al instante, así que startedAt ≈ ahora. */
/**
 * useServerOffset — Estima el desplazamiento del reloj local respecto al inicio comunicado.
 * @param {number} startedAt Marca temporal del comienzo de la ronda.
 * @returns {number} Desplazamiento temporal en milisegundos.
 */
export function useServerOffset(startedAt) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (startedAt) setOffset(startedAt - Date.now());
  }, [startedAt]);
  return offset;
}

/**
 * useNow — Actualiza la marca temporal mientras la vista necesita un reloj vivo.
 * @param {boolean} active Indica que el elemento o ciclo está activo.
 * @param {number} [ms] Intervalo de actualización en milisegundos.
 * @returns {number} Marca temporal Unix en milisegundos.
 */
export function useNow(active, ms = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const iv = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(iv);
  }, [active, ms]);
  return now;
}
