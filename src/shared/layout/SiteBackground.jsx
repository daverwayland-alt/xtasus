/**
 * SiteBackground — Renderiza el fondo y la textura de la aplicación.
 *
 * Sin parámetros.
 * @returns {import('react').ReactNode} Capas de fondo decorativas.
 */
export default function SiteBackground() {
  return (
    <>
      <div className="site-bg" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
    </>
  );
}
