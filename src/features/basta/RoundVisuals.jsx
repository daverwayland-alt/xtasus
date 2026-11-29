'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';
import { LuCheck, LuChevronRight, LuCrown, LuFlame, LuHeart, LuShuffle, LuSparkles, LuTimer } from 'react-icons/lu';
import { PENALTIES } from './rules';
import { Button, Progress } from './ui';
import styles from './basta.module.css';

export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 125);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Clock({ deadline, now, urgentAt = 10 }) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return <span className={styles.clock} aria-label={seconds + ' segundos'} data-urgent={seconds <= urgentAt}>
    <LuTimer aria-hidden="true" /><span className="d-countdown" aria-hidden="true">
      <span style={{ '--d-value': minutes }}>{minutes}</span>:
      <span style={{ '--d-value': rest, '--d-digits': 2 }}>{String(rest).padStart(2, '0')}</span>
    </span>
  </span>;
}

export function LetterDraw({ letters, letter, startsAt, now }) {
  const reel = useRef(null);
  const reduced = useReducedMotion();
  const pool = [...letters];
  const sequence = [...pool, ...pool, ...pool, ...pool.slice(0, 3), letter, ...pool.slice(0, 1)];
  const finalIndex = sequence.length - 2;
  const duration = Math.max(0, startsAt - now);
  const showReel = !reduced && pool.length > 1;

  useEffect(() => {
    if (!showReel || !reel.current) return;
    const target = -(finalIndex - 1) / (finalIndex + 2) * 100;
    const remaining = Math.max(0, startsAt - Date.now());
    const motion = animate(reel.current, { transform: ['translateY(0%)', 'translateY(' + target + '%)'] },
      { duration: Math.max(.1, remaining / 1000 - .28), ease: [0.23, 1, 0.32, 1] });
    return () => motion.stop();
  }, [showReel, finalIndex, startsAt]);

  return <section className={styles.drawStage} aria-label="Sorteo de la letra">
    <div className={styles.drawHeader}><span><LuSparkles /> Sorteo de la ronda</span><Clock deadline={startsAt} now={now} urgentAt={0} /></div>
    <div className={styles.reelFrame}>
      <div className={styles.reelPointer} aria-hidden="true"><LuChevronRight /></div>
      <div className={styles.reelWindow} aria-hidden="true">
        {showReel
          ? <div className={styles.reel} ref={reel}>{sequence.map((item, index) =>
            <span key={index} data-target={index === finalIndex}>{item}</span>)}</div>
          : <span className={styles.reelStill}>{letter}</span>}
      </div>
    </div>
    <Progress value={100 - duration / 40} aria-label="Avance del sorteo" />
    <p>Prepara tu hoja. La ronda comienza al detenerse la letra.</p>
  </section>;
}

export function Scores({ players, score, title, final }) {
  const ordered = [...players].sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0));
  const best = Math.max(1, ...(Object.values(score)));
  const reduced = useReducedMotion();
  return <section className={styles.score} data-final={final}>
    <h2>{final && <LuCrown />} {title}</h2>
    <ol>{ordered.map((player, index) => {
      const points = score[player.id] || 0;
      const place = ordered.findIndex(item => (score[item.id] || 0) === points) + 1;
      return <motion.li key={player.id} initial={reduced ? false : { opacity: 0, transform: 'translateX(-8px)' }}
        animate={{ opacity: 1, transform: 'translateX(0px)' }} transition={{ delay: reduced ? 0 : index * .045, duration: .24 }}>
        <span className={styles.rank}>{place}</span>
        <span className={styles.scoreName}>{player.name}
          <Progress value={points / best * 100} aria-label={'Progreso de ' + player.name} />
        </span>
        <strong>{points.toLocaleString('es-MX')} <small>pts</small></strong>
      </motion.li>;
    })}</ol>
  </section>;
}

export function PenaltyWheel({ options, kind, mine, busy, spin }) {
  const reduced = useReducedMotion();
  const index = options.indexOf(kind);
  const slots = options.length;
  const angle = index < 0 ? 0 : 1080 - 360 * index / slots;
  return <div className={styles.wheelArea}>
    <div className={styles.wheelRig}>
      <div className={styles.wheelPointer} aria-hidden="true" />
      <motion.div className={styles.wheel} animate={{ transform: 'rotate(' + angle + 'deg)' }}
        transition={{ duration: reduced ? 0 : 1.05, ease: [0.23, 1, 0.32, 1] }}
        style={{ '--slots': slots }} aria-hidden="true">
        {options.map((option, i) => <span key={option} style={{ '--angle': (360 * i / slots) + 'deg' }}>{PENALTIES[option]}</span>)}
      </motion.div>
    </div>
    {kind ? <motion.p key={kind} role="status" initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }} transition={{ delay: reduced ? 0 : .72 }}>Salió <strong>{PENALTIES[kind]}</strong></motion.p>
      : mine ? <Button disabled={busy} onClick={spin}><LuShuffle /> Girar ruleta</Button> : <p>Esperando el giro de la ruleta…</p>}
  </div>;
}

export function CardChoice({ mine, busy, choose }) {
  return <div className={styles.cardChoices} aria-label="Elegir entre Verdad y Reto">
    {[['truth', 'Verdad', LuHeart], ['dare', 'Reto', LuFlame]].map(([type, title, Icon]) =>
      <div key={type} className={styles.choiceFrame} data-kind={type}>
        {mine ? <Button variant="outline" className={styles.choiceCard} aria-label={title} disabled={busy} onClick={() => choose(type)}>
          <Icon aria-hidden="true" /><strong>{title}</strong><span>Sacar carta</span>
        </Button> : <div className={styles.choiceCard}><Icon aria-hidden="true" /><strong>{title}</strong></div>}
      </div>)}
  </div>;
}

export function ReviewStatus({ rejected, children }) {
  const Icon = rejected ? LuFlame : LuCheck;
  return <span className={styles.verdict} data-rejected={rejected}><Icon aria-hidden="true" />{children}</span>;
}
