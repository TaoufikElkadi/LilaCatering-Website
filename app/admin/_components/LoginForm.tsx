'use client';

import { useState } from 'react';

export default function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        window.location.assign('/admin');
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Inloggen is mislukt.');
      setPassword('');
    } catch {
      setError('Geen verbinding. Controleer je internet en probeer het opnieuw.');
    }
    setBusy(false);
  }

  const input =
    'mt-1.5 block w-full rounded-lg border border-[#241E19]/15 bg-white px-3.5 py-3 text-base text-[#241E19] outline-none transition focus:border-[#C19A5B] focus:ring-2 focus:ring-[#C19A5B]/25';

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <label className="block">
        <span className="text-sm text-[#241E19]/75">Gebruikersnaam</span>
        <input
          className={input}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
      </label>
      <label className="block">
        <span className="text-sm text-[#241E19]/75">Wachtwoord</span>
        <input
          className={input}
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-[#9B2C2C]/10 px-3 py-2 text-sm text-[#8A2424]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !username || !password}
        className="w-full rounded-lg bg-[#241E19] px-4 py-3 text-base tracking-wide text-[#F5F2EB] transition hover:bg-[#3a3029] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Bezig met inloggen…' : 'Inloggen'}
      </button>
    </form>
  );
}
