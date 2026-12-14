'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

export default function LoginForm({ admin = false, prefix }: { admin?: boolean; prefix: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const r = await api(admin ? '/api/admin/login' : '/api/login', 'POST', Object.fromEntries(new FormData(e.currentTarget)));
    if (!r.error) return window.location.assign(admin ? window.location.pathname : '/dashboard');
    setError(r.error);
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      {!admin && <label>Username<input name="username" autoComplete="username" autoCapitalize="characters" spellCheck={false} placeholder={`${prefix}-001`} required /></label>}
      <label>{admin ? 'Admin password' : 'Password'}<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="msg bad" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      {!admin && <p className="muted small">Your team shares one login. It is in the mail sent to your team leader.</p>}
    </form>
  );
}
