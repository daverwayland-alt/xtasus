'use client';
import { MotionConfig } from 'motion/react';

/**
 * MotionProvider — Aplica la preferencia de movimiento del sistema a los componentes Motion.
 * @param {object} props Propiedades de la vista.
 * @param {import('react').ReactNode} props.children Contenido hijo que se renderiza.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export default function MotionProvider({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
