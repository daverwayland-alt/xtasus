'use client';

import { useState } from 'react';
import { SegmentedControl, Tabs, Theme } from '@radix-ui/themes';
import { LuBookmark, LuDice5, LuPlus, LuSettings2, LuTrash2 } from 'react-icons/lu';
import { Sheet } from '@/shared/ui/Drawer';
import { act } from '@/features/game/client/useGameStream';
import { LEVEL_THEME } from '@/features/game/content/modes';
import { LETTERS, MAX_ROUND_SECONDS, MIN_ROUND_SECONDS, normalize, PACKS, PENALTIES, STOP_RULES, validateConfig } from './rules';
import { Button, Switch } from './ui';
import styles from './basta.module.css';

const STORAGE = 'xtasis_basta_settings';
const rouletteKinds = ['truth', 'forfeit', 'shot', 'custom'];
const stopCopy = {
  first: 'La primera hoja completa puede cerrar la ronda.',
  majority: 'La ronda cierra cuando más de la mitad entrega su hoja.',
  timer: 'Todos pueden escribir hasta que se agote el reloj.',
};

function editable(config) {
  const categories = config.categories.map((item, i) => ({
    ...item, fixed: config.mode !== 'random' && item.fixed, id: i,
  }));
  const cells = config.mode === 'fixed' ? categories.filter(item => item.fixed).length : config.cells;
  return { ...config, stopRule: config.stopRule ?? 'first', mode: 'mixed', cells, categories };
}

export function BastaSettings({ game, push, between }) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(null);
  return <>
    <Button variant="outline" onClick={() => { setRevision(game.basta.configRevision); setOpen(true); }}>
      <LuSettings2 /> Configurar ¡Basta!
    </Button>
    <Sheet open={open} onOpenChange={setOpen} title="Configurar ¡Basta!" subtitle="Ajusta la partida y prepara tu hoja de categorías.">
      {open && <ConfigEditor config={game.basta.config} between={between} onSave={async config => {
        const result = await act(game.id, { action: 'bastaConfigure', config, configRevision: revision });
        if (!result?.basta) return result?.error || 'No se pudieron guardar los ajustes.';
        setRevision(result.basta.configRevision);
        push(result);
      }} />}
    </Sheet>
  </>;
}

function ConfigEditor({ config, onSave, between }) {
  const [draft, setDraft] = useState(() => editable(config));
  const [pack, setPack] = useState('Clásico');
  const [customName, setCustomName] = useState('');
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState(false);
  const set = (key, value) => {
    setMessage(null);
    setDraft(previous => ({ ...previous, [key]: value }));
  };

  const fixedCount = draft.categories.filter(item => item.fixed).length;
  const minCells = Math.max(3, fixedCount);
  const seen = new Set(draft.categories.map(item => normalize(item.name)));
  const suggestions = PACKS[pack].filter(name => !seen.has(normalize(name)));
  const toggle = (values, value) => values.includes(value) ? values.filter(item => item !== value) : [...values, value];

  function changeCategories(update) {
    setMessage(null);
    setDraft(previous => {
      const categories = update(previous.categories);
      const fixed = categories.filter(item => item.fixed).length;
      const cells = Math.min(categories.length, Math.max(3, fixed, previous.cells + categories.length - previous.categories.length));
      return { ...previous, categories, cells };
    });
  }

  function append(names) {
    const namesToAdd = names.map(name => name.trim()).filter(name => normalize(name) && !seen.has(normalize(name)));
    if (!namesToAdd.length) return setMessage({ error: true, text: 'Esa categoría ya está en tu lista o está vacía.' });
    if (draft.categories.length >= 60) return setMessage({ error: true, text: 'Tu lista admite hasta 60 categorías.' });
    const additions = namesToAdd.map(name => ({ id: crypto.randomUUID(), name, fixed: false }));
    changeCategories(items => [...items, ...additions].slice(0, 60));
    setCustomName('');
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) || 'null');
      const result = validateConfig(saved);
      if (!result.config) return setMessage({ error: true, text: 'Aún no tienes ajustes guardados en este dispositivo.' });
      setDraft(editable(between ? { ...result.config, rounds: config.rounds } : result.config));
      setMessage({ text: 'Ajustes cargados. Guarda para aplicarlos a la sala.' });
    } catch { setMessage({ error: true, text: 'No se pudieron cargar los ajustes.' }); }
  }

  async function save(event) {
    event.preventDefault();
    if (pending) return;
    if (draft.categories.length < 3) return setMessage({ error: true, text: 'Agrega al menos tres categorías.' });
    const result = validateConfig(draft);
    if (result.error) return setMessage({ error: true, text: result.error });
    setPending(true);
    const error = await onSave(result.config);
    setPending(false);
    if (error) return setMessage({ error: true, text: error });
    try { localStorage.setItem(STORAGE, JSON.stringify(result.config)); } catch {}
    setMessage({ text: 'Cambios guardados en la sala.' });
  }

  return (
    <Theme appearance="dark" accentColor="rose" grayColor="mauve" hasBackground={false} className={styles.editorTheme}>
      <form className={styles.editor} onSubmit={save} noValidate>
        <Tabs.Root defaultValue="game">
          <Tabs.List aria-label="Ajustes de ¡Basta!">
            <Tabs.Trigger value="game">Partida</Tabs.Trigger>
            <Tabs.Trigger value="categories">Categorías <span className={styles.tabCount}>{draft.categories.length}</span></Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="game" className={styles.editorPane}>
            <div className={styles.fields}>
              <label>Rondas<input type="number" min="1" max="12" value={draft.rounds || ''} disabled={between} onChange={e => set('rounds', Number(e.target.value))} /></label>
              <label>Segundos por ronda<input type="number" min={MIN_ROUND_SECONDS} max={MAX_ROUND_SECONDS} value={draft.seconds || ''} onChange={e => set('seconds', Number(e.target.value))} /></label>
              <label>Cierre de ronda<select aria-label="Cierre de ronda" value={draft.stopRule} onChange={e => set('stopRule', e.target.value)}>
                {Object.entries(STOP_RULES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <label>Nivel de Xtasis<select value={draft.level} onChange={e => set('level', Number(e.target.value))}>
                {Object.entries(LEVEL_THEME).map(([level, theme]) => <option key={level} value={level}>{level} · {theme.label}</option>)}
              </select></label>
            </div>
            <p className={styles.editorHint}>{stopCopy[draft.stopRule]}</p>
            <fieldset className={styles.editorGroup}>
              <legend>Para el último lugar</legend>
              <select aria-label="Para el último lugar" value={draft.penalty} onChange={e => set('penalty', e.target.value)}>
                {Object.entries(PENALTIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              {draft.penalty === 'roulette' && <div className={styles.switchList}>{rouletteKinds.map(kind =>
                <div key={kind}><span>{PENALTIES[kind]}</span><Switch aria-label={PENALTIES[kind]} checked={draft.roulette.includes(kind)}
                  onCheckedChange={() => set('roulette', toggle(draft.roulette, kind))} /></div>)}</div>}
              {(draft.penalty === 'custom' || (draft.penalty === 'roulette' && draft.roulette.includes('custom'))) && <div className={styles.editorGroup}>
                {draft.custom.map((task, i) => <div className={styles.entryField} key={i}>
                  <input aria-label={'Consigna ' + (i + 1)} value={task} maxLength={180} onChange={e => set('custom', draft.custom.map((text, j) => j === i ? e.target.value : text))} />
                  <Button variant="ghost" aria-label={'Quitar consigna ' + (i + 1)} onClick={() => set('custom', draft.custom.filter((_, j) => j !== i))}><LuTrash2 /></Button>
                </div>)}
                <Button variant="outline" disabled={draft.custom.length >= 20} onClick={() => set('custom', [...draft.custom, ''])}><LuPlus /> Agregar consigna</Button>
              </div>}
            </fieldset>
            <fieldset className={styles.editorGroup}>
              <legend>Letras del sorteo</legend>
              <div className={styles.letters}>{[...LETTERS].map(letter =>
                <button type="button" key={letter} aria-pressed={draft.letters.includes(letter)}
                  onClick={() => set('letters', toggle([...draft.letters], letter).join(''))}>{letter}</button>)}</div>
            </fieldset>
          </Tabs.Content>
          <Tabs.Content value="categories" className={styles.editorPane}>
            <div className={styles.categorySummary}>
              <label>Casillas por ronda<input type="number" min={minCells} max={Math.max(minCells, draft.categories.length)} value={draft.cells || ''}
                onChange={e => set('cells', Number(e.target.value))}
                onBlur={() => set('cells', Math.min(draft.categories.length, Math.max(minCells, draft.cells)))} /></label>
              <p><LuBookmark /> {fixedCount} fijas <span>·</span> <LuDice5 /> {Math.max(0, draft.cells - fixedCount)} al sorteo</p>
            </div>
            <p className={styles.editorHint}>Las fijas salen en cada ronda. Las demás se sortean entre las disponibles.</p>
            <div className={styles.entryField}>
              <input aria-label="Nueva categoría" placeholder="Escribe una categoría propia" value={customName} maxLength={64}
                onChange={e => setCustomName(e.target.value)} onKeyDown={e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); append([customName]); }
                }} />
              <Button variant="outline" onClick={() => append([customName])}><LuPlus /> Añadir</Button>
            </div>
            <div className={styles.categoryList}>
              {draft.categories.map((item, index) => <div className={styles.category} key={item.id}>
                <input aria-label={'Categoría ' + (index + 1)} maxLength={64} value={item.name}
                  onChange={e => {
                    const value = e.target.value;
                    changeCategories(items => items.map(entry => entry.id === item.id ? { ...entry, name: value } : entry));
                  }} />
                <div className={styles.categoryPin}><span>{item.fixed ? 'Fija' : 'Sorteo'}</span>
                  <Switch aria-label={'Fijar ' + item.name} checked={item.fixed} onCheckedChange={fixed =>
                    changeCategories(items => items.map(entry => entry.id === item.id ? { ...entry, fixed } : entry))} />
                </div>
                <Button variant="ghost" aria-label={'Quitar ' + item.name} onClick={() => changeCategories(items => items.filter(entry => entry.id !== item.id))}><LuTrash2 /></Button>
              </div>)}
            </div>
            <section className={styles.suggestions} aria-labelledby="basta-suggestions">
              <h3 id="basta-suggestions">Sugerencias</h3>
              <SegmentedControl.Root aria-label="Paquete de sugerencias" value={pack} onValueChange={value => { if (value) setPack(value); }}>
                {Object.keys(PACKS).map(name => <SegmentedControl.Item key={name} value={name}>{name}</SegmentedControl.Item>)}
              </SegmentedControl.Root>
              {suggestions.length ? <div className={styles.suggestionGrid}>
                {suggestions.map(name => <Button key={name} variant="outline" onClick={() => append([name])}><LuPlus /> {name}</Button>)}
              </div> : <p className={styles.editorHint}>Ya añadiste todas las sugerencias de este paquete.</p>}
            </section>
          </Tabs.Content>
        </Tabs.Root>
        <div className={styles.editorFooter}>
          {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
          <div className={styles.actions}>
            <Button type="submit" disabled={pending}>{pending ? 'Guardando…' : 'Guardar ajustes'}</Button>
            <Button variant="ghost" onClick={restore}>Cargar mis ajustes</Button>
          </div>
        </div>
      </form>
    </Theme>
  );
}
