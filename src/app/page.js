'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { LuArrowRight, LuCircleHelp, LuSettings2 } from 'react-icons/lu';
import { Sheet } from '@/shared/ui/Drawer';
import { getSettings } from '@/shared/browser/settings';
import { SettingsSheet } from '@/shared/ui/SettingsSheet';
import { HowToSheet } from '@/features/game/components/panels/HowToSheet';
import { Spinner } from '@/shared/ui/Btn';
import { loadSession, clearSession } from '@/features/game/client/session';
import { PREVIEW_TRUTH } from '@/features/game/content/preview';

const enter = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: .4, ease: [0.22, 1, 0.3, 1] },
};

/**
 * Home — Muestra la entrada privada y permite crear, recuperar o ingresar a una sala.
 *
 * Sin parámetros.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export default function Home() {
  const router = useRouter();
  const [sheet, setSheet] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resume, setResume] = useState(null);
  useEffect(() => {
    const saved = loadSession();
    if (!saved) return;
    const controller = new AbortController();
    fetch(`/api/game/${saved.gameId}`, { cache: 'no-store', signal: controller.signal })
      .then(r => r.ok ? r.json() : null).then(game => {
        if (game?.players?.some(p => p.id === saved.playerId)) setResume({ ...saved, status: game.status });
        else clearSession();
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  /**
   * createRoom — Solicita una sala nueva y abre la vista del anfitrión.
   *
   * Sin parámetros.
   * @returns {Promise<void>} Se resuelve al terminar la operación.
   */
  async function createRoom(mode) {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contentConfig: getSettings().contentConfig, mode }) });
      if (!response.ok) throw new Error();
      const game = await response.json();
      router.push(`/lobby/${game.id}?host=true`);
    } catch { setError('La sala no pudo abrirse. Inténtalo de nuevo.'); setBusy(false); }
  }
  /**
   * joinRoom — Comprueba el código de invitación antes de navegar al vestíbulo.
   * @param {Event} event Evento del navegador o React que activa el controlador.
   * @returns {Promise<void>} Se resuelve al terminar la operación.
   */
  async function joinRoom(event) {
    event.preventDefault();
    if (code.length !== 4) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/game/${code}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      router.push(`/lobby/${code}`);
    } catch { setError('No encontramos esa sala. Revisa tu código.'); setBusy(false); }
  }
  return (
    <main className="private-home">
      <header className="private-header">
        <Link href="/" className="night-wordmark" aria-label="Xtasis, inicio">xtasis<span>.</span></Link>
        <div className="private-utilities">
          <button type="button" className="round-button" aria-label="Cómo jugar" onClick={() => setSheet('how')}><LuCircleHelp size={18} /></button>
          <button type="button" className="round-button" aria-label="Ajustes" onClick={() => setSheet('settings')}><LuSettings2 size={18} /></button>
        </div>
      </header>

      <section className="private-entry" aria-labelledby="entry-title">
        <motion.div className="private-intro" {...enter}>
          <p className="private-label">Juego privado · +18</p>
          <h1 id="entry-title">Verdad <em>o reto</em></h1>
          <div className="private-actions">
            <button type="button" className="night-button primary" disabled={busy} onClick={() => createRoom('cards')}>
              Crear sala {busy && sheet !== 'join' ? <Spinner /> : <LuArrowRight size={17} />}
            </button>
            <button type="button" className="night-button secondary" disabled={busy} onClick={() => { setError(''); setSheet('join'); }}>
              Tengo un código
            </button>
          </div>
          <button type="button" className="understated-link" disabled={busy} onClick={() => createRoom('basta')}>Jugar ¡Basta! <LuArrowRight size={15} /></button>
          <Link className="understated-link" href="/offline">Jugar en esta pantalla <LuArrowRight size={15} /></Link>
          {error && sheet !== 'join' && <p className="night-error" role="alert">{error}</p>}
          {resume && <Link className="resume-link" href={`/${resume.status === 'playing' ? 'game' : 'lobby'}/${resume.gameId}`}>Volver a la sala {resume.gameId} <LuArrowRight size={15} /></Link>}
        </motion.div>

        <motion.div className="private-deck" {...enter} transition={{ ...enter.transition, delay: .08 }}>
          <div className="private-deck-art" aria-hidden="true">
            <Image src="/images/xtasis-deck.webp" alt="" width={960} height={640} loading="eager" unoptimized />
          </div>
          <div className="private-card">
            <span className="private-card-suit" aria-hidden="true">♡</span>
            <span className="private-label">Verdad</span>
            <p>{PREVIEW_TRUTH.lead} <em>{PREVIEW_TRUTH.emphasis}</em></p>
            <span className="private-card-suit" aria-hidden="true">♡</span>
          </div>
        </motion.div>
      </section>

      <Sheet open={sheet === 'join'} onOpenChange={open => !open && setSheet(null)} title="Entrar a una sala" subtitle="Usa el código de cuatro caracteres que te compartieron.">
        <form onSubmit={joinRoom} className="room-form">
          <label htmlFor="room-code">Código de sala</label>
          <input id="room-code" className="input code-input" value={code} onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)); setError(''); }} placeholder="XXXX" maxLength={4} autoCapitalize="characters" autoComplete="off" autoFocus />
          {error && <p className="night-error" role="alert">{error}</p>}
          <button type="submit" className="night-button primary" disabled={busy || code.length !== 4}>Entrar {busy ? <Spinner /> : <LuArrowRight size={17} />}</button>
        </form>
      </Sheet>
      <SettingsSheet open={sheet === 'settings'} onOpenChange={open => !open && setSheet(null)} />
      <HowToSheet open={sheet === 'how'} onOpenChange={open => !open && setSheet(null)} />
    </main>
  );
}
