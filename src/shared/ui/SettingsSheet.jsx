'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { LuChevronRight, LuLayers } from 'react-icons/lu';
import styles from '@/features/game/ui/CatalogEditor.module.css';
import { Sheet } from './Drawer';
import { Switch } from './Switch';
import { useSettings, setSetting } from '@/shared/browser/settings';
import { sfx, speak } from '@/shared/browser/feedback';

const CatalogEditor = dynamic(() => import('@/features/game/ui/CatalogEditor'));

/**
 * saveDeviceContent — Guarda el catálogo para pantalla compartida y salas nuevas.
 * @param {object} config Configuración validada.
 * @returns {void}
 */
function saveDeviceContent(config) {
  setSetting('contentConfig', config);
}

/**
 * SettingsSheet — Presenta y modifica las preferencias guardadas en el dispositivo.
 * @param {object} props Propiedades de la vista.
 * @param {boolean} props.open Estado abierto del panel.
 * @param {Function} props.onOpenChange Recibe el siguiente estado abierto o cerrado.
 * @param {object} [props.roomContent] Permisos, catálogo y guardado de la sala.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export function SettingsSheet({ open, onOpenChange, roomContent }) {
  const s = useSettings();
  const [editing, setEditing] = useState(false);
  const showEditor = open && editing && (!roomContent || roomContent.canEdit);
  return (
    <Sheet open={open} onOpenChange={next => { if (!next) setEditing(false); onOpenChange(next); }}
      title={showEditor ? 'Contenido del juego' : 'Ajustes'}
      subtitle={showEditor ? roomContent ? 'Los cambios se aplican a las próximas jugadas de esta sala.' : 'Se usa en pantalla compartida y al crear nuevas salas.' : 'Sonido, vibración y narrador se guardan en este dispositivo.'}>
      {showEditor ? <CatalogEditor
        config={roomContent ? roomContent.config : s.contentConfig}
        revision={roomContent?.revision}
        onSave={roomContent ? roomContent.save : saveDeviceContent}
        onBack={() => setEditing(false)}
      /> : <div className="flex flex-col gap-2.5">
        {roomContent && !roomContent.canEdit
          ? <p className={styles.muted}>El anfitrión configura el contenido de esta sala.</p>
          : <button className={styles.launch} type="button" onClick={() => setEditing(true)}>
            <LuLayers size={21} aria-hidden="true" />
            <span><strong>Contenido del juego</strong><small>Verdades, retos, comodines y otros juegos</small></span>
            <LuChevronRight size={17} aria-hidden="true" />
          </button>}
        <Switch
          icon="🔊"
          label="Efectos de sonido"
          hint="Acompaña las acciones del juego"
          checked={s.sound}
          onChange={v => {
            setSetting('sound', v);
            if (v) setTimeout(() => sfx('pop'), 30);
          }}
        />
        <Switch
          icon="📳"
          label="Vibración"
          hint="Vibra en las jugadas principales"
          checked={s.haptics}
          onChange={v => {
            setSetting('haptics', v);
            if (v) navigator.vibrate?.(30);
          }}
        />
        <Switch
          icon="🎙️"
          label="Narrador"
          hint="Lee las cartas en voz alta"
          checked={s.narrator}
          onChange={v => {
            setSetting('narrator', v);
            if (v) setTimeout(() => speak('Narrador activado. Que comience la noche.'), 60);
          }}
        />
        <p className="text-xs leading-relaxed mt-2" style={{ color: 'var(--subtle)' }}>
          Disfruta con medida. Si dudas, cambia la copa por agua: el juego funciona igual. Nunca manejes después de beber.
        </p>
      </div>}
    </Sheet>
  );
}
