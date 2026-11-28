import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * cn — Combina clases condicionales y resuelve conflictos de utilidades Tailwind.
 * @param {...*} inputs Entradas condicionales de nombres de clase.
 * @returns {string} Cadena consolidada de clases aplicables.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
