'use client';

import { useState } from 'react';
import { createAuthClient } from '@neon/auth/next';
import styles from './CatalogEditor.module.css';

const auth = createAuthClient();

export default function CatalogAccess({ children }) {
  const { data, isPending, refetch } = auth.useSession();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function signIn(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const credentials = { email: fields.get('email'), password: fields.get('password') };
    setBusy(true);
    setFeedback(null);
    try {
      const result = register
        ? await auth.signUp.email({ ...credentials, name: fields.get('name') })
        : await auth.signIn.email(credentials);
      if (result.error) setFeedback(result.error.message || 'No se pudo iniciar sesión.');
      else {
        if (register && !result.data?.token) setFeedback('Revisa tu correo para confirmar tu cuenta.');
        await refetch();
      }
    } catch {
      setFeedback('No se pudo conectar con Neon Auth.');
    } finally {
      setBusy(false);
    }
  }

  if (isPending) return <p role="status" className={styles.muted}>Cargando sesión…</p>;
  if (data?.user) return children;
  return (
    <form className={styles.form} onSubmit={signIn}>
      <p className={styles.muted}>Inicia sesión para guardar cambios en el catálogo de todas las partidas.</p>
      {register && <label className={styles.field}>Nombre<input required name="name" autoComplete="name" /></label>}
      <label className={styles.field}>Correo<input required type="email" name="email" autoComplete="email" /></label>
      <label className={styles.field}>Contraseña<input required type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} /></label>
      {feedback && <p className={styles.muted} role="status">{feedback}</p>}
      <div className={styles.actions}>
        <button type="button" className={styles.textButton} disabled={busy} onClick={() => { setRegister(!register); setFeedback(null); }}>
          {register ? 'Ya tengo cuenta' : 'Crear cuenta'}
        </button>
        <button className={styles.primary} disabled={busy} type="submit">{register ? 'Registrarme' : 'Iniciar sesión'}</button>
      </div>
    </form>
  );
}
