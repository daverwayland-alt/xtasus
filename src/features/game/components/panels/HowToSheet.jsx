'use client';
import { Sheet } from '@/shared/ui/Drawer';
import { LEVEL_THEME } from '@/features/game/content/modes';
import { PlayerSymbol } from '../players/PlayerSymbol';

const MODES = [
  { e: '🎯', t: 'Quién es más probable', d: 'Todos votan a alguien. El más señalado bebe.' },
  { e: '🙋', t: 'Yo nunca', d: 'Quien sí lo hizo, bebe. Se revelan todos al mismo tiempo.' },
  { e: '💣', t: 'Papa caliente', d: 'Pasa la bomba antes de que explote. Quien la tenga pierde una vida.' },
  { e: '📜', t: 'Leyes', d: 'Cualquiera dicta una regla vigente para toda la mesa.' },
  { e: '🌪️', t: 'Caos', d: 'Cada ciertos turnos cae un evento sorpresa para todos.' },
  { e: '🕵️', t: 'Misión secreta', d: 'Cada quien tiene una misión. Cúmplela sin que te descubran.' },
];

/**
 * HowToSheet — Muestra el reglamento breve y los niveles de la partida.
 * @param {object} props Propiedades de la vista.
 * @param {boolean} props.open Estado abierto del panel.
 * @param {Function} props.onOpenChange Recibe el siguiente estado abierto o cerrado.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function HowToSheet({ open, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Cómo jugar">
      <ol className="flex flex-col gap-3 text-sm leading-relaxed" style={{ color: 'var(--paper)' }}>
        <li>
          <b className="font-display text-xs uppercase" style={{ color: 'var(--accent)' }}>1 · Todos entran</b>
          <br />
          Uno crea la sala y comparte el código o el QR. De 2 a 8 jugadores, cada uno desde su celular.
        </li>
        <li>
          <b className="font-display text-xs uppercase" style={{ color: 'var(--accent)' }}>2 · Tu turno</b>
          <br />
          Elige verdad, reto o al azar. Después de tres verdades seguidas en la mesa, el siguiente turno abre un reto con complemento. Puedes pasar cualquier carta.
        </li>
        <li>
          <b className="font-display text-xs uppercase" style={{ color: 'var(--accent)' }}>3 · Vidas y comodines</b>
          <br />
          Empiezas con tres vidas y pierdes una si pasas una carta. Usa los comodines durante la partida. El último jugador en pie gana.
        </li>
      </ol>

      <p className="eyebrow mt-5 mb-2">Niveles</p>
      <div className="flex flex-col gap-2">
        {Object.entries(LEVEL_THEME).map(([n, t]) => (
          <div key={n} className="panel-2 flex items-center gap-3" style={{ padding: '0.6rem 0.8rem', borderColor: t.color }}>
            <span className="text-xl"><PlayerSymbol symbol={t.emoji} /></span>
            <div>
              <p className="font-display text-xs font-extrabold uppercase" style={{ color: t.color }}>
                {n} · {t.label}
              </p>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {t.tag}
              </p>
            </div>
          </div>
        ))}
      </div>

      <p className="eyebrow mt-5 mb-2">Modos sorpresa</p>
      <div className="grid grid-cols-2 gap-2">
        {MODES.map(m => (
          <div key={m.t} className="panel-2" style={{ padding: '0.7rem' }}>
            <span className="text-xl">{m.e}</span>
            <p className="font-display text-[0.68rem] font-extrabold uppercase mt-1">{m.t}</p>
            <p className="text-[0.7rem] mt-0.5" style={{ color: 'var(--muted)' }}>
              {m.d}
            </p>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
