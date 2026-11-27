'use client';
/* Capas v3.1: cinemática de cócteles, reto obligatorio con cartas complemento,
   ruleta de castigo, clímax, almas gemelas, termómetro, hora feliz y los modos
   Reflejos · Botella · Paranoia · Silla caliente · Subasta · Impostor. */
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Btn } from '@/components/kit/Btn';
import { Avatar } from '@/components/kit/Avatar';
import { PlayerSymbol } from '@/components/kit/PlayerSymbol';
import { feel } from '@/lib/feedback';
import { HEAT_MAX, REFLEX_TIMEOUT_MS } from '@/data/extras';

const NO_PLAYER = { id: '', name: '', avatar: '' };
const find = (players, id) => players.find(p => p.id === id) ?? NO_PLAYER;
const aliveOf = (players, lives) => players.filter(p => (lives[p.id] ?? 1) > 0);

const pop = {
  initial: { opacity: 0, scale: 0.8, y: 30 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.9, y: 20 },
  transition: { type: 'spring', stiffness: 300, damping: 24 },
};

function Shell({ children, accent = 'var(--accent)', z }) {
  return (
    <motion.div className="overlay" style={z ? { zIndex: z } : undefined} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div {...pop} className="sheet text-center" style={{ borderColor: accent, boxShadow: `0 0 70px color-mix(in srgb, ${accent} 35%, transparent), 0 30px 90px rgba(0,0,0,.7)` }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

function PlayerGrid({ players, onPick, disabledId, pickedId, cols = 3 }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {players.map(p => {
        const disabled = p.id === disabledId;
        const picked = p.id === pickedId;
        return (
          <motion.button
            key={p.id}
            type="button"
            whileTap={{ scale: disabled ? 1 : 0.88 }}
            disabled={disabled}
            onClick={() => { feel('pop', 'medium'); onPick(p.id); }}
            className="panel-2 flex flex-col items-center gap-1.5 py-3"
            style={{ cursor: disabled ? 'default' : 'pointer', color: 'var(--paper)', opacity: disabled ? 0.35 : 1, borderColor: picked ? 'var(--accent)' : undefined }}>
            <Avatar player={p} size="md" active={picked} />
            <span className="text-[0.7rem] font-bold truncate max-w-full px-1">{p.name}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/* Diferencia de reloj servidor-cliente: el estado llega casi al instante, así que startedAt ≈ ahora. */
function useServerOffset(startedAt) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (startedAt) setOffset(startedAt - Date.now());
  }, [startedAt]);
  return offset;
}

function useNow(active, ms = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const iv = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(iv);
  }, [active, ms]);
  return now;
}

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
const TONE_COLOR = { hot: 'var(--pink)', mid: 'var(--accent)', good: 'var(--champagne)' };

export function TwistPicker({ choice, players, myId, onPick }) {
  const [flipped, setFlipped] = useState(false);
  const [picked, setPicked] = useState(null);
  useEffect(() => {
    if (!choice) return undefined;
    setPicked(null);
    setFlipped(false);
    feel('chaos', 'heavy');
    const t = setTimeout(() => { setFlipped(true); feel('reveal', 'medium'); }, 900);
    return () => clearTimeout(t);
  }, [choice?.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!choice) return null;
  const owner = find(players, choice.pid);
  const mine = choice.pid === myId;
  return (
    <Shell accent="var(--pink)">
      <span className="sticker sticker-pink">🔥 Reto obligatorio</span>
      <p className="text-xs font-bold mt-3" style={{ color: 'var(--muted)' }}>
        {choice.reason === 'cocktail' ? 'Le sirvieron un Sex on the Beach' : 'Tres preguntas seguidas en la mesa: ahora toca reto'}
      </p>
      <div className="flex items-center justify-center gap-2 my-3">
        <Avatar player={owner} size="md" active />
        <span className="font-display text-lg font-black uppercase">{mine ? 'Tú' : owner.name}</span>
      </div>
      <div className="panel-2 p-3 mb-4 text-left">
        <p className="eyebrow mb-1">El reto</p>
        <p className="font-semibold text-sm leading-snug">{choice.card?.text}</p>
      </div>
      <p className="eyebrow mb-3">{mine ? 'Elige tu carta complemento' : `${owner.name} elige su complemento…`}</p>
      <div className="grid grid-cols-3 gap-2.5" style={{ perspective: 900 }}>
        {choice.options.map((o, i) => (
          <motion.button
            key={o.id}
            type="button"
            disabled={!mine || !!picked}
            initial={{ rotateY: 180, y: 40, opacity: 0 }}
            animate={{ rotateY: flipped ? 0 : 180, y: 0, opacity: 1, scale: picked === o.id ? 1.08 : picked ? 0.92 : 1 }}
            transition={{ delay: i * 0.12, type: 'spring', stiffness: 200, damping: 18 }}
            whileHover={mine && !picked ? { y: -6 } : undefined}
            onClick={() => { setPicked(o.id); feel('success', 'success'); onPick(o.id); }}
            className="twist-card"
            style={{ '--tw': TONE_COLOR[o.tone] || 'var(--accent)', cursor: mine && !picked ? 'pointer' : 'default', opacity: picked && picked !== o.id ? 0.4 : 1 }}>
            {flipped ? (
              <>
                <span className="text-3xl">{o.emoji}</span>
                <span className="font-display text-[0.82rem] font-black uppercase leading-tight">{o.title}</span>
                <span className="text-[0.62rem] leading-snug" style={{ color: 'var(--muted)' }}>{o.text}</span>
              </>
            ) : (
              <span className="font-display text-3xl" style={{ color: 'var(--accent)' }}>✦</span>
            )}
          </motion.button>
        ))}
      </div>
    </Shell>
  );
}

/* Etiqueta del complemento sobre la carta en juego */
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

/* Contador de preguntas hacia el reto obligatorio */
export function QuestionMeter({ count = 0, goal = 3, pending }) {
  return (
    <div className="flex items-center gap-1.5" title="Cada 3 preguntas, el siguiente turno es reto obligatorio" aria-label={`Preguntas ${count} de ${goal}`}>
      {Array.from({ length: goal }).map((_, i) => (
        <span key={i} className="w-2 h-2 rounded-full" style={{ background: pending || i < count ? 'var(--pink)' : 'var(--ink-3)', boxShadow: pending ? '0 0 10px var(--pink)' : 'none', transition: 'all .3s' }} />
      ))}
    </div>
  );
}

/* ═══════════════════ Ruleta de castigo ═══════════════════ */
const WHEEL_COLORS = ['#3a0a16', '#5c0f24', '#2a0610', '#7a1430'];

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

/* ═══════════════════ ¡Reflejos! ═══════════════════ */
export function ReflexOverlay({ reflex, players, lives, myId, onTap, onCheck, onClose }) {
  const offset = useServerOffset(reflex?.startedAt);
  const now = useNow(reflex?.phase === 'wait', 30);
  const checked = useRef(false);
  const serverNow = now + offset;
  const go = !!reflex && serverNow >= reflex.goAt;
  const tapped = reflex?.taps?.[myId] !== undefined;

  useEffect(() => { checked.current = false; }, [reflex?.startedAt]);
  useEffect(() => { if (go && reflex?.phase === 'wait') feel('reveal', 'heavy'); }, [go]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (reflex?.phase === 'wait' && serverNow > reflex.goAt + REFLEX_TIMEOUT_MS + 300 && !checked.current) {
      checked.current = true;
      onCheck();
    }
  }, [serverNow, reflex, onCheck]);

  if (!reflex) return null;
  const alive = aliveOf(players, lives);
  const amAlive = alive.some(p => p.id === myId);

  if (reflex.phase === 'result') {
    const ranked = alive.slice().sort((a, b) => (reflex.taps[a.id] ?? 1e9) - (reflex.taps[b.id] ?? 1e9));
    return (
      <Shell accent="var(--accent)">
        <span className="sticker">⚡ ¡Reflejos!</span>
        <h3 className="font-display text-xl font-black uppercase my-4">{reflex.early ? '¡Salida en falso!' : 'El más lento bebe'}</h3>
        <div className="flex flex-col gap-2 text-left mb-5">
          {ranked.map(p => {
            const t = reflex.taps[p.id];
            const lose = reflex.losers.includes(p.id);
            return (
              <div key={p.id} className="flex items-center gap-2.5 panel-2 px-3 py-2" style={{ borderColor: lose ? 'var(--pink)' : p.id === reflex.winnerId ? 'var(--champagne)' : undefined }}>
                <Avatar player={p} size="sm" active={lose} />
                <span className="flex-1 font-bold text-sm">{p.name}{p.id === reflex.winnerId && ' 👑'}</span>
                <span className="font-mono text-xs" style={{ color: lose ? 'var(--pink)' : 'var(--muted)' }}>
                  {t === undefined ? 'no tocó' : t < 0 ? 'en falso' : `${t} ms`}
                </span>
                {lose && <span className="text-xs font-black" style={{ color: 'var(--pink)' }}>+2 🥃</span>}
              </div>
            );
          })}
        </div>
        <Btn variant="acid" size="xl" full onClick={onClose}>Seguir jugando</Btn>
      </Shell>
    );
  }

  return (
    <motion.div className="overlay" style={{ zIndex: 88, background: go ? '#0f3b1a' : '#2a0610', transition: 'background .08s' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button
        type="button"
        disabled={!amAlive || tapped}
        onPointerDown={() => { if (!tapped && amAlive) { feel(go ? 'success' : 'fail', go ? 'success' : 'fail'); onTap(); } }}
        className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center px-6"
        style={{ border: 0, background: 'transparent', color: 'var(--paper)', cursor: tapped ? 'default' : 'pointer', touchAction: 'manipulation' }}>
        <span className="eyebrow">⚡ ¡Reflejos! · el último en tocar bebe 2</span>
        <span className="font-display font-black uppercase leading-none" style={{ fontSize: 'clamp(3.5rem, 22vw, 9rem)', color: go ? '#5dff8a' : '#ff2d4d', textShadow: `0 0 60px ${go ? '#5dff8a' : '#ff2d4d'}` }}>
          {tapped ? '✓' : go ? '¡YA!' : 'Espera…'}
        </span>
        <span className="text-sm font-bold" style={{ color: 'var(--muted)' }}>
          {!amAlive ? 'Estás mirando' : tapped ? (reflex.taps[myId] < 0 ? '¡Te adelantaste! Bebes…' : `${reflex.taps[myId]} ms · esperando a los demás`) : go ? '¡TOCA LA PANTALLA!' : 'Toca cuando se ponga verde. Si te adelantas, bebes.'}
        </span>
        <span className="flex gap-2 mt-2">
          {alive.map(p => (
            <span key={p.id} style={{ opacity: reflex.taps[p.id] !== undefined ? 1 : 0.25, fontSize: '1.3rem' }}><PlayerSymbol symbol={p.avatar} /></span>
          ))}
        </span>
      </button>
    </motion.div>
  );
}

/* ═══════════════════ Botella giratoria ═══════════════════ */
export function BottleOverlay({ bottle, players, lives, onClose }) {
  const [shown, setShown] = useState(false);
  const alive = aliveOf(players, lives);
  const idx = Math.max(0, alive.findIndex(p => p.id === bottle?.targetId));
  const n = Math.max(alive.length, 1);
  const finalRot = bottle ? bottle.turns * 360 + (idx * 360) / n : 0;
  useEffect(() => {
    if (!bottle) return undefined;
    setShown(false);
    const iv = setInterval(() => feel('tick', 'tick'), 160);
    const t = setTimeout(() => { clearInterval(iv); setShown(true); feel('reveal', 'heavy'); }, 4300);
    return () => { clearInterval(iv); clearTimeout(t); };
  }, [bottle?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bottle) return null;
  const spinner = find(players, bottle.spinnerId);
  const target = find(players, bottle.targetId);
  const R = 118;
  return (
    <Shell accent="var(--accent)">
      <span className="sticker">🍾 La botella</span>
      <p className="text-sm font-bold mt-3">{spinner.name} gira la botella…</p>
      <div className="relative mx-auto my-3" style={{ width: 290, height: 290 }}>
        {alive.map((p, i) => {
          const a = ((i * 360) / n - 90) * (Math.PI / 180);
          return (
            <div key={p.id} className="absolute flex flex-col items-center" style={{ left: 145 + R * Math.cos(a) - 24, top: 145 + R * Math.sin(a) - 24, width: 48 }}>
              <Avatar player={p} size="sm" active={shown && p.id === bottle.targetId} />
              <span className="text-[0.55rem] font-bold truncate max-w-full">{p.name}</span>
            </div>
          );
        })}
        <motion.div
          key={bottle.key}
          className="absolute left-1/2 top-1/2"
          style={{ width: 34, height: 150, marginLeft: -17, marginTop: -75 }}
          initial={{ rotate: 0 }}
          animate={{ rotate: finalRot }}
          transition={{ duration: 4.2, ease: [0.1, 0.75, 0.15, 1] }}>
          <svg viewBox="0 0 34 150" width="34" height="150" aria-hidden="true">
            <defs>
              <linearGradient id="btl" x1="0" x2="1">
                <stop offset="0" stopColor="#3a0a16" /><stop offset=".5" stopColor="#a3143c" /><stop offset="1" stopColor="#3a0a16" />
              </linearGradient>
            </defs>
            <rect x="13" y="0" width="8" height="40" rx="3" fill="url(#btl)" stroke="#ffb3c0" strokeWidth=".8" />
            <path d="M13 40 Q4 56 4 76 L4 142 Q4 150 12 150 L22 150 Q30 150 30 142 L30 76 Q30 56 21 40 Z" fill="url(#btl)" stroke="#ffb3c0" strokeWidth=".8" />
            <rect x="8" y="92" width="18" height="26" rx="2" fill="#ffe3e8" opacity=".85" />
          </svg>
        </motion.div>
      </div>
      <AnimatePresence>
        {shown && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <p className="eyebrow mb-1">Apunta a {target.name}</p>
            <p className="font-display text-lg font-black leading-snug mb-5 text-balance">{bottle.dare}</p>
            <Btn variant="acid" size="xl" full onClick={onClose}>Hecho</Btn>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

/* ═══════════════════ Paranoia ═══════════════════ */
export function ParanoiaOverlay({ paranoia, players, lives, myId, onPick, onFlip, onPass, onClose }) {
  if (!paranoia) return null;
  const asker = find(players, paranoia.askerId);
  const chosen = find(players, paranoia.chosenId);
  const amAsker = paranoia.askerId === myId;
  const amChosen = paranoia.chosenId === myId;
  const alive = aliveOf(players, lives);
  return (
    <Shell accent="var(--violet, #c58cff)">
      <span className="sticker sticker-violet">👁️ Paranoia</span>
      {paranoia.phase === 'ask' && (
        amAsker ? (
          <>
            <p className="eyebrow mt-4 mb-1">Solo tú ves esta pregunta</p>
            <h3 className="font-display text-lg font-black leading-snug mb-4 text-balance">{paranoia.question}</h3>
            <p className="text-xs mb-3" style={{ color: 'var(--muted)' }}>Responde eligiendo a alguien. Nadie sabrá la pregunta… a menos que se arriesgue.</p>
            <PlayerGrid players={alive} disabledId={myId} onPick={onPick} />
          </>
        ) : (
          <div className="my-6">
            <Avatar player={asker} size="lg" active className="mx-auto mb-3" />
            <p className="font-bold">{asker.name} está leyendo una pregunta secreta…</p>
            <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Y va a elegir a alguien de la mesa 👀</p>
          </div>
        )
      )}
      {paranoia.phase === 'chosen' && (
        <>
          <div className="flex items-center justify-center gap-3 my-5">
            <Avatar player={asker} size="md" />
            <span className="font-display text-2xl">→</span>
            <Avatar player={chosen} size="lg" active />
          </div>
          <h3 className="font-display text-xl font-black uppercase mb-2">{asker.name} eligió a {amChosen ? 'ti' : chosen.name}</h3>
          {amChosen ? (
            <>
              <p className="text-sm mb-4" style={{ color: 'var(--muted)' }}>¿Quieres saber la pregunta? Bebe 1 trago y lanza la moneda: si sale cara, se revela a todos.</p>
              <div className="grid grid-cols-2 gap-3">
                <Btn variant="pink" onClick={onFlip}>🪙 Beber y lanzar</Btn>
                <Btn variant="ghost" onClick={onPass}>Me quedo con la duda</Btn>
              </div>
            </>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>{chosen.name} decide si se arriesga a conocer la pregunta…</p>
          )}
        </>
      )}
      {paranoia.phase === 'flip' && (
        <>
          {!paranoia.passed && (
            <motion.div key={paranoia.flipKey} initial={{ rotateY: 0 }} animate={{ rotateY: 1800 + (paranoia.revealed ? 0 : 180) }} transition={{ duration: 1.6, ease: 'easeOut' }}
              className="mx-auto my-5 flex items-center justify-center rounded-full font-display text-3xl font-black"
              style={{ width: 96, height: 96, background: 'radial-gradient(circle at 35% 30%, #ffe3e8, #d61f52)', color: '#2a0610', transformStyle: 'preserve-3d' }}>
              🪙
            </motion.div>
          )}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: paranoia.passed ? 0 : 1.7 }}>
            {paranoia.revealed ? (
              <>
                <p className="eyebrow mb-1">¡Cara! La pregunta era</p>
                <h3 className="font-display text-lg font-black leading-snug mb-2 text-balance">{paranoia.question}</h3>
                <p className="text-sm mb-5" style={{ color: 'var(--muted)' }}>…y {asker.name} respondió: <b style={{ color: 'var(--paper)' }}>{chosen.name}</b></p>
              </>
            ) : (
              <p className="font-display text-lg font-black uppercase my-6">{paranoia.passed ? `${chosen.name} prefirió no saber` : 'Cruz: la pregunta se queda en secreto 🤫'}</p>
            )}
            <Btn variant="acid" size="xl" full onClick={onClose}>Seguir jugando</Btn>
          </motion.div>
        </>
      )}
    </Shell>
  );
}

/* ═══════════════════ Silla caliente ═══════════════════ */
export function HotSeatOverlay({ hotSeat, players, lives, myId, isHost, onAsk, onBegin, onNext, onClose }) {
  const [text, setText] = useState('');
  if (!hotSeat) return null;
  const target = find(players, hotSeat.targetId);
  const amTarget = hotSeat.targetId === myId;
  const askers = aliveOf(players, lives).filter(p => p.id !== hotSeat.targetId);
  const sent = !!hotSeat.submitted?.[myId];
  const q = hotSeat.questions[hotSeat.idx];
  return (
    <Shell accent="var(--orange)">
      <span className="sticker sticker-orange">🪑 Silla caliente</span>
      <div className="flex items-center justify-center gap-2 my-4">
        <Avatar player={target} size="lg" active />
        <span className="font-display text-xl font-black uppercase">{amTarget ? 'Tú' : target.name}</span>
      </div>
      {hotSeat.phase === 'collect' && (
        <>
          {amTarget ? (
            <p className="text-sm mb-4" style={{ color: 'var(--muted)' }}>La mesa te está escribiendo preguntas anónimas… prepárate.</p>
          ) : sent ? (
            <p className="text-sm font-bold mb-4" style={{ color: 'var(--muted)' }}>Pregunta enviada en anónimo ✓</p>
          ) : (
            <form className="flex flex-col gap-2 mb-4" onSubmit={e => { e.preventDefault(); if (text.trim()) { onAsk(text.trim()); setText(''); } }}>
              <textarea className="input" rows={3} maxLength={140} placeholder={`Pregúntale lo que quieras a ${target.name}…`} value={text} onChange={e => setText(e.target.value)} />
              <Btn variant="orange" type="submit" disabled={!text.trim()}>Enviar anónima</Btn>
            </form>
          )}
          <p className="font-mono text-xs mb-3" style={{ color: 'var(--subtle)' }}>{Object.keys(hotSeat.submitted || {}).length}/{askers.length} preguntas</p>
          {(amTarget || isHost) && <Btn variant="ghost" size="sm" onClick={onBegin}>Empezar ya</Btn>}
        </>
      )}
      {hotSeat.phase === 'answer' && q && (
        <>
          <p className="eyebrow mb-2">Pregunta {hotSeat.idx + 1} de {hotSeat.questions.length}{q.seed ? ' · de la casa' : ' · anónima'}</p>
          <AnimatePresence mode="wait">
            <motion.h3 key={q.id} initial={{ opacity: 0, rotateX: -60 }} animate={{ opacity: 1, rotateX: 0 }} exit={{ opacity: 0 }} className="font-display text-lg font-black leading-snug mb-5 text-balance">
              “{q.text}”
            </motion.h3>
          </AnimatePresence>
          {(amTarget || isHost) ? (
            <div className="grid grid-cols-2 gap-3">
              <Btn variant="acid" onClick={() => onNext(false)}>Respondí</Btn>
              <Btn variant="pink" onClick={() => onNext(true)}>Bebo 2 🥃</Btn>
            </div>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>{target.name} responde… o bebe.</p>
          )}
        </>
      )}
      {hotSeat.phase === 'done' && (
        <>
          <p className="font-display text-lg font-black uppercase mb-2">Silla liberada</p>
          <p className="text-sm mb-5" style={{ color: 'var(--muted)' }}>
            Respondió {(hotSeat.answered || []).filter(a => a === 'answer').length} · bebió en {(hotSeat.answered || []).filter(a => a === 'drink').length}
          </p>
          <Btn variant="orange" size="xl" full onClick={onClose}>Seguir jugando</Btn>
        </>
      )}
    </Shell>
  );
}

/* ═══════════════════ Subasta de la barra ═══════════════════ */
export function AuctionOverlay({ auction, players, lives, myId, onBid, onCheck, onClose }) {
  const offset = useServerOffset(auction?.startedAt);
  const now = useNow(auction?.phase === 'live', 200);
  const checked = useRef(false);
  const left = auction ? Math.max(0, Math.ceil((auction.endsAt - (now + offset)) / 1000)) : 0;
  useEffect(() => { checked.current = false; }, [auction?.startedAt]);
  useEffect(() => {
    if (auction?.phase === 'live' && left <= 0 && !checked.current) {
      checked.current = true;
      setTimeout(onCheck, 250);
    }
    if (auction?.phase === 'live' && left > 0 && left <= 3) feel('tick', 'tick');
  }, [left, auction?.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (auction?.phase === 'sold') feel('success', 'success'); }, [auction?.phase]);
  useEffect(() => { checked.current = false; }, [auction?.endsAt]);
  if (!auction) return null;
  const bidder = auction.bidderId ? find(players, auction.bidderId) : null;
  const amAlive = aliveOf(players, lives).some(p => p.id === myId);
  const leading = auction.bidderId === myId;
  return (
    <Shell accent="var(--champagne)">
      <span className="sticker">🔨 Subasta de la barra</span>
      <motion.div animate={{ rotate: [-6, 6, -6] }} transition={{ repeat: Infinity, duration: 2.4 }} className="mx-auto my-4" style={{ color: 'var(--champagne)', filter: 'drop-shadow(0 0 24px var(--champagne))' }}>
        <PlayerSymbol symbol={auction.tool.emoji} size={74} />
      </motion.div>
      <h3 className="font-display text-2xl font-black uppercase leading-none">{auction.tool.name}</h3>
      <p className="text-sm mt-1 mb-4" style={{ color: 'var(--muted)' }}>{auction.tool.description}</p>
      {auction.phase === 'live' ? (
        <>
          <p className="eyebrow mb-1">Se paga en tragos</p>
          <motion.p key={auction.bid} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="font-display text-5xl font-black" style={{ color: 'var(--champagne)' }}>{auction.bid} 🥃</motion.p>
          <p className="text-sm font-bold mt-1 mb-4">{bidder ? `Va ganando ${bidder.id === myId ? 'tú' : bidder.name}` : 'Nadie ha pujado'}</p>
          <div className="timer-bar mb-1"><i style={{ width: `${Math.min(100, (left / 20) * 100)}%`, background: left <= 5 ? 'var(--pink)' : 'var(--champagne)' }} /></div>
          <p className="font-mono text-xs mb-4" style={{ color: 'var(--muted)' }}>{left}s · cada puja alarga el tiempo</p>
          <Btn variant="acid" size="xl" full disabled={!amAlive || leading} onClick={() => { feel('pop', 'medium'); onBid(); }}>
            {leading ? 'Vas ganando' : `Pujar ${auction.bid + 1} tragos`}
          </Btn>
        </>
      ) : (
        <>
          {bidder ? (
            <div className="my-4">
              <Avatar player={bidder} size="lg" active className="mx-auto mb-2" />
              <p className="font-display text-lg font-black uppercase">¡Vendido a {bidder.name}!</p>
              <p className="text-sm" style={{ color: 'var(--muted)' }}>Se lleva el cóctel y bebe {auction.bid} tragos</p>
            </div>
          ) : (
            <p className="font-bold my-5">Nadie pujó: el cóctel vuelve a la barra.</p>
          )}
          <Btn variant="acid" size="xl" full onClick={onClose}>Seguir jugando</Btn>
        </>
      )}
    </Shell>
  );
}

/* ═══════════════════ El Impostor ═══════════════════ */
export function ImpostorOverlay({ impostor, players, lives, myId, onToVote, onVote, onClose }) {
  const [peek, setPeek] = useState(false);
  const alive = useMemo(() => aliveOf(players, lives), [players, lives]);
  if (!impostor) return null;
  const amImpostor = impostor.impostorId === myId;
  const amAlive = alive.some(p => p.id === myId);
  const mine = impostor.votes?.[myId];
  const imp = find(players, impostor.impostorId);
  return (
    <Shell accent="var(--violet, #c58cff)">
      <span className="sticker sticker-violet">🕵️ El Impostor</span>
      {impostor.phase === 'clues' && (
        <>
          <p className="text-xs font-bold mt-3 mb-3" style={{ color: 'var(--muted)' }}>Mantén presionado para ver tu palabra. Luego cada quien dice UNA pista en voz alta.</p>
          {amAlive ? (
            <button
              type="button"
              onPointerDown={() => setPeek(true)} onPointerUp={() => setPeek(false)} onPointerLeave={() => setPeek(false)}
              className="panel-2 w-full py-8 mb-4 select-none"
              style={{ cursor: 'pointer', color: 'var(--paper)', touchAction: 'none' }}>
              {peek ? (
                amImpostor ? (
                  <><p className="font-display text-2xl font-black uppercase" style={{ color: 'var(--pink)' }}>Eres el impostor</p><p className="text-sm mt-1">Categoría: <b>{impostor.cat}</b> · finge que sabes</p></>
                ) : (
                  <><p className="eyebrow mb-1">{impostor.cat}</p><p className="font-display text-3xl font-black uppercase">{impostor.word}</p></>
                )
              ) : (
                <p className="font-display text-lg font-black uppercase">🤫 Mantén para ver</p>
              )}
            </button>
          ) : (
            <p className="text-sm my-5" style={{ color: 'var(--muted)' }}>Estás mirando: escucha las pistas.</p>
          )}
          <Btn variant="acid" full onClick={onToVote}>Ya dimos pistas: ¡a votar!</Btn>
        </>
      )}
      {impostor.phase === 'vote' && (
        <>
          <h3 className="font-display text-lg font-black uppercase my-4">¿Quién es el impostor?</h3>
          {amAlive && !mine ? <PlayerGrid players={alive} disabledId={myId} onPick={onVote} /> : <p className="text-sm font-bold" style={{ color: 'var(--muted)' }}>{mine ? 'Voto secreto registrado ✓' : 'Mirando…'}</p>}
          <p className="font-mono text-xs mt-4" style={{ color: 'var(--subtle)' }}>{Object.keys(impostor.votes || {}).length}/{alive.length} votos</p>
        </>
      )}
      {impostor.phase === 'result' && (
        <>
          <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="my-4">
            <Avatar player={imp} size="xl" active className="mx-auto mb-2" />
          </motion.div>
          <p className="eyebrow">El impostor era</p>
          <h3 className="font-display text-2xl font-black uppercase mb-1">{imp.name}</h3>
          <p className="text-sm mb-2">La palabra: <b>{impostor.word}</b></p>
          <p className="font-display text-base font-black uppercase mb-5" style={{ color: impostor.caught ? 'var(--champagne)' : 'var(--pink)' }}>
            {impostor.caught ? `¡Atrapado! ${imp.name} bebe 3` : 'Se salió con la suya: todos los demás beben 1'}
          </p>
          <Btn variant="acid" size="xl" full onClick={onClose}>Seguir jugando</Btn>
        </>
      )}
    </Shell>
  );
}
