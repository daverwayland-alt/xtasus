import { cn } from '@/shared/ui/classNames';
import { PlayerSymbol } from './PlayerSymbol';

/**
 * Avatar — Presenta el símbolo de un participante y su estado.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.player Registro del participante.
 * @param {(number|string)} [props.size] Tamaño del elemento visual.
 * @param {boolean} props.active Indica que el elemento o ciclo está activo.
 * @param {boolean} props.dead Indica que el participante no tiene vidas.
 * @param {string} props.className Clases CSS adicionales.
 * @param {object} props.style Estilos CSS adicionales.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Avatar({ player, size = 'md', active, dead, className, style }) {
  return (
    <span
      className={cn('avatar', `avatar-${size}`, active && 'avatar-active', dead && 'avatar-dead', className)}
      style={style}
      aria-label={player?.name}>
      <PlayerSymbol symbol={player?.avatar} />
    </span>
  );
}

/**
 * Pips — Dibuja una marca por vida disponible y por espacio vacío.
 * @param {object} props Propiedades de la vista.
 * @param {number} [props.lives] Número de vidas disponibles.
 * @param {number} [props.max] Número máximo de posiciones representadas.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function Pips({ lives = 0, max = 3 }) {
  return (
    <span className="pips" aria-label={`${lives} de ${max} vidas`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={cn('pip', i >= lives && 'pip-off')} />
      ))}
    </span>
  );
}
