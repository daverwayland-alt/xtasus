'use client';
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Btn } from '@/shared/ui/Btn';
import { Avatar } from '@/features/game/components/players/Avatar';
import { PlayerSymbol } from '@/features/game/components/players/PlayerSymbol';
import { feel } from '@/shared/browser/feedback';
import { REFLEX_TIMEOUT_MS } from '@/features/game/content/special-modes';

import { Shell, PlayerGrid, find, aliveOf, useNow, useServerOffset } from '../overlays/overlay-primitives';

/* ═══════════════════ ¡Reflejos! ═══════════════════ */
/**
 * ReflexOverlay — Presenta la señal de Reflejos y ordena los tiempos de reacción.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.reflex Estado del minijuego de Reflejos.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {Function} props.onTap Envía la reacción en el desafío de Reflejos.
 * @param {Function} props.onCheck Solicita comprobar si el tiempo expiró.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
/**
 * BottleOverlay — Anima el sorteo de Botella y muestra el reto asignado.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.bottle Estado del sorteo de Botella.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
/**
 * ParanoiaOverlay — Guía la selección, revelación y respuesta en Paranoia.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.paranoia Estado del minijuego Paranoia.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {Function} props.onPick Recibe el identificador elegido.
 * @param {Function} props.onFlip Revela la pregunta que había quedado oculta.
 * @param {Function} props.onPass Pasa el turno, la pregunta o la bomba según el modo.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
/**
 * HotSeatOverlay — Muestra la recogida de preguntas y cada ronda de Silla caliente.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.hotSeat Estado de Silla caliente.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {boolean} props.isHost Indica si el jugador es anfitrión.
 * @param {Function} props.onAsk Envía una pregunta al minijuego.
 * @param {Function} props.onBegin Inicia la ronda de preguntas.
 * @param {Function} props.onNext Avanza a la siguiente etapa.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
/**
 * AuctionOverlay — Muestra el tiempo restante, pujas y resultado de la Subasta.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.auction Estado de la Subasta.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {Function} props.onBid Envía la puja seleccionada.
 * @param {Function} props.onCheck Solicita comprobar si el tiempo expiró.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
/**
 * ImpostorOverlay — Revela el rol correspondiente al jugador y presenta la votación.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.impostor Estado del juego del Impostor.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Object<string, number>} props.lives Mapa de vidas por participante.
 * @param {string} props.myId Identidad del jugador en esta pantalla.
 * @param {Function} props.onToVote Lleva el minijuego a la fase de votación.
 * @param {Function} props.onVote Recibe el voto emitido.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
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
