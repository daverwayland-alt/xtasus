'use client';

import { useState } from 'react';
import { Btn } from '@/shared/ui/Btn';
import { Sheet } from '@/shared/ui/Drawer';
import { act } from '@/features/game/client/useGameStream';
import { LEVEL_THEME } from '@/features/game/content/modes';
import { LETTERS, normalize, PACKS, PENALTIES, STOP_RULES, validateConfig } from './rules';
import styles from './basta.module.css';

const STORAGE = 'xtasis_basta_settings';

export function BastaSettings({ game, push, between }) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(null);
  return <>
    <Btn variant="ghost" onClick={() => { setRevision(game.basta.configRevision); setOpen(true); }}>Configurar ¡Basta!</Btn>
    <Sheet open={open} onOpenChange={setOpen} title="Configurar ¡Basta!" subtitle="Elige las casillas, las letras y la dinámica del último lugar.">
      {open && <ConfigEditor config={game.basta.config} between={between} onSave={async config => {
        const result = await act(game.id, { action: 'bastaConfigure', config, configRevision: revision });
        if (!result?.basta) return result?.error || 'No se pudieron guardar los cambios.';
        setRevision(result.basta.configRevision);
        push(result);
      }} />}
    </Sheet>
  </>;
}

export function ConfigEditor({ config, onSave, between }) {
  const [draft, setDraft] = useState(config);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const set = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  const toggle = (values, value) => values.includes(value) ? values.filter(item => item !== value) : [...values, value];
  const editCategory = (index, patch) => set('categories', draft.categories.map((item, i) => i === index ? { ...item, ...patch } : item));

  function addPack(names) {
    const seen = new Set(draft.categories.map(item => normalize(item.name)));
    const added = names.filter(name => !seen.has(normalize(name))).map(name => ({ name, fixed: false }));
    set('categories', [...draft.categories, ...added].slice(0, 60));
  }

  function moveCategory(index, offset) {
    const categories = [...draft.categories];
    [categories[index], categories[index + offset]] = [categories[index + offset], categories[index]];
    set('categories', categories);
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) || 'null');
      const result = validateConfig(saved);
      if (!result.config) return setMessage('Aún no tienes un ajuste guardado en este dispositivo.');
      setDraft(between ? { ...result.config, rounds: config.rounds } : result.config);
      setMessage('Ajuste cargado. Guarda los cambios para aplicarlo a la sala.');
    } catch { setMessage('No se pudo cargar el ajuste guardado.'); }
  }

  async function save(event) {
    event.preventDefault();
    const result = validateConfig(draft);
    if (result.error) return setMessage(result.error);
    setPending(true);
    const error = await onSave(result.config);
    setPending(false);
    if (error) return setMessage(error);
    try { localStorage.setItem(STORAGE, JSON.stringify(result.config)); } catch {}
    setMessage('Cambios guardados en la sala.');
  }

  return (
    <form className={styles.editor} onSubmit={save}>
      <div className={styles.fields}>
        <label>Rondas<input className="input" type="number" min="1" max="12" value={draft.rounds || ''} disabled={between} onChange={e => set('rounds', Number(e.target.value))} /></label>
        <label>Tiempo por ronda (segundos)<input className="input" type="number" min="20" max="120" value={draft.seconds || ''} onChange={e => set('seconds', Number(e.target.value))} /></label>
        <label>Cierre de ronda<select aria-label="Cierre de ronda" aria-describedby="basta-stop-rule-help" className="input" value={draft.stopRule ?? 'first'} onChange={e => set('stopRule', e.target.value)}>
          {Object.entries(STOP_RULES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Casillas por ronda<input className="input" type="number" min="3" max="12" value={draft.cells || ''} disabled={draft.mode === 'fixed'} onChange={e => set('cells', Number(e.target.value))} /></label>
        <label>Casillas<select className="input" value={draft.mode} onChange={e => set('mode', e.target.value)}>
          <option value="mixed">Fijas + aleatorias</option><option value="random">Todas aleatorias</option><option value="fixed">Solo las marcadas</option>
        </select></label>
        <label>Nivel de Xtasis<select className="input" value={draft.level} onChange={e => set('level', Number(e.target.value))}>
          {Object.entries(LEVEL_THEME).map(([level, theme]) => <option key={level} value={level}>{level} · {theme.label}</option>)}
        </select></label>
        <label>Para el último lugar<select className="input" value={draft.penalty} onChange={e => set('penalty', e.target.value)}>
          {Object.entries(PENALTIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      <p id="basta-stop-rule-help" className={styles.configHint}>{
        draft.stopRule === 'majority' ? 'Cada jugador entrega su hoja con ¡Basta! La ronda cierra cuando lo pulsa más de la mitad o se agota el tiempo.'
          : draft.stopRule === 'timer' ? 'Todos pueden escribir hasta que se agote el tiempo.'
            : 'La primera persona que completa su hoja puede pulsar ¡Basta! para cerrar la ronda antes del tiempo límite.'
      }</p>
      {draft.penalty === 'roulette' && <fieldset>
        <legend>Opciones de la ruleta</legend>
        <div className={styles.actions}>{['truth', 'forfeit', 'shot', 'custom'].map(kind =>
          <label key={kind}><input type="checkbox" checked={draft.roulette.includes(kind)} onChange={() => set('roulette', toggle(draft.roulette, kind))} /> {PENALTIES[kind]}</label>)}</div>
      </fieldset>}
      {(draft.penalty === 'custom' || (draft.penalty === 'roulette' && draft.roulette.includes('custom'))) && <fieldset>
        <legend>Consignas personalizadas</legend>
        {draft.custom.map((task, index) => <div className={styles.category} key={index}>
          <input className="input" aria-label={`Consigna ${index + 1}`} value={task} maxLength={180} onChange={e => set('custom', draft.custom.map((text, i) => i === index ? e.target.value : text))} />
          <button type="button" aria-label={`Quitar consigna ${index + 1}`} onClick={() => set('custom', draft.custom.filter((_, i) => i !== index))}>×</button>
        </div>)}
        <button className="chip" type="button" disabled={draft.custom.length >= 20} onClick={() => set('custom', [...draft.custom, ''])}>Agregar consigna</button>
      </fieldset>}
      <fieldset>
        <legend>Letras del sorteo</legend>
        <div className={styles.letters}>{[...LETTERS].map(letter =>
          <button className={`chip ${draft.letters.includes(letter) ? 'chip-on' : ''}`} key={letter} type="button" aria-pressed={draft.letters.includes(letter)} onClick={() => set('letters', toggle([...draft.letters], letter).join(''))}>{letter}</button>)}</div>
      </fieldset>
      <fieldset>
        <legend>Categorías</legend>
        <div className={styles.actions}>
          {Object.entries(PACKS).map(([name, list]) => <button type="button" className="chip" key={name} onClick={() => addPack(list)}>+ {name}</button>)}
        </div>
        <div className={styles.categoryList}>
          {draft.categories.map((item, index) => <div className={styles.category} key={index}>
            <input className="input" aria-label={`Categoría ${index + 1}`} maxLength={64} value={item.name} onChange={e => editCategory(index, { name: e.target.value })} />
            {draft.mode !== 'random' && <label><input type="checkbox" checked={item.fixed} onChange={e => editCategory(index, { fixed: e.target.checked })} aria-label={`Fijar categoría ${index + 1}`} /> Fija</label>}
            <button type="button" disabled={!index} aria-label={`Subir categoría ${index + 1}`} onClick={() => moveCategory(index, -1)}>↑</button>
            <button type="button" disabled={index === draft.categories.length - 1} aria-label={`Bajar categoría ${index + 1}`} onClick={() => moveCategory(index, 1)}>↓</button>
            <button type="button" aria-label={`Quitar categoría ${index + 1}`} onClick={() => set('categories', draft.categories.filter((_, i) => i !== index))}>×</button>
          </div>)}
        </div>
        <button className="chip" type="button" disabled={draft.categories.length >= 60} onClick={() => set('categories', [...draft.categories, { name: '', fixed: false }])}>Agregar categoría</button>
      </fieldset>
      <div className={styles.actions}>
        <Btn variant="acid" type="submit" disabled={pending}>Guardar ajustes</Btn>
        <button className="chip" type="button" onClick={restore}>Cargar mis ajustes</button>
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
