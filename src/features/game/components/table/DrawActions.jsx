'use client';

import { motion } from 'motion/react';
import { LuArrowUpRight, LuFlame, LuMessageCircle, LuShuffle } from 'react-icons/lu';
import { Btn, Spinner } from '@/shared/ui/Btn';
import styles from './DrawActions.module.css';

const choices = [
  { type: 'truth', label: 'Verdad', Icon: LuMessageCircle },
  { type: 'dare', label: 'Reto', Icon: LuFlame },
];

/**
 * DrawActions — Presenta las opciones para sacar una carta al inicio del turno.
 * @param {object} props Propiedades de la vista.
 * @param {Function} props.onDraw Recibe el tipo de carta elegido.
 * @param {boolean} [props.busy] Bloquea las opciones durante la extracción.
 * @returns {import('react').ReactNode} Controles compartidos entre ambas modalidades.
 */
export function DrawActions({ onDraw, busy = false }) {
  return (
    <motion.div
      className={styles.actions}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      aria-busy={busy}>
      <div className={styles.choices}>
        {choices.map(({ type, label, Icon }) => (
          <Btn
            key={type}
            className={styles.choice}
            data-kind={type}
            onClick={() => onDraw(type)}
            disabled={busy}>
            <Icon className={styles.symbol} size={19} aria-hidden="true" />
            <span>{label}</span>
            <LuArrowUpRight className={styles.arrow} size={15} aria-hidden="true" />
          </Btn>
        ))}
      </div>
      <Btn className={styles.random} onClick={() => onDraw('random')} disabled={busy}>
        <span aria-hidden="true">{busy ? <Spinner size={14} /> : <LuShuffle size={15} />}</span>
        Sorpréndeme
      </Btn>
    </motion.div>
  );
}
