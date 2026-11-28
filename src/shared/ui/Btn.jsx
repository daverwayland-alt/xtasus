'use client';
import { motion } from 'motion/react';
import { cn } from '@/shared/ui/classNames';
import { feel } from '@/shared/browser/feedback';

/* Botón con peso físico: spring al presionar + sonido/háptico. */
/**
 * Btn — Renderiza un botón reutilizable con variantes, tamaños y confirmación táctil.
 * @param {object} props Propiedades de la vista.
 * @param {string} props.className Clases CSS adicionales.
 * @param {string} [props.variant] Variante visual del botón.
 * @param {(number|string)} [props.size] Tamaño del elemento visual.
 * @param {boolean} props.full Expande el botón a todo el ancho disponible.
 * @param {import('react').ReactNode} props.icon Icono o símbolo decorativo del control.
 * @param {boolean} props.quiet Suprime la confirmación de sonido del botón.
 * @param {Function} props.onClick Controlador de activación del botón.
 * @param {import('react').ReactNode} props.children Contenido hijo que se renderiza.
 * @param {object} [props.rest] Atributos adicionales del elemento.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Btn({ className, variant = '', size = '', full, icon, quiet, onClick, children, ...rest }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 700, damping: 22 }}
      className={cn(
        'btn',
        variant && `btn-${variant}`,
        size && `btn-${size}`,
        full && 'btn-full',
        icon && 'btn-icon',
        className,
      )}
      onClick={e => {
        if (!quiet) feel('click', 'light');
        onClick?.(e);
      }}
      {...rest}>
      {children}
    </motion.button>
  );
}

/**
 * Spinner — Renderiza el indicador de espera con el tamaño elegido.
 * @param {object} props Propiedades de la vista.
 * @param {number} [props.size] Tamaño del elemento visual.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Spinner({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      className="anim-spin"
      aria-label="Cargando">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
