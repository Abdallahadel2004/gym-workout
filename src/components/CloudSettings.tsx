import { useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase.ts';

const SYNC_MESSAGES = {
  device: 'Sign in to sync finished workouts across your devices.',
  syncing: 'Syncing workout history…',
  synced: 'Workout history synced',
  offline: 'Offline. Changes sync when you reconnect.',
  error: 'Couldn’t sync. Try again.',
  setup: 'The project needs the Ironlog database migration.',
};

interface CloudSettingsProps {
  user: User | undefined;
  status: keyof typeof SYNC_MESSAGES;
  legacySessionCount: number;
  onImportHistory: () => void;
  onRetry: () => void;
}

export function CloudSettings({ user, status, legacySessionCount, onImportHistory, onRetry }: CloudSettingsProps) {
  const [createAccount, setCreateAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const authenticate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setMessage('');
    setBusy(true);
    try {
      if (createAccount) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` },
        });
        if (error) throw error;
        if (!data.session) {
          setCreateAccount(false);
          setMessage('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Couldn’t sign in.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase || busy) return;
    setMessage('');
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Couldn’t sign out.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="cloud-settings list-stack" aria-labelledby="cloud-sync-title">
      <h3 id="cloud-sync-title" className="section-title">Workout sync</h3>
      {!supabase ? (
        <p className="secondary-text">Saved on this device. Supabase setup is pending.</p>
      ) : (
        <>
          <p className="secondary-text" role="status">{SYNC_MESSAGES[status]}</p>
          {user ? (
            <>
              <p className="secondary-text account-email">{user.email}</p>
              <div className="row-wrap">
                {status !== 'syncing' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Sync now</button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={signOut} disabled={busy}>Sign out</button>
              </div>
              {legacySessionCount > 0 && (
                <button type="button" className="btn btn-secondary" onClick={() => {
                  onImportHistory();
                  setMessage('Device history added to this account.');
                }}>
                  Import {legacySessionCount} device {legacySessionCount === 1 ? 'session' : 'sessions'}
                </button>
              )}
            </>
          ) : (
            <form className="list-stack" onSubmit={authenticate}>
              <label className="account-field">
                Email
                <input name="email" className="input" type="email" autoComplete="email" autoCapitalize="none" required />
              </label>
              <label className="account-field">
                Password
                <input name="password" className="input" type="password" autoComplete={createAccount ? 'new-password' : 'current-password'} required />
              </label>
              <div className="row-wrap">
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  {createAccount ? 'Create account' : 'Sign in'}
                </button>
                <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => {
                  setMessage('');
                  setCreateAccount((value) => !value);
                }}>
                  {createAccount ? 'Use existing account' : 'Create an account'}
                </button>
              </div>
            </form>
          )}
          {message && <p className="secondary-text" role="status">{message}</p>}
        </>
      )}
    </section>
  );
}
