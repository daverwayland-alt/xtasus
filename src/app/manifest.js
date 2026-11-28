/**
 * manifest — Declara metadatos, iconos y modo de instalación de Xtasis.
 *
 * Sin parámetros.
 * @returns {object} Metadatos del manifiesto web de Xtasis.
 */
export default function manifest() {
  return {
    name: 'Xtasis · Verdad o reto',
    short_name: 'Xtasis',
    description: 'Juego privado de verdad o reto para mayores de 18 años.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#060204',
    theme_color: '#060204',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
