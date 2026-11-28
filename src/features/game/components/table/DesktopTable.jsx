'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { LuExpand, LuMinimize } from 'react-icons/lu';
import { toast } from 'sonner';
import { PlayerSymbol } from '@/features/game/components/players/PlayerSymbol';

/**
 * TableIdentity — Renderiza la marca en la mesa de escritorio.
 *
 * Sin parámetros.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function TableIdentity() {
  return <div className="table-identity"><span>xtasis<span>.</span></span></div>;
}

/**
 * DesktopTable — Muestra contexto, atajos de teclado y pantalla completa de la mesa.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.player Registro del participante.
 * @param {number} props.round Índice de turno empezando en cero.
 * @param {string} props.room Código de sala que se muestra en escritorio.
 * @param {Function} props.onDraw Solicita la extracción de una carta.
 * @param {boolean} props.canDraw Indica si el participante puede elegir una carta.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function DesktopTable({ player, round, room, onDraw, canDraw }) {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    /**
     * change — Sincroniza el estado del botón con el cambio de pantalla completa.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const change = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  useEffect(() => {
    /**
     * handle — Procesa los atajos de carta cuando el turno y el foco lo permiten.
     * @param {KeyboardEvent} event Evento del navegador o React que activa el controlador.
     * @returns {void} Sin valor de retorno.
     */
    const handle = event => {
      if (!window.matchMedia('(min-width: 1024px)').matches || !canDraw || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const type = { '1': 'truth', '2': 'dare', '3': 'random' }[event.key];
      if (!type) return;
      event.preventDefault(); onDraw(type);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [canDraw, onDraw]);

  /**
   * toggleFullscreen — Activa o desactiva la pantalla completa y muestra errores del navegador.
   *
   * Sin parámetros.
   * @returns {Promise<void>} Se resuelve al terminar la operación.
   */
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else toast.error('Tu navegador no admite pantalla completa.');
    } catch { toast.error('El navegador no pudo cambiar a pantalla completa.'); }
  }
  return (
    <div className="desktop-table-context">
      <p className="table-live"><span />{room ? `Sala ${room}` : 'Pantalla compartida'}</p>
      <div className="table-round"><strong>Turno {round + 1}</strong></div>
      <div className="table-current">
        <span className="table-player-symbol" aria-hidden="true"><PlayerSymbol symbol={player?.avatar} /></span>
        <div><small>Le toca a</small><strong>{player?.name || 'Por sortear'}</strong></div>
      </div>
      <div className="table-keyboard">
        <span>ATAJOS</span>
        <div><kbd>1</kbd> Verdad</div>
        <div><kbd>2</kbd> Reto</div>
        <div><kbd>3</kbd> Al azar</div>
      </div>
      <button className="table-fullscreen" onClick={toggleFullscreen}>
        {fullscreen ? <LuMinimize /> : <LuExpand />}
        {fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
      </button>
    </div>
  );
}

/**
 * SetupIntro — Presenta la preparación local o las instrucciones de invitación.
 * @param {object} props Propiedades de la vista.
 * @param {boolean} [props.lobby] Indica que la vista corresponde al vestíbulo.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function SetupIntro({ lobby = false }) {
  return (
    <div className="setup-intro">
      <h1>{lobby ? 'Sala privada' : 'Pantalla compartida'}</h1>
      <p>{lobby ? 'Comparte el enlace o el código con tus invitados.' : 'Agrega a quienes van a jugar y elige el nivel de intensidad.'}</p>
      {!lobby && (
        <div className="setup-art" aria-hidden="true">
          <Image src="/images/xtasis-setup.png" alt="" width={526} height={420} sizes="(min-width: 1024px) 330px, 1px" />
        </div>
      )}
    </div>
  );
}
