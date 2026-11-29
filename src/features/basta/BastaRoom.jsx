'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { LuArrowLeft, LuArrowRight, LuBookmark, LuCheck, LuCircleX, LuClock3, LuCopy, LuScissors, LuSparkles } from 'react-icons/lu';
import { useWakeLock } from '@/shared/browser/useWakeLock';
import { act } from '@/features/game/client/useGameStream';
import { currentIdentity } from '@/features/game/client/session';
import { CardStage } from '@/features/game/components/table/CardStage';
import { LEVEL_THEME } from '@/features/game/content/modes';
import { BastaSettings } from './ConfigEditor';
import { CardChoice, Clock, LetterDraw, PenaltyWheel, ReviewStatus, RoundClosed, RoundRanking, Scores, useClock } from './RoundVisuals';
import { hasAnswer, majorityNeeded, normalize, PENALTIES, vetoCount } from './rules';
import { Button, Progress } from './ui';
import styles from './basta.module.css';

function Writing({ game, push, myId, send, busy }) {
  const { basta: b, id } = game;
  const now = useClock();
  const reduced = useReducedMotion();
  const [answers, setAnswers] = useState(null);
  const [retry, setRetry] = useState(0);
  const [notice, setNotice] = useState('');
  const draft = useRef({ sequence: 0, answers: [] });
  const acknowledged = useRef(0);
  const hasAnswers = answers !== null;
  const stopRule = b.config.stopRule ?? 'first';
  const stopVotes = b.stopVotes ?? [];
  const voted = stopVotes.includes(myId);
  const needed = majorityNeeded(game.players.length);

  useEffect(() => {
    let active = true;
    act(id, { action: 'bastaRestore', roundId: b.roundId }).then(data => {
      if (!active) return;
      if (!data || !Array.isArray(data.answers)) {
        setNotice(data?.error || 'No se pudo recuperar tu hoja.');
        return;
      }
      draft.current = data;
      acknowledged.current = data.sequence;
      setAnswers(data.answers);
      setNotice('');
    });
    return () => { active = false; };
  }, [id, b.roundId, retry]);

  useEffect(() => {
    if (!hasAnswers || voted) return;
    let active = true;
    let sending = false;
    async function save() {
      const current = draft.current;
      if (sending || current.sequence <= acknowledged.current || Date.now() >= b.endsAt) return;
      sending = true;
      const data = await act(id, { action: 'bastaSave', roundId: b.roundId, ...current });
      sending = false;
      if (!active) return;
      if (data?.basta) {
        acknowledged.current = current.sequence;
        setNotice('');
        push(data);
      } else setNotice(data?.error || 'Sin conexión. Reintentando el guardado…');
    }
    const timer = setInterval(save, 220);
    return () => { active = false; clearInterval(timer); };
  }, [id, b.roundId, b.endsAt, push, hasAnswers, voted]);

  function edit(index, value) {
    const next = b.categories.map((_, i) => i === index ? value : (draft.current.answers[i] || ''));
    draft.current = { sequence: draft.current.sequence + 1, answers: next };
    setAnswers(next);
  }

  if (now < b.startsAt) return <LetterDraw letters={b.drawLetters || b.config.letters} letter={b.letter} startsAt={b.startsAt} now={now} />;
  const completed = answers?.filter(hasAnswer).length || 0;
  const filled = completed === b.categories.length;
  const fixed = b.config.mode === 'random' ? new Set() : new Set(b.config.categories.filter(item => item.fixed).map(item => item.name));
  return <>
    <div className={styles.letterBoard} data-urgent={b.endsAt - now <= 5000}>
      <div className={styles.letter}><motion.strong initial={reduced ? false : { scale: .8, opacity: .4 }}
        animate={{ scale: 1, opacity: 1 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 24 }}>
        {b.letter}</motion.strong><div><span>Letra de la ronda</span><b>{completed} / {b.categories.length} casillas</b></div></div>
      <Clock deadline={b.endsAt} now={now} />
      <Progress value={100 * (b.endsAt - now) / (b.endsAt - b.startsAt)} aria-label="Tiempo restante de la ronda" />
    </div>
    <div className={styles.answerGrid}>
      {b.categories.map((label, index) => {
        const value = answers?.[index] || '';
        const state = hasAnswer(value) ? normalize(value).startsWith(b.letter.toLocaleLowerCase('es')) ? 'ready' : 'warn' : undefined;
        return <label key={label} data-answer={state}>
          <span>{label}{fixed.has(label) && <LuBookmark aria-hidden="true" />}</span>
          <input autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={80}
            enterKeyHint={index + 1 === b.categories.length ? 'done' : 'next'} value={value}
            disabled={!answers || voted || now >= b.endsAt} onChange={event => edit(index, event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              const next = event.currentTarget.closest('label')?.nextElementSibling?.querySelector('input');
              if (next) next.focus();
              else event.currentTarget.blur();
            }} />
        </label>;
      })}
    </div>
    {notice && <p role="status">{notice} {!answers && <Button variant="outline" onClick={() => setRetry(value => value + 1)}>Reintentar</Button>}</p>}
    <div className={styles.stopBar}>
      <div className={styles.progress} aria-label="Progreso de los jugadores">
        {game.players.map(player => {
          const count = player.id === myId ? completed : b.progress[player.id] || 0;
          return <div key={player.id} className={styles.playerProgress}>
            <span>{player.id === myId ? 'Tú' : player.name}</span><b>{count}/{b.categories.length}</b>
            <Progress value={count / b.categories.length * 100} aria-label={'Hoja de ' + player.name} />
          </div>;
        })}
      </div>
      {stopRule === 'timer' ? <span className={styles.stopHint}><LuClock3 /> Cierra al terminar el tiempo</span>
        : <div className={styles.stopControl}>
          {stopRule === 'majority' && <span className={styles.stopHint} role="status">{stopVotes.length} de {needed} para cerrar</span>}
          <Button disabled={!filled || busy || voted || now >= b.endsAt} onClick={() => send('bastaStop', draft.current)}>
            {voted ? <><LuCheck /> Hoja entregada</> : '¡BASTA!'}
          </Button>
        </div>}
    </div>
  </>;
}

const reasonLabels = { empty: 'Sin respuesta', short: 'Menos de dos letras', initial: 'Inicial incorrecta' };

function Review({ game, myId, send, busy }) {
  const { basta: b, players } = game;
  const { review } = b;
  const now = useClock();
  const reduced = useReducedMotion();
  const ready = review.ready.includes(myId);
  const required = review.votesNeeded ?? majorityNeeded(players.length);
  const names = Object.fromEntries(players.map(player => [player.id, player.name]));
  return <section className={styles.reviewPanel} aria-label="Revisión de respuestas">
    <div className={styles.stageHead}>
      <div><p className={styles.kicker}>Revisión {review.index + 1} de {b.categories.length}</p><h2>{b.categories[review.index]}</h2></div>
      <div className={styles.reviewClock}><span>Letra {b.letter}</span><Clock deadline={review.endsAt} now={now} urgentAt={3} /></div>
    </div>
    <Progress value={100 * (review.endsAt - now) / (review.endsAt - (review.startsAt ?? review.endsAt - 25000))} aria-label="Tiempo restante de revisión" />
    {!!review.rows.length && <p className={styles.reviewHint}>Toca una respuesta para objetarla. Se necesitan {required} votos para invalidarla.</p>}
    <div className={styles.rows}>
      {review.rows.map((row, index) => {
        const variants = [...new Set(row.entries.map(entry => entry.text))];
        const similar = new Set(row.entries.map(entry => entry.key)).size > 1;
        const vetoes = vetoCount(row);
        const mine = row.votes[myId] === false;
        const rejected = vetoes >= required;
        return <motion.div className={styles.voteItem} key={row.id}
          initial={reduced ? false : { opacity: 0, transform: 'translateY(8px)' }}
          animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ duration: .23, delay: reduced ? 0 : index * .045 }}>
          <button type="button" className={styles.voteRow} data-rejected={rejected} data-objected={mine}
            aria-label={(mine ? 'Retirar objeción a ' : 'Objetar ') + row.entries[0].text}
            aria-pressed={mine} disabled={ready || busy || now >= review.endsAt}
            onClick={() => send('bastaVote', { ballot: review.ballot, rowId: row.id, valid: mine })}>
            <span className={styles.voteWord}><strong>{row.entries[0].text}</strong>
              <small>{row.entries.map(entry => names[entry.id]).join(', ')}</small>
              {similar && <small>{variants.join(' / ')}</small>}
            </span>
            <span className={styles.voteMeta}>
              <ReviewStatus rejected={rejected}>{rejected ? 'Inválida' : 'Válida · ' + (row.entries.length > 1 ? 50 : 100) + ' pts'}</ReviewStatus>
              <small>{vetoes}/{required} votos {mine && '· Tu objeción'}</small>
            </span>
          </button>
          {similar && <Button variant="ghost" className={styles.splitButton} disabled={ready || busy || now >= review.endsAt}
            onClick={() => send('bastaSplit', { ballot: review.ballot, rowId: row.id })}><LuScissors /> Separar variantes</Button>}
        </motion.div>;
      })}
      {review.zero.map(entry => <div className={styles.zeroRow} key={entry.id}>
        <span className={styles.voteWord}><strong>{entry.text || 'Sin respuesta'}</strong>
          <small>{names[entry.id]}{entry.text ? ' · ' + (reasonLabels[entry.reason] || reasonLabels.initial) : ''}</small></span>
        <span><LuCircleX /> 0 pts</span>
      </div>)}
    </div>
    <div className={styles.reviewFooter}>
      <span>{review.ready.length} de {players.length} listos</span>
      <Button disabled={ready || busy || now >= review.endsAt} onClick={() => send('bastaReviewReady', { ballot: review.ballot })}>
        {ready ? <><LuCheck /> Listo</> : <>Continuar <LuArrowRight /></>}
      </Button>
    </div>
  </section>;
}

function RoundBreak({ game, player, push, send, busy }) {
  const { basta: b, players } = game;
  const { interlude } = b;
  const round = b.history.at(-1);
  const selected = players.find(item => item.id === interlude.playerId);
  const mine = player.id === selected?.id;
  const finished = b.phase === 'finished';
  const active = b.phase === 'interlude';
  const now = useClock();
  const names = Object.fromEntries(players.map(item => [item.id, item.name]));
  const reduced = useReducedMotion();
  const hasChallenge = Boolean(interlude.card || interlude.task);
  return <>
    {active && <section className={styles.interlude}>
      <div className={styles.interludeHeader}>
        <div><p className={styles.kicker}>{interlude.tied.length > 1 ? 'Desempate por sorteo' : 'Último lugar de la ronda'}</p>
          <h2>{mine ? 'Te toca' : 'Le toca a ' + selected?.name}</h2></div>
        <Clock deadline={interlude.endsAt} now={now} />
      </div>
      <div className={styles.interludeScene}>
        {interlude.roulette && <PenaltyWheel options={interlude.roulette} kind={interlude.kind} mine={mine} busy={busy} spin={() => send('bastaSpin')} />}
        {interlude.kind === 'truth' && !interlude.card && <>
          <p>{mine ? 'Elige tu carta.' : 'Esperando a que elija su carta…'}</p>
          <CardChoice mine={mine} busy={busy} choose={type => send('bastaDraw', { type })} />
        </>}
        {interlude.card && <div className={styles.cardReveal}><CardStage key={interlude.card.id} card={interlude.card} level={interlude.card.level} lives={null} /></div>}
        {interlude.task && <motion.div className={styles.task} initial={reduced ? false : { opacity: 0, transform: 'translateY(10px)' }}
          animate={{ opacity: 1, transform: 'translateY(0px)' }}>
          <LuSparkles /><span>{PENALTIES[interlude.kind]}</span><p>{interlude.task}</p>
        </motion.div>}
        {mine && <div className={styles.actions}>
          {hasChallenge && <Button onClick={() => send('bastaFinishCard', { outcome: 'completed' })} disabled={busy}><LuCheck /> Completar</Button>}
          <Button variant="ghost" onClick={() => send('bastaFinishCard', { outcome: 'passed' })} disabled={busy}>Pasar</Button>
        </div>}
      </div>
    </section>}
    <div className={styles.scoreColumns}>
      <Scores players={players} score={round.scores} title={'Ronda ' + round.number + ' · Letra ' + round.letter} />
      <Scores players={players} score={b.scores} title={finished ? 'Podio final' : 'Marcador acumulado'} final={finished} />
    </div>
    <details className={styles.breakdown}><summary>Ver puntos por categoría</summary>
      {round.results.map(({ category, entries }) => <div key={category}><strong>{category}</strong>
        <ul>{entries.map(item => <li key={item.id}><span>{names[item.id]} · {item.text || 'Sin respuesta'}</span>
          <b>{item.base + item.bonus} pts {item.bonus ? '(+' + item.bonus + ' de bono)' : ''}</b></li>)}</ul>
      </div>)}
    </details>
    {!active && <section className={styles.stageActions}>
      {player.isHost && !finished && <BastaSettings game={game} push={push} between />}
      {player.isHost && <Button disabled={busy} onClick={() => send(finished ? 'bastaRematch' : 'bastaNext')}>{finished ? 'Revancha' : 'Siguiente ronda'} <LuArrowRight /></Button>}
      {!player.isHost && !finished && <p>Esperando a que el anfitrión abra la siguiente ronda…</p>}
      {finished && <Button variant="ghost" asChild><Link href="/">Volver al inicio <LuArrowRight /></Link></Button>}
    </section>}
  </>;
}

export default function BastaRoom({ game, push }) {
  const [myId, setMyId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const actionInFlight = useRef(false);
  const reduced = useReducedMotion();
  const { basta: b, id } = game;
  const player = game.players.find(item => item.id === myId);
  const caller = game.players.find(item => item.id === b.closedBy);
  const closeReason = !b.closedBy ? 'Se acabó el tiempo.' : b.config.stopRule === 'majority'
    ? 'La mayoría entregó su hoja.' : caller ? caller.name + ' cantó ¡Basta!' : 'La ronda se cerró.';
  useWakeLock(true);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [b.phase, b.roundId, b.review?.index]);

  useEffect(() => {
    let active = true;
    act(id, { action: 'rejoin', playerId: currentIdentity(id).playerId }).then(result => {
      if (active) setMyId(result?.player?.id || '');
    });
    return () => { active = false; };
  }, [id]);

  async function send(action, extra) {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError('');
    const data = await act(id, { action, roundId: b.roundId, ...extra });
    actionInFlight.current = false;
    setBusy(false);
    if (data?.basta) push(data);
    else setError(data?.error || 'No hay conexión. Inténtalo de nuevo.');
  }

  async function copyRoom() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
    } catch { setError('No se pudo copiar el código.'); }
  }

  return <main className={styles.room}>
    <header className={styles.header}>
      <Link href="/" className="night-wordmark" aria-label="Xtasis, inicio">xtasis<span>.</span></Link>
      <div><span>{LEVEL_THEME[b.config.level].label}</span><Button variant="outline" aria-label="Copiar código de sala" onClick={copyRoom}>
        {copied ? <LuCheck /> : <LuCopy />} {copied ? 'Copiado' : id}
      </Button></div>
    </header>
    <section className={styles.table} aria-label="Mesa de ¡Basta!">
      <div className={styles.title}>
        <h1>¡Basta!</h1>
        <div><span className={styles.kicker}>{b.number ? 'Ronda ' + b.number + ' de ' + b.config.rounds : 'Sala privada'}</span>
          <Progress value={b.number / b.config.rounds * 100} aria-label="Avance de la partida" /></div>
      </div>
      {myId === null && <p role="status">Conectando con la mesa…</p>}
      {myId !== null && (!player || b.phase === 'lobby') && <Button variant="outline" asChild><Link href={'/lobby/' + id}><LuArrowLeft /> Volver a la sala</Link></Button>}
      {player && <motion.div key={b.phase + ':' + (b.review?.index ?? b.number)} className={styles.stage}
        initial={reduced ? false : { opacity: 0, y: b.phase === 'closed' ? 0 : 10 }}
        animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : .24, ease: [0.23, 1, .32, 1] }}>
        {b.phase === 'writing' && <Writing game={game} push={push} myId={myId} send={send} busy={busy} />}
        {b.phase === 'closed' && <RoundClosed reason={closeReason} />}
        {b.phase === 'review' && <Review game={game} myId={myId} send={send} busy={busy} />}
        {b.phase === 'ranking' && <RoundRanking game={game} />}
        {['interlude', 'between', 'finished'].includes(b.phase) && <RoundBreak game={game} player={player} push={push} send={send} busy={busy} />}
      </motion.div>}
      {error && <p className="night-error" role="alert">{error}</p>}
    </section>
  </main>;
}
