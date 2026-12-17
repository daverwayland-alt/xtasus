'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { LuArrowLeft, LuChevronLeft, LuChevronRight, LuPlus, LuSearch } from 'react-icons/lu';
import { catalogRows, DEFAULT_CONTENT, EDITABLE_POOLS, normalizeContent } from '@/features/game/content/configuration';
import { LEVEL_THEME } from '@/features/game/content/modes';
import styles from './CatalogEditor.module.css';

const PAGE_SIZE = 10;
const groups = [
  ...[1, 2, 3].map(level => [`Nivel ${level} · ${LEVEL_THEME[level].label}`, [`truth${level}`, `dare${level}`]]),
  ['Comodines y efectos', ['abilities', 'twists', 'punishments', 'chaos', 'water', 'climax']],
  ['Otros juegos', ['mlt', 'nhie', 'bomb', 'bottle', 'paranoia', 'hotSeat', 'impostor', 'missions']],
];
const labels = { text: 'Texto', name: 'Nombre', title: 'Título', description: 'Descripción', word: 'Palabra', cat: 'Categoría' };

/**
 * searchable — Normaliza la búsqueda para encontrar textos con o sin tilde.
 * @param {string} text Texto que se va a buscar.
 * @returns {string} Texto normalizado.
 */
function searchable(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
}

/**
 * CatalogEditor — Explora y guarda el contenido que se usará en las siguientes jugadas.
 * @param {object} props Propiedades del editor.
 * @param {object} props.config Cambios guardados del catálogo.
 * @param {number} [props.revision] Revisión compartida de la sala.
 * @param {Function} props.onSave Guarda la configuración validada.
 * @param {Function} props.onBack Regresa a Ajustes.
 * @returns {import('react').ReactNode} Vista del catálogo.
 */
export default function CatalogEditor({ config, revision, legacyContent, onSave, onBack }) {
  const { base, ...changes } = config;
  const [saved, setSaved] = useState(() => normalizeContent(changes, base).config || DEFAULT_CONTENT);
  const [draft, setDraft] = useState(saved);
  const [baseRevision, setBaseRevision] = useState(revision);
  const [section, setSection] = useState('truth1');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const root = useRef(null);
  const hasEntry = Boolean(editing);
  useLayoutEffect(() => {
    const panel = root.current?.closest('.drawer-body');
    if (panel) panel.scrollTop = 0;
    if (hasEntry) root.current?.querySelector('form :is(input, textarea)')?.focus({ preventScroll: true });
  }, [hasEntry]);

  const pool = EDITABLE_POOLS[section];
  const rows = catalogRows(section, { ...draft, base });
  const active = rows.filter(row => row.enabled).length;
  const term = searchable(query.trim());
  const matches = rows.filter(row => pool.fields.some(field => searchable(row.values[field]).includes(term)));
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const visiblePage = Math.min(page, totalPages - 1);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  /**
   * changeSection — Abre otra sección y reinicia la búsqueda.
   * @param {string} next Identificador de categoría.
   * @returns {void}
   */
  function changeSection(next) {
    setSection(next);
    setPage(0);
    setQuery('');
    setFeedback(null);
  }

  /**
   * openEntry — Carga una fila o prepara una entrada nueva.
   * @param {object} [row] Fila que se desea editar.
   * @returns {void}
   */
  function openEntry(row) {
    const values = Object.fromEntries(pool.fields.map(field => [field, row?.values[field] ?? '']));
    setFeedback(null);
    setEditing({ row, values, enabled: row?.enabled ?? true });
  }

  /**
   * changeDraft — Valida y aplica cambios de la sección al borrador.
   * @param {object} changes Configuración propuesta para la sección.
   * @returns {void}
   */
  function changeDraft(changes) {
    const { config: next, error } = normalizeContent({ ...draft, [section]: changes }, base);
    if (error) {
      setFeedback({ error });
      return;
    }
    setDraft(next);
    setEditing(null);
    setFeedback(null);
  }

  function importLegacy() {
    const merged = { ...draft };
    for (const [key, section] of Object.entries(legacyContent)) {
      const shared = merged[key] ?? {};
      const added = new Map((shared.added ?? []).map(entry => [entry.id, entry]));
      for (const entry of section.added ?? []) added.set(entry.id, entry);
      const edits = { ...shared.edits };
      for (const [id, values] of Object.entries(section.edits ?? {})) {
        edits[id] = { ...edits[id], ...values };
      }
      merged[key] = { edits, ...(added.size ? { added: [...added.values()] } : {}) };
    }
    const { config: next, error } = normalizeContent(merged, base);
    if (error) setFeedback({ error });
    else {
      setDraft(next);
      setFeedback({ message: 'Cambios del dispositivo incorporados al borrador.' });
    }
  }

  async function exportCatalog() {
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/catalog/backup', { method: 'POST' });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'xtasis-catalogo.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFeedback({ error: 'No se pudo exportar el catálogo.' });
    } finally {
      setBusy(false);
    }
  }

  /**
   * finishEntry — Incorpora una edición, un alta o una restauración.
   * @param {string} [operation] Operación de restauración o eliminación cuando corresponde.
   * @returns {void}
   */
  function finishEntry(operation) {
    const { row, values, enabled } = editing;
    const { edits = {}, added = [] } = draft[section] || {};
    const patch = enabled ? { ...values } : { ...values, enabled: false };
    if (!row?.original) {
      const next = operation === 'remove'
        ? added.filter(item => item.id !== row.id)
        : row
          ? added.map(item => item.id === row.id ? { ...patch, id: row.id } : item)
          : [...added, { ...patch, id: 'custom_' + crypto.randomUUID() }];
      changeDraft({ edits, added: next });
      if (!row) {
        setQuery('');
        setPage(Math.floor(rows.length / PAGE_SIZE));
      }
      return;
    }
    const next = { ...edits };
    if (operation === 'restore') delete next[row.id];
    else {
      const original = typeof row.original === 'string' ? { text: row.original } : row.original;
      const changes = Object.fromEntries(Object.entries(patch).filter(([field, value]) => value !== original[field]));
      if (Object.keys(changes).length) next[row.id] = changes;
      else delete next[row.id];
    }
    changeDraft({ edits: next });
  }

  /**
   * save — Persiste el borrador y conserva su revisión para cambios sucesivos.
   * @returns {Promise<void>}
   */
  async function save() {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await onSave(draft, baseRevision);
      if (result?.error) setFeedback({ error: result.error });
      else {
        setSaved(draft);
        setBaseRevision(result?.revision);
        setFeedback({ message: 'Contenido guardado.' });
      }
    } catch {
      setFeedback({ error: 'No se pudo guardar. Intenta de nuevo.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={root} className={styles.editor} data-vaul-no-drag>
      <button type="button" className={styles.textButton} disabled={busy} onClick={() => {
        if (editing) { setEditing(null); setFeedback(null); }
        else if (!dirty || window.confirm('¿Salir del editor y descartar los cambios sin guardar?')) onBack();
      }}><LuArrowLeft size={16} /> {editing ? 'Volver a la lista' : 'Volver a Ajustes'}</button>

      {editing ? (
        <form className={styles.form} onSubmit={event => { event.preventDefault(); finishEntry(); }}>
          <h3 className={styles.heading}>{editing.row ? 'Editar entrada' : 'Nueva entrada'}</h3>
          {pool.fields.map(field => {
            const props = { required: true, maxLength: ['text', 'description'].includes(field) ? 400 : 90, value: editing.values[field],
              onChange: event => setEditing({ ...editing, values: { ...editing.values, [field]: event.target.value } }) };
            return (
              <label key={field} className={styles.field}>
                <span>{labels[field]}</span>
                {['text', 'description'].includes(field) ? <textarea {...props} rows={4} dir="auto" /> : <input {...props} />}
              </label>
            );
          })}
          {(pool.type || section === 'bottle') && <p className={styles.muted}>
            Puedes usar {section === 'bottle' ? '{a} y {b}' : '{player1} y {player2}'} para insertar nombres de jugadores.
          </p>}
          <label className={styles.checkbox}>
            <input type="checkbox" checked={editing.enabled} onChange={event => setEditing({ ...editing, enabled: event.target.checked })} />
            Disponible en el juego
          </label>
          {feedback?.error && <p className={styles.error} role="alert">{feedback.error}</p>}
          <div className={styles.actions}>
            {editing.row && <button className={styles.textButton} type="button" onClick={() => finishEntry(editing.row.original ? 'restore' : 'remove')}>
              {editing.row.original ? 'Restaurar entrada' : 'Eliminar entrada'}
            </button>}
            <button className={styles.primary} type="submit">Aplicar al borrador</button>
          </div>
        </form>
      ) : (
        <>
          <div className={styles.controls}>
            <label className={styles.field}>
              <span>Sección</span>
              <select disabled={busy} value={section} onChange={event => changeSection(event.target.value)}>
                {groups.map(([label, keys]) => (
                  <optgroup key={label} label={label}>
                    {keys.map(key => <option key={key} value={key}>{EDITABLE_POOLS[key].label}{EDITABLE_POOLS[key].level ? ` · Nivel ${EDITABLE_POOLS[key].level}` : ''}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Buscar en esta sección</span>
              <span className={styles.search}><LuSearch size={16} aria-hidden="true" /><input type="search" placeholder="Buscar texto" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /></span>
            </label>
          </div>
          <div className={styles.actions}>
            <p className={styles.muted}>{active} de {rows.length} activas</p>
            {pool.canAdd && <button type="button" className={styles.secondary} disabled={busy} onClick={() => openEntry()}><LuPlus size={16} /> Agregar</button>}
          </div>
          {matches.length ? (
            <ul className={styles.list} aria-label={pool.label}>
              {matches.slice(visiblePage * PAGE_SIZE, (visiblePage + 1) * PAGE_SIZE).map(row => (
                <li key={row.id}>
                  <button type="button" disabled={busy} onClick={() => openEntry(row)}>
                    <span className={styles.rowText}>{row.values.name || row.values.title || row.values.word || row.values.text}</span>
                    {!row.enabled && <small className={styles.muted}>Desactivada</small>}
                    <LuChevronRight aria-hidden="true" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={styles.empty}>Sin coincidencias en esta sección.</p>}
          {totalPages > 1 && <nav className={styles.pagination} aria-label="Páginas de contenido">
            <button type="button" aria-label="Página anterior" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}><LuChevronLeft size={18} /></button>
            <span>{visiblePage + 1} de {totalPages}</span>
            <button type="button" aria-label="Página siguiente" disabled={visiblePage + 1 === totalPages} onClick={() => setPage(visiblePage + 1)}><LuChevronRight size={18} /></button>
          </nav>}
          <div className={styles.footer}>
            {feedback?.error && <p className={styles.error} role="alert">{feedback.error}</p>}
            <p className={styles.muted} role="status">{feedback?.message || (dirty ? 'Cambios sin guardar' : '')}</p>
            <div className={styles.actions}>
              {Object.keys(legacyContent ?? {}).length > 0 && (
                <button type="button" className={styles.textButton} disabled={busy} onClick={importLegacy}>Importar cambios de este dispositivo</button>
              )}
              <button type="button" className={styles.textButton} disabled={busy} onClick={exportCatalog}>Exportar catálogo guardado</button>
              <button type="button" className={styles.textButton} disabled={busy || !draft[section]} onClick={() => changeDraft({})}>Restaurar sección</button>
              <button type="button" className={styles.primary} disabled={busy || !dirty} onClick={save}>{busy ? 'Guardando…' : 'Guardar contenido'}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
