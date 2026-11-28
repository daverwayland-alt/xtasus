import { redirect } from 'next/navigation';

/**
 * RetiredLoungePage — Redirige las direcciones antiguas del lounge a la portada.
 *
 * Sin parámetros.
 * @returns {never} Vista React que se renderiza.
 */
export default function RetiredLoungePage() {
  redirect('/');
}
