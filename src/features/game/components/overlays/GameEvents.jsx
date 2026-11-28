'use client';
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Btn } from '@/shared/ui/Btn';
import { Avatar } from '@/features/game/components/players/Avatar';
import { PlayerSymbol } from '@/features/game/components/players/PlayerSymbol';
import { feel } from '@/shared/browser/feedback';
import { HEAT_MAX } from '@/features/game/content/special-modes';

import { Shell, find, useNow } from './overlay-primitives';

/* ═══════════════════ Cinemática de cóctel (todas las pantallas) ═══════════════════ */
const FX_TONE = {
  heal: { color: '#ffb3c0', label: 'Bendición' },
  curse: { color: '#ff2d4d', label: 'Maldición' },
  chaos: { color: '#ff7a1a', label: 'Caos' },
  trick: { color: '#c58cff', label: 'Truco' },
};
const TONE_OF = {
  gain_life: 'heal', heal_life: 'heal', heal_all: 'heal', revive: 'heal', free_pass: 'heal', life_shield: 'heal', gift_tool: 'heal', happy_hour: 'heal', bond: 'heal',
  curse_life: 'curse', double_penalty: 'curse', steal_life: 'curse', kamikaze: 'curse', shot_target: 'curse', force_dare_target: 'curse', drink_all: 'curse',
  chaos_now: 'chaos', start_bomb: 'chaos', shuffle_tools: 'chaos', force_duel: 'chaos', amnesia: 'chaos',
};

/**
 * CocktailCinematic — Presenta un efecto animado al utilizar un comodín.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.fx Detalles del último efecto de comodín.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Function} props.onDone Notifica que se completó la acción.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function CocktailCinematic({ fx, players, onDone }) {
  const tone = FX_TONE[TONE_OF[fx?.effect] || 'trick'];
  useEffect(() => {
    if (!fx) return undefined;
    feel('levelup', 'heavy');
    const t1 = setTimeout(() => {
      confetti({ particleCount: 120, spread: 110, startVelocity: 48, origin: { y: 0.45 }, colors: [tone.color, '#fff4d6', '#ff2d6f'] });
    }, 380);
    const t2 = setTimeout(onDone, 3400);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [fx?.timestamp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!fx) return null;
  const user = find(players, fx.usedBy);
  const target = fx.targetId ? find(players, fx.targetId) : null;
  return (
    <motion.div
      className="overlay cocktail-cine"
      style={{ zIndex: 95, background: `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${tone.color} 30%, transparent), rgba(4,2,4,.95) 68%)` }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}
      onClick={onDone}>
      <div className="cocktail-rays" style={{ '--ray': tone.color }} aria-hidden="true" />
      <div className="text-center relative px-4" style={{ maxWidth: 34 + 'rem' }}>
        <motion.p initial={{ opacity: 0, letterSpacing: '0.8em' }} animate={{ opacity: 1, letterSpacing: '0.35em' }} transition={{ duration: 0.7 }} className="eyebrow mb-3" style={{ color: tone.color }}>
          {tone.label} · cóctel servido
        </motion.p>
        <motion.div
          initial={{ scale: 0, rotate: -200, y: 60 }}
          animate={{ scale: [0, 1.35, 1], rotate: 0, y: 0 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="cocktail-glass mx-auto mb-4"
          style={{ color: tone.color, filter: `drop-shadow(0 0 40px ${tone.color})` }}>
          <PlayerSymbol symbol={fx.toolEmoji} size={110} />
        </motion.div>
        <motion.h2
          initial={{ opacity: 0, scale: 2, filter: 'blur(16px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ delay: 0.25, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="font-display font-black uppercase leading-none"
          style={{ fontSize: 'clamp(2.4rem, 12vw, 4.6rem)', color: 'var(--paper)', textShadow: `0 0 50px ${tone.color}` }}>
          {fx.toolName}
        </motion.h2>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="flex items-center justify-center gap-3 mt-6">
          <div className="flex flex-col items-center gap-1">
            <Avatar player={user} size="lg" active />
            <span className="text-xs font-bold">{user.name}</span>
          </div>
          {target && (
            <>
              <motion.span animate={{ x: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 0.9 }} className="font-display text-3xl" style={{ color: tone.color }}>→</motion.span>
              <div className="flex flex-col items-center gap-1">
                <Avatar player={target} size="lg" active />
                <span className="text-xs font-bold">{target.name}</span>
              </div>
            </>
          )}
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-5 text-base font-semibold text-balance" style={{ color: 'var(--paper)' }}>
          {fx.toastText}
        </motion.p>
        <motion.div className="timer-bar mt-6 mx-auto" style={{ maxWidth: '12rem' }}>
          <motion.i initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: 3.3, ease: 'linear' }} style={{ background: tone.color }} />
        </motion.div>
      </div>
    </motion.div>
  );
}

/* ═══════════════════ Reto obligatorio: elegir carta complemento ═══════════════════ */
/**
 * TwistPicker — Abre el diálogo de reto obligatorio y permite elegir un complemento.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.choice Reto y complementos seleccionables.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {Function} props.onPick Recibe el identificador elegido.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function TwistPicker({ choice, players, myId, onPick }) {
  const dialog = useRef(null);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState(false);
  const owner = find(players, choice.pid);
  const mine = choice.pid === myId;

  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    feel('reveal', 'medium');
    return () => panel.close();
  }, []);

  /**
   * pickTwist — Envía el complemento elegido y permite reintentar en caso de error.
   * @param {string} id Identificador del registro consultado.
   * @returns {Promise<void>} Se resuelve al terminar la operación.
   */
  async function pickTwist(id) {
    setPicked(id);
    setError(false);
    if (await onPick(id)) return;
    setPicked(null);
    setError(true);
  }

  return (
    <dialog ref={dialog} className="twist-dialog" aria-labelledby="twist-title" aria-describedby="twist-reason" onCancel={event => event.preventDefault()}>
      <h2 id="twist-title">Reto obligatorio</h2>
      <p className="twist-reason" id="twist-reason">
        {choice.reason === 'cocktail' ? 'Un comodín activó este reto.' : 'Tres verdades seguidas.'}
        {' '}{mine ? 'Te toca a ti.' : `Le toca a ${owner.name}.`}
      </p>
      <p className="twist-prompt">{choice.card.text}</p>
      <p className="twist-instruction">{mine ? 'Elige un complemento para el reto.' : `${owner.name} está eligiendo un complemento.`}</p>
      <div className="twist-options">
        {choice.options.map(option => (
          <button key={option.id} type="button" disabled={!mine || !!picked} aria-pressed={picked === option.id} className="twist-card" onClick={() => pickTwist(option.id)}>
            <span className="text-xl" aria-hidden="true">{option.emoji}</span>
            <span className="font-semibold text-xs leading-tight">{option.title}</span>
            <span className="text-[0.7rem] leading-snug">{option.text}</span>
          </button>
        ))}
      </div>
      {error && <p className="night-error" role="alert">No se guardó tu elección. Inténtalo de nuevo.</p>}
    </dialog>
  );
}

/* Etiqueta del complemento sobre la carta en juego */
/**
 * TwistBadge — Muestra el complemento o la continuidad de un reto en la carta.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.card Carta activa con tipo, intensidad y texto.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function TwistBadge({ card }) {
  if (!card?.twist && !card?.chained) return null;
  const tw = card.twist;
  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="banner" style={{ borderColor: 'var(--pink)', borderStyle: 'solid' }}>
      <span className="text-xl">{tw ? tw.emoji : '➕'}</span>
      <span className="flex-1 text-left text-[0.78rem]">
        {tw ? <><b style={{ color: 'var(--pink)' }}>Reto obligatorio · {tw.title}:</b> {tw.text}</> : <b style={{ color: 'var(--pink)' }}>Reto encadenado: ¡te tocó otro!</b>}
      </span>
    </motion.div>
  );
}

/* ═══════════════════ Ruleta de castigo ═══════════════════ */
const WHEEL_COLORS = ['#3a0a16', '#5c0f24', '#2a0610', '#7a1430'];

/**
 * PunishWheel — Anima la ruleta de castigo y presenta la consecuencia seleccionada.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.punish Estado de la ruleta de castigo.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {boolean} props.isHost Indica si el jugador es anfitrión.
 * @param {Function} props.onDone Notifica que se completó la acción.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function PunishWheel({ punish, players, myId, isHost, onDone }) {
  const [done, setDone] = useState(false);
  const n = punish?.options.length || 8;
  const seg = 360 / n;
  const finalRot = punish ? 360 * 6 - (punish.resultIdx * seg + seg / 2) : 0;
  useEffect(() => {
    if (!punish) return undefined;
    setDone(false);
    feel('chaos', 'medium');
    const t = setTimeout(() => { setDone(true); feel('boom', 'boom'); }, 4600);
    return () => clearTimeout(t);
  }, [punish?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!punish) return null;
  const loser = find(players, punish.loserId);
  const result = punish.options[punish.resultIdx];
  const R = 120;
  return (
    <Shell accent="var(--red, #ff2d4d)">
      <span className="sticker sticker-pink">🎡 Ruleta del castigo</span>
      <p className="text-sm font-bold mt-3">{loser.id === myId ? 'Te rajaste…' : `${loser.name} se rajó…`} la ruleta decide</p>
      <div className="relative mx-auto my-4" style={{ width: 260, height: 260 }}>
        <div className="absolute left-1/2 -top-1 z-[2]" style={{ translate: '-50% 0', width: 0, height: 0, borderLeft: '12px solid transparent', borderRight: '12px solid transparent', borderTop: '22px solid var(--paper)', filter: 'drop-shadow(0 0 8px var(--accent))' }} />
        <motion.svg
          key={punish.key}
          viewBox="-130 -130 260 260"
          width="260"
          height="260"
          initial={{ rotate: 0 }}
          animate={{ rotate: finalRot }}
          transition={{ duration: 4.4, ease: [0.12, 0.8, 0.18, 1] }}>
          {punish.options.map((o, i) => {
            const a0 = ((i * seg - 90) * Math.PI) / 180;
            const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
            const mid = (((i + 0.5) * seg - 90) * Math.PI) / 180;
            const d = `M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 0 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z`;
            return (
              <g key={o.id}>
                <path d={d} fill={WHEEL_COLORS[i % WHEEL_COLORS.length]} stroke="rgba(255,179,192,.35)" strokeWidth="1" />
                <text x={78 * Math.cos(mid)} y={78 * Math.sin(mid)} fontSize="22" textAnchor="middle" dominantBaseline="central" transform={`rotate(${(i + 0.5) * seg} ${78 * Math.cos(mid)} ${78 * Math.sin(mid)})`}>{o.emoji}</text>
              </g>
            );
          })}
          <circle r="22" fill="#0b0306" stroke="var(--accent)" strokeWidth="2" />
        </motion.svg>
      </div>
      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
            <p className="font-display text-2xl font-black uppercase leading-tight mb-1">{result.emoji} {result.text}</p>
            {punish.extraDrinks > 0 && <p className="text-xs font-bold mb-3" style={{ color: 'var(--muted)' }}>+{punish.extraDrinks} al contador de tragos</p>}
            {(loser.id === myId || isHost) ? (
              <Btn variant="pink" size="xl" full onClick={onDone}>Cumplido</Btn>
            ) : (
              <p className="text-xs" style={{ color: 'var(--muted)' }}>Esperando a que {loser.name} pague…</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

/* ═══════════════════ Clímax ═══════════════════ */
/**
 * ClimaxOverlay — Muestra el reto colectivo que se dispara al máximo de intensidad.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.climax Estado del reto colectivo.
 * @param {Function} props.onDone Notifica que se completó la acción.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function ClimaxOverlay({ climax, onDone }) {
  useEffect(() => {
    if (!climax) return;
    feel('levelup', 'heavy');
    const shots = [0, 350, 800].map(d => setTimeout(() => confetti({ particleCount: 140, spread: 160, startVelocity: 60, origin: { y: 0.6 }, colors: ['#ff2d4d', '#ffb3c0', '#ff7a1a', '#fff4d6'] }), d));
    return () => shots.forEach(clearTimeout);
  }, [climax?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!climax) return null;
  return (
    <motion.div className="overlay" style={{ zIndex: 92, background: 'radial-gradient(circle at center, rgba(255,45,77,.35), rgba(4,2,4,.95) 70%)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="text-center px-5" style={{ maxWidth: '30rem' }}>
        <motion.p animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} className="text-7xl mb-2">🌡️</motion.p>
        <p className="eyebrow">El termómetro reventó</p>
        <motion.h2 initial={{ scale: 2.4, opacity: 0, filter: 'blur(18px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="font-display font-black uppercase leading-none my-3" style={{ fontSize: 'clamp(3rem, 16vw, 6rem)', color: '#ff2d4d', textShadow: '0 0 60px #ff2d4d' }}>
          Clímax
        </motion.h2>
        {climax.levelUp && <p className="text-sm font-bold mb-2" style={{ color: 'var(--champagne)' }}>La mesa sube de nivel automáticamente</p>}
        <p className="text-lg font-semibold leading-relaxed mb-6 text-balance">{climax.dare}</p>
        <Btn variant="pink" size="xl" full onClick={onDone}>¡Lo hicimos!</Btn>
      </div>
    </motion.div>
  );
}

/* ═══════════════════ Almas gemelas ═══════════════════ */
/**
 * BondOverlay — Anuncia la creación de un vínculo entre dos jugadores.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.bond Vínculo anunciado entre dos participantes.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Function} props.onDismiss Descarta el aviso actual.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function BondOverlay({ bond, players, onDismiss }) {
  useEffect(() => {
    if (!bond) return undefined;
    feel('success', 'success');
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [bond?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bond) return null;
  const a = find(players, bond.a);
  const b = find(players, bond.b);
  return (
    <Shell accent="var(--champagne)">
      <span className="sticker">⛓️ Almas gemelas</span>
      <div className="flex items-center justify-center gap-4 my-6">
        <motion.div initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120 }}><Avatar player={a} size="lg" active /></motion.div>
        <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1] }} transition={{ delay: 0.4 }} className="text-4xl">💞</motion.span>
        <motion.div initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120 }}><Avatar player={b} size="lg" active /></motion.div>
      </div>
      <h3 className="font-display text-xl font-black uppercase">{a.name} & {b.name}</h3>
      <p className="text-sm mt-2 mb-5" style={{ color: 'var(--muted)' }}>Durante 6 turnos, cada trago que beba uno, lo bebe el otro. Se registra solo en el contador.</p>
      <Btn variant="acid" full onClick={onDismiss}>Salud</Btn>
    </Shell>
  );
}

/* ═══════════════════ Termómetro y hora feliz (HUD) ═══════════════════ */
/**
 * HeatMeter — Resume calor, hora feliz y vínculos activos de la mesa.
 * @param {object} props Propiedades de la vista.
 * @param {number} [props.heat] Valor actual del indicador de intensidad.
 * @param {object} props.happyHour Estado temporal de hora feliz.
 * @param {object[]} [props.bonds] Vínculos registrados en la sala.
 * @param {object[]} [props.players] Participantes de la mesa.
 * @param {number} [props.turn] Turno registrado de la partida.
 * @param {boolean} [props.showHeat] Indica si debe verse el indicador de intensidad.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function HeatMeter({ heat = 0, happyHour, bonds = [], players = [], turn = 0, showHeat = true }) {
  const now = useNow(!!happyHour, 1000);
  const happyLeft = happyHour ? Math.max(0, Math.ceil((happyHour.endsAt - now) / 1000)) : 0;
  const pct = Math.min(100, (heat / HEAT_MAX) * 100);
  const liveBonds = bonds.filter(b => b.until > turn);
  return (
    <div className="flex flex-col gap-2">
      {showHeat && <div className="heat-meter" title="Termómetro de la fiesta: al llenarse estalla el clímax">
        <span className="text-sm">🌡️</span>
        <div className="flex-1 timer-bar" style={{ height: '0.45rem' }}>
          <motion.i animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 80, damping: 18 }}
            style={{ background: 'linear-gradient(90deg, #ffb3c0, #ff2d4d, #ff7a1a)', boxShadow: pct > 80 ? '0 0 14px #ff2d4d' : 'none' }} />
        </div>
        <span className="font-mono text-[0.6rem]" style={{ color: pct > 80 ? '#ff7a1a' : 'var(--subtle)' }}>{Math.round(pct)}°</span>
      </div>}
      {happyLeft > 0 && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="banner happy-banner">
          <span className="text-lg">🍾</span>
          <span className="flex-1 text-left text-[0.76rem]"><b>Hora feliz</b> · cada reto cumplido regala un cóctel; rajarse cuesta 1 trago extra</span>
          <span className="font-mono text-xs">{Math.floor(happyLeft / 60)}:{String(happyLeft % 60).padStart(2, '0')}</span>
        </motion.div>
      )}
      {liveBonds.map(b => (
        <div key={b.key} className="banner" style={{ borderStyle: 'solid', borderColor: 'var(--champagne)' }}>
          <span>💞</span>
          <span className="flex-1 text-left text-[0.74rem]"><b>{find(players, b.a).name}</b> y <b>{find(players, b.b).name}</b> beben juntos</span>
          <span className="font-mono text-[0.62rem]" style={{ color: 'var(--muted)' }}>{b.until - turn} turnos</span>
        </div>
      ))}
    </div>
  );
}
