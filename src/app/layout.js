import { Outfit, Poppins, JetBrains_Mono, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import SiteBackground from '@/shared/layout/SiteBackground';
import { Toaster } from 'sonner';
import MotionProvider from '@/shared/layout/MotionProvider';
import './night.css';
import './desktop.css';

/* Contemporary geometric display and a quiet, readable body face. */
const display = Outfit({
  variable: '--font-display',
  subsets: ['latin'],
  display: 'swap',
});
const cardFace = Cormorant_Garamond({
  variable: '--font-card',
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  display: 'swap',
});
const body = Poppins({
  variable: '--font-body',
  weight: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
  display: 'swap',
});
const mono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata = {
  title: 'Xtasis · Verdad o reto',
  description: 'Juego privado de verdad o reto para mayores de 18 años.',
  robots: { index: false, follow: false },
  applicationName: 'Xtasis',
  appleWebApp: { capable: true, title: 'Xtasis', statusBarStyle: 'black-translucent' },
};

export const viewport = {
  themeColor: '#060204',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/**
 * RootLayout — Configura idioma, tipografías, fondo, movimiento y avisos de toda la aplicación.
 * @param {object} props Propiedades de la vista.
 * @param {import('react').ReactNode} props.children Contenido hijo que se renderiza.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${mono.variable} ${cardFace.variable}`}>
      <body suppressHydrationWarning>
        <SiteBackground />
        <MotionProvider><div className="page-root">{children}</div></MotionProvider>
        <Toaster
          position="top-center"
          theme="dark"
          toastOptions={{
            style: {
              background: 'var(--ink-2)',
              border: '1.5px solid var(--accent)',
              color: 'var(--paper)',
              fontFamily: 'var(--font-body)',
              fontWeight: 700,
            },
          }}
        />
      </body>
    </html>
  );
}
