'use client';
import NumberFlow from '@number-flow/react';

/* Número animado (dígitos que ruedan). */
/**
 * Ticker — Presenta un valor que puede cambiar de forma animada.
 * @param {object} props Propiedades de la vista.
 * @param {*} props.value Dato recibido o nuevo valor.
 * @param {string} props.className Clases CSS adicionales.
 * @param {object} props.style Estilos CSS adicionales.
 * @param {import('react').ReactNode} props.prefix Contenido anterior al número.
 * @param {import('react').ReactNode} props.suffix Contenido posterior al número.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Ticker({ value, className, style, prefix, suffix }) {
  return <NumberFlow value={value} className={className} style={style} prefix={prefix} suffix={suffix} />;
}
