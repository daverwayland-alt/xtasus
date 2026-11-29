'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LuArrowLeft, LuArrowRight, LuCheck, LuCircleX, LuShuffle, LuTimer } from 'react-icons/lu';
import { Btn, Spinner } from '@/shared/ui/Btn';
import { useWakeLock } from '@/shared/browser/useWakeLock';
import { act } from '@/features/game/client/useGameStream';
import { currentIdentity } from '@/features/game/client/session';
import { CardStage } from '@/features/game/components/table/CardStage';
import { LEVEL_THEME } from '@/features/game/content/modes';
import { BastaSettings } from './ConfigEditor';
import { majorityNeeded, PENALTIES } from './rules';
import styles from './basta.module.css';

function useTime() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Clock({ deadline, now }) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <span className={styles.clock} aria-label={seconds + ' segundos'} data-urgent={seconds <= 10}>
    <LuTimer aria-hidden="true" /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
  </span>;
}

function Writing({ game, push, myId, send, busy }) {
  const { basta: b, id } = game;
  const now = useTime();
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

  const waiting = now < b.startsAt;
  const filled = b.categories.every((_, index) => /\p{L}/u.test(answers?.[index] || ''));
  return <>
    <div className={styles.letterBoard}>
      <div className={styles.letter}><strong>{b.letter}</strong><span>{waiting ? 'La ronda empieza en breve' : 'Letra de la ronda'}</span></div>
      <Clock deadline={waiting ? b.startsAt : b.endsAt} now={now} />
    </div>
    <div className={styles.answerGrid}>
      {b.categories.map((label, index) => <label key={label}>
        <span>{label}</span>
        <input autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={80} enterKeyHint={index + 1 === b.categories.length ? 'done' : 'next'} className="input" value={answers?.[index] || ''} disabled={!answers || voted || waiting || now >= b.endsAt}
          onChange={event => edit(index, event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            const next = event.currentTarget.closest('label')?.nextElementSibling?.querySelector('input');
            if (next) next.focus();
            else event.currentTarget.blur();
          }} />
      </label>)}
    </div>
    {notice && <p role="status">{notice} {!answers && <button className="chip" type="button" onClick={() => setRetry(value => value + 1)}>Reintentar</button>}</p>}
    <div className={styles.stopBar}>
      <div className={styles.progress} aria-label="Progreso de los jugadores">
        {game.players.map(player => <span key={player.id}>{player.id === myId ? 'Tú' : player.name} <b>{b.progress[player.id] || 0}/{b.categories.length}</b></span>)}
      </div>
      {stopRule === 'timer' && <span className={styles.stopHint}>Cierra al terminar el tiempo</span>}
      {stopRule !== 'timer' && <div className={styles.stopControl}>
        {stopRule === 'majority' && <span className={styles.stopHint} role="status">{stopVotes.length} de {needed} para cerrar</span>}
        <Btn variant="acid" size="xl" disabled={!filled || waiting || busy || voted || now >= b.endsAt} onClick={() => send('bastaStop', draft.current)}>
          {voted ? 'Hoja entregada' : '¡BASTA!'}
        </Btn>
      </div>}
    </div>
  </>;
}

function Review({ game, myId, send, busy }) {
  const { basta: b, players } = game;
  const { review } = b;
  const now = useTime();
  const ready = review.ready.includes(myId);
  const names = Object.fromEntries(players.map(player => [player.id, player.name]));
  return <>
    <div className={styles.stageHead}>
      <div><h2>{b.categories[review.index]}</h2><p className={styles.kicker}>Revisión {review.index + 1} de {b.categories.length} · Letra {b.letter}</p></div>
      <Clock deadline={review.endsAt} now={now} />
    </div>
    <div className={styles.rows}>
      {review.rows.map(row => {
        const variants = [...new Set(row.entries.map(entry => entry.text))];
        const similar = new Set(row.entries.map(entry => entry.key)).size > 1;
        const cast = Object.values(row.votes);
        return <div className={styles.voteRow} key={row.id}>
          <div><strong>{row.entries[0].text}</strong><small>{row.entries.map(entry => names[entry.id]).join(', ')} · {row.entries.length > 1 ? '50' : '100'} pts si es válida</small>
            {similar && <small>Variantes · {variants.join(' / ')}</small>}
          </div>
          <div className={styles.actions}>
            <button type="button" className="chip" aria-pressed={row.votes[myId] === true} disabled={ready || busy} onClick={() => send('bastaVote', { ballot: review.ballot, rowId: row.id, valid: true })}><LuCheck /> Válida · {cast.filter(Boolean).length}</button>
            <button type="button" className="chip" aria-pressed={row.votes[myId] === false} disabled={ready || busy} onClick={() => send('bastaVote', { ballot: review.ballot, rowId: row.id, valid: false })}><LuCircleX /> Inválida · {cast.filter(vote => !vote).length}</button>
            {similar && <button type="button" className="chip" disabled={ready || busy} onClick={() => send('bastaSplit', { ballot: review.ballot, rowId: row.id })}>Separar variantes</button>}
          </div>
        </div>;
      })}
      {review.zero.map(entry => <div className={styles.voteRow} key={entry.id}><div><strong>{entry.text || 'Sin respuesta'}</strong><small>{names[entry.id]} {entry.text ? '· Inicial incorrecta' : ''}</small></div><span>0 pts</span></div>)}
    </div>
    <Btn variant="acid" disabled={ready || busy} onClick={() => send('bastaReviewReady', { ballot: review.ballot })}>{ready ? `Listo · ${review.ready.length}/${players.length}` : 'Terminé de revisar'}</Btn>
  </>;
}

function Scores({ players, score, title }) {
  return <section className={styles.score}>
    <h2>{title}</h2>
    <ol>{[...players].sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0)).map(player =>
      <li key={player.id}><span>{player.name}</span><strong>{score[player.id] || 0} pts</strong></li>)}</ol>
  </section>;
}

function RoundBreak({ game, player, push, send, busy }) {
  const { basta: b, players } = game;
  const { interlude } = b;
  const round = b.history.at(-1);
  const selected = players.find(item => item.id === interlude.playerId);
  const mine = player.id === selected?.id;
  const host = player.isHost;
  const finished = b.phase === 'finished';
  const active = b.phase === 'interlude';
  const wheelOptions = interlude.roulette;
  const wheelChoice = wheelOptions?.indexOf(interlude.kind);
  const [spinning, setSpinning] = useState(false);
  const now = useTime();
  const names = Object.fromEntries(players.map(item => [item.id, item.name]));

  async function spin() {
    setSpinning(true);
    await send('bastaSpin');
    setSpinning(false);
  }

  return <>
    <div className={styles.scoreColumns}>
      <Scores players={players} score={round.scores} title={`Ronda ${round.number} · Letra ${round.letter}`} />
      <Scores players={players} score={b.scores} title={finished ? 'Podio final' : 'Marcador acumulado'} />
    </div>
    <details className={styles.breakdown}><summary>Ver puntos por categoría</summary>
      {round.results.map(({ category, entries }) => <div key={category}><strong>{category}</strong>
        <ul>{entries.map(item => <li key={item.id}>{names[item.id]} · {item.text || 'Sin respuesta'} <b>{item.base + item.bonus} pts {item.bonus ? `(+${item.bonus} de bono)` : ''}</b></li>)}</ul>
      </div>)}
    </details>
    {active && <section className={styles.interlude}>
      <div className={styles.stageHead}>
        <div><h2>{mine ? 'Te toca' : `Le toca a ${selected?.name}`}</h2>
          <p className={styles.kicker}>{interlude.tied.length > 1 ? 'Empate en último lugar · Selección al azar' : 'Último lugar de la ronda'}</p></div>
        <Clock deadline={interlude.endsAt} now={now} />
      </div>
      {wheelOptions && <div className={styles.wheelArea}>
        <div className={styles.wheelPointer} aria-hidden="true" />
        <div className={styles.wheel} data-spinning={spinning} style={{ '--slots': wheelOptions.length, '--result-turn': wheelChoice >= 0 ? `calc(720deg - ${360 * wheelChoice / wheelOptions.length}deg)` : '0deg' }} aria-hidden="true">
          {wheelOptions.map((kind, index) => <span key={kind} style={{ '--angle': `${360 * index / wheelOptions.length}deg` }}>{PENALTIES[kind]}</span>)}
        </div>
        {interlude.kind ? <p role="status">Salió {PENALTIES[interlude.kind]}</p>
          : mine ? <Btn variant="acid" disabled={busy} onClick={spin}><LuShuffle /> Girar ruleta</Btn> : <p>Esperando el giro de la ruleta…</p>}
      </div>}
      {interlude.card && <CardStage key={interlude.card.id} card={interlude.card} level={interlude.card.level} lives={null} />}
      {interlude.task && <p className={styles.task}><span className={styles.kicker}>{PENALTIES[interlude.kind]}</span>{interlude.task}</p>}
      <div className={styles.actions}>
        {mine && interlude.kind === 'truth' && !interlude.card && <>
          <Btn variant="cyan" disabled={busy} onClick={() => send('bastaDraw', { type: 'truth' })}>Verdad</Btn>
          <Btn variant="pink" disabled={busy} onClick={() => send('bastaDraw', { type: 'dare' })}>Reto</Btn>
        </>}
        {mine && (interlude.card || interlude.task) && <Btn variant="acid" disabled={busy} onClick={() => send('bastaFinishCard', { outcome: 'completed' })}>Completar</Btn>}
        {mine && <Btn variant="ghost" disabled={busy} onClick={() => send('bastaFinishCard', { outcome: 'passed' })}>Pasar</Btn>}
      </div>
    </section>}
    {!active && <section className={styles.actions}>
      {host && !finished && <BastaSettings game={game} push={push} between />}
      {host && <Btn variant="acid" disabled={busy} onClick={() => send(finished ? 'bastaRematch' : 'bastaNext')}>{finished ? 'Revancha' : 'Siguiente ronda'} <LuArrowRight /></Btn>}
      {!host && !finished && <p>Esperando a que el anfitrión abra la siguiente ronda…</p>}
      {finished && <Link href="/" className="understated-link">Volver al inicio <LuArrowRight /></Link>}
    </section>}
  </>;
}

export default function BastaRoom({ game, push }) {
  const [myId, setMyId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const actionInFlight = useRef(false);
  const { basta: b, id } = game;
  const player = game.players.find(item => item.id === myId);
  useWakeLock(true);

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

  return <main className={styles.room}>
    <header className={styles.header}>
      <Link href="/" className="night-wordmark" aria-label="Xtasis, inicio">xtasis<span>.</span></Link>
      <span>Sala {id} · {LEVEL_THEME[b.config.level].label}</span>
    </header>
    <section className={styles.table} aria-label="Mesa de ¡Basta!">
      <div className={styles.title}><h1>¡Basta!</h1><span className={styles.kicker}>{b.number ? `Ronda ${b.number} de ${b.config.rounds}` : 'Sala privada'}</span></div>
      {myId === null && <Spinner />}
      {myId !== null && (!player || b.phase === 'lobby') && <Link href={`/lobby/${id}`} className="understated-link"><LuArrowLeft /> Volver a la sala</Link>}
      {player && b.phase === 'writing' && <Writing key={b.roundId} game={game} push={push} myId={myId} send={send} busy={busy} />}
      {player && b.phase === 'review' && <Review game={game} myId={myId} send={send} busy={busy} />}
      {player && ['interlude', 'between', 'finished'].includes(b.phase) && <RoundBreak key={b.roundId} game={game} player={player} push={push} send={send} busy={busy} />}
      {error && <p className="night-error" role="alert">{error}</p>}
    </section>
  </main>;
}
