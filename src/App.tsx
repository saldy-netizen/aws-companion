import { useEffect, useState } from 'react';
import { Moon, Sun, Wrench, Boxes, BookOpen, Usb, Info, LogOut } from 'lucide-react';
import Mode1 from './components/Mode1';
import Mode2 from './components/Mode2';
import WiringDocViewer from './components/WiringDocViewer';
import UsbSerialPanel from './components/UsbSerialPanel';
import LoginScreen from './components/LoginScreen';
import { Segmented, Toggle } from './components/ui';
import bmkgLogo from './assets/bmkg_logo.png';

type Mode = 'patch' | 'rebuild' | 'guide' | 'usb';

const AUTH_KEY = 'aws-auth-user';

function readSavedUser(): string | null {
  try {
    return sessionStorage.getItem(AUTH_KEY) || localStorage.getItem(AUTH_KEY);
  } catch {
    return null;
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<string | null>(() => readSavedUser());
  const [mode, setMode] = useState<Mode>('patch');
  const [guidePage, setGuidePage] = useState(1);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('aws-theme', dark ? 'dark' : 'light'); } catch { /* abaikan */ }
  }, [dark]);

  const handleLogin = (username: string, remember: boolean) => {
    try {
      sessionStorage.setItem(AUTH_KEY, username);
      if (remember) localStorage.setItem(AUTH_KEY, username);
      else localStorage.removeItem(AUTH_KEY);
    } catch { /* abaikan */ }
    setAuthUser(username);
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(AUTH_KEY);
    } catch { /* abaikan */ }
    setAuthUser(null);
  };

  if (!authUser) {
    return <LoginScreen dark={dark} onToggleDark={() => setDark(!dark)} onSuccess={handleLogin} />;
  }

  const openGuide = (page: number) => {
    setGuidePage(page);
    setMode('guide');
  };

  const nav: { id: Mode; label: string; icon: JSX.Element }[] = [
    { id: 'patch', label: 'Ganti 1 Sensor', icon: <Wrench className="h-4 w-4" /> },
    { id: 'rebuild', label: 'Resistem Semua', icon: <Boxes className="h-4 w-4" /> },
    { id: 'guide', label: 'Panduan Wiring', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'usb', label: 'Port USB', icon: <Usb className="h-4 w-4" /> },
  ];

  return (
    <div className="print-reset flex min-h-dvh items-stretch justify-center p-0 sm:p-3 md:p-6 lg:h-full">
      <div className="print-reset flex w-full max-w-[1500px] flex-col overflow-x-hidden rounded-none border-white/40 bg-white/60 shadow-[0_2px_4px_rgba(0,0,0,.06),0_12px_32px_rgba(0,0,0,.12),0_32px_80px_rgba(0,0,0,.18)] backdrop-blur-2xl sm:rounded-2xl sm:border lg:h-full lg:overflow-hidden dark:border-white/10 dark:bg-zinc-900/70">
        {/* Title bar */}
        <header className="no-print flex flex-col gap-2.5 border-b border-black/10 bg-white/50 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:px-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-1">
            <img src={bmkgLogo} alt="Logo BMKG" className="h-9 w-auto shrink-0 object-contain drop-shadow-sm sm:h-11 dark:drop-shadow-[0_0_2px_rgba(255,255,255,0.75)]" />
            <div className="min-w-0 flex-1 text-center">
              <span className="block truncate text-xs font-bold tracking-wide text-zinc-800 sm:text-[13px] dark:text-zinc-100">
                AWS COMPANION GENERATOR <span className="font-semibold text-blue-600 dark:text-sky-400">by IRM</span>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 md:hidden">
              <button onClick={() => setDark(!dark)} className="rounded-lg p-1.5 text-zinc-600 transition hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10" aria-label="Ganti tema">
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button onClick={handleLogout} className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400" aria-label="Keluar" title="Keluar">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          <Segmented<Mode>
            className="w-full shrink-0 sm:w-[490px]"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'patch', label: 'Ganti 1 Sensor' },
              { value: 'rebuild', label: 'Resistem Semua' },
              { value: 'guide', label: 'Panduan Wiring' },
              { value: 'usb', label: 'Port USB' },
            ]}
          />
        </header>

        <div className="print-reset flex min-w-0 flex-1 lg:min-h-0">
          {/* Sidebar (frosted glass) */}
          <aside className="no-print hidden w-56 shrink-0 flex-col justify-between border-r border-black/10 bg-white/70 p-3 backdrop-blur-xl md:flex dark:border-white/10 dark:bg-zinc-800/50">
            <div>
              <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Mode Kerja</div>
              <nav className="space-y-0.5">
                {nav.map((n) => (
                  <button key={n.id} onClick={() => setMode(n.id)} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${mode === n.id ? 'bg-blue-600 text-white shadow-sm' : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10'}`}>
                    {n.icon}{n.label}
                  </button>
                ))}
              </nav>
              <div className="mt-6 flex gap-2 rounded-xl bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-900 dark:text-blue-100">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>Semua proses berjalan langsung di browser tanpa koneksi internet. Data program tetap di perangkat Anda, cocok untuk kerja di lokasi AWS maupun kantor.</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl bg-black/5 px-3 py-2 dark:bg-white/10">
                <span className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">{dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}{dark ? 'Mode Gelap' : 'Mode Terang'}</span>
                <Toggle on={dark} onChange={setDark} />
              </div>
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-between rounded-xl border border-black/10 px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-500/10 dark:border-white/10 dark:text-rose-400"
              >
                <span>Keluar ({authUser})</span>
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </aside>

          {/* Konten */}
          <main className="print-reset flex min-w-0 flex-1 flex-col bg-white/30 lg:min-h-0 dark:bg-transparent">
            {mode !== 'guide' && mode !== 'usb' && (
              <div className="no-print border-b border-black/5 px-3 py-2.5 sm:px-5 sm:py-3 dark:border-white/10">
                <h1 className="text-sm font-semibold text-zinc-900 sm:text-base dark:text-white">Halo Tim</h1>
                <p className="text-xs text-zinc-600 sm:text-sm dark:text-zinc-300">Pilih mode di atas untuk mengganti satu sensor, menyusun program baru, atau membuka panduan pengkabelan.</p>
              </div>
            )}
            <div className="print-reset min-w-0 flex-1 lg:min-h-0 lg:overflow-hidden">
              <div className={mode === 'patch' ? 'print-reset lg:h-full' : 'hidden'}><Mode1 onOpenGuide={openGuide} /></div>
              <div className={mode === 'rebuild' ? 'print-reset lg:h-full' : 'hidden'}><Mode2 onOpenGuide={openGuide} /></div>
              <div className={mode === 'guide' ? 'print-reset lg:h-full' : 'hidden'}><WiringDocViewer page={guidePage} onPageChange={setGuidePage} /></div>
              <div className={mode === 'usb' ? 'print-reset lg:h-full' : 'hidden'}><UsbSerialPanel onOpenGuide={openGuide} /></div>
            </div>
          </main>
        </div>
        <footer className="no-print border-t border-black/5 bg-white/40 px-4 py-1.5 text-right text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-zinc-400">
          Created by Yogas @ 2026
        </footer>
      </div>
    </div>
  );
}
