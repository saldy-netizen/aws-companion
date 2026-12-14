import { FormEvent, useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, Moon, Sun, User } from 'lucide-react';
import bmkgLogo from '../assets/bmkg_logo.png';
import { Btn, TextInput } from './ui';

const EXPECTED_HASH = '5b41344be9e5b116';

function hashCredentials(user: string, pass: string): string {
  const s = `${user}:${pass}`;
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ (c + i), 0x85ebca6b);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

export default function LoginScreen({
  dark,
  onToggleDark,
  onSuccess,
}: {
  dark: boolean;
  onToggleDark: () => void;
  onSuccess: (username: string, remember: boolean) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const u = username.trim();
    if (!u || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }
    if (hashCredentials(u, password) === EXPECTED_HASH) {
      setError(null);
      onSuccess(u, remember);
    } else {
      setError('Username atau password tidak sesuai.');
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="relative w-full max-w-md rounded-2xl border border-white/40 bg-white/70 p-6 shadow-[0_8px_32px_rgba(0,0,0,.14)] backdrop-blur-2xl sm:p-8 dark:border-white/10 dark:bg-zinc-900/75">
        <button
          type="button"
          onClick={onToggleDark}
          aria-label="Ganti tema"
          className="absolute right-4 top-4 rounded-lg p-2 text-zinc-600 transition hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10"
        >
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="flex flex-col items-center text-center">
          <img
            src={bmkgLogo}
            alt="Logo BMKG"
            className="h-14 w-auto object-contain drop-shadow-sm dark:drop-shadow-[0_0_2px_rgba(255,255,255,0.75)]"
          />
          <div className="mt-3 text-xs font-bold tracking-wide text-zinc-800 dark:text-zinc-100">
            AWS COMPANION GENERATOR <span className="font-semibold text-blue-600 dark:text-sky-400">by IRM</span>
          </div>
          <h1 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-white">Masuk ke Aplikasi</h1>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
            Masukkan username dan password untuk mengakses generator program dan panduan pengkabelan.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">Username</span>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <TextInput
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => { setUsername(e.target.value); if (error) setError(null); }}
                placeholder="Masukkan username"
                className="pl-9"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">Password</span>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <TextInput
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }}
                placeholder="Masukkan password"
                className="pl-9 pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-blue-600"
            />
            <span>Tetap masuk di perangkat ini</span>
          </label>

          {error && (
            <div className="rounded-lg border border-rose-300/60 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
              {error}
            </div>
          )}

          <Btn variant="primary" icon={<LogIn className="h-4 w-4" />} className="w-full py-2 text-sm">
            Masuk
          </Btn>
        </form>
        <div className="mt-5 border-t border-black/5 pt-3 text-right text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          Created by Yogas @ 2026
        </div>
      </div>
    </div>
  );
}
