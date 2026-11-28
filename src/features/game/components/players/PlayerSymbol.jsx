import { LuSparkles, LuHeart, LuFlame, LuMoon, LuCrown, LuGem, LuZap, LuOrbit, LuFlower2, LuEye, LuInfinity, LuStar, LuShield, LuFeather, LuFingerprint, LuSmile, LuDiamond, LuFocus, LuSun, LuWaves } from 'react-icons/lu';
import { symbolId } from '@/features/game/content/symbols';

const ICONS = { spark: LuSparkles, heart: LuHeart, flame: LuFlame, moon: LuMoon, crown: LuCrown, gem: LuGem, bolt: LuZap, orbit: LuOrbit, flower: LuFlower2, eye: LuEye, infinity: LuInfinity, star: LuStar, shield: LuShield, feather: LuFeather, fingerprint: LuFingerprint, smile: LuSmile, diamond: LuDiamond, focus: LuFocus, sun: LuSun, waves: LuWaves };

/**
 * PlayerSymbol — Renderiza el icono correspondiente a un símbolo de juego.
 * @param {object} props Propiedades de la vista.
 * @param {string} props.symbol Identificador moderno o símbolo histórico.
 * @param {(number|string)} [props.size] Tamaño del elemento visual.
 * @param {object} [props.props] Atributos adicionales del elemento.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function PlayerSymbol({ symbol, size = '1em', ...props }) {
  const Icon = ICONS[symbolId(symbol)];
  return Icon ? <Icon size={size} strokeWidth={1.9} className="player-symbol" aria-hidden="true" focusable="false" {...props} /> : <span className="player-symbol-fallback" aria-hidden="true">{symbol || '✦'}</span>;
}
