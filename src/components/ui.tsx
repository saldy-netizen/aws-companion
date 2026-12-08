import { ReactNode, useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, CircleAlert } from 'lucide-react';
import type { Issue } from '../lib/sensor';

export function Segmented<T extends string>({ value, options, onChange, className = '' }: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={`relative grid min-w-0 rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/10 ${className}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <div
        className="absolute bottom-0.5 left-0.5 top-0.5 rounded-md bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-300 ease-out dark:bg-zinc-600 dark:ring-white/10"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative z-10 flex min-w-0 items-center justify-center gap-1 px-1.5 py-1.5 text-center text-[11px] font-medium leading-tight transition-colors sm:gap-1.5 sm:px-3 sm:py-1 sm:text-[13px] ${
            o.value === value ? 'text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          {o.icon && <span className="shrink-0">{o.icon}</span>}
          <span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Card({ title, icon, children, className = '', right }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`min-w-0 rounded-xl border border-black/[0.07] bg-white/70 p-3 shadow-sm sm:p-4 dark:border-white/10 dark:bg-white/[0.04] ${className}`}>
      {title && (
        <header className="mb-3 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
          {icon}
          <span className="min-w-0 flex-1">{title}</span>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({ label, children, hint, className = '' }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span>}
    </label>
  );
}

export function NumInput({ value, onChange, suffix }: { value: number; onChange: (n: number) => void; suffix?: string }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => {
    if (parseFloat(txt.replace(',', '.')) !== value) setTxt(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="relative">
      <input
        className="input-base"
        inputMode="decimal"
        value={txt}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = parseFloat(e.target.value.replace(',', '.'));
          if (!isNaN(n)) onChange(n);
        }}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">{suffix}</span>}
    </div>
  );
}

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`input-base ${p.className ?? ''}`} />;
}

export function Select<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="relative min-w-0">
      <select
        className="input-base min-w-0 max-w-full appearance-none truncate bg-no-repeat pr-8"
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value)!;
          onChange(o.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)} className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">{o.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
    </div>
  );
}

export function Btn({ children, onClick, variant = 'default', disabled, icon, title, className = '' }: {
  children?: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'ghost'; disabled?: boolean; icon?: ReactNode; title?: string; className?: string;
}) {
  const v = {
    default: 'bg-white text-zinc-800 ring-1 ring-black/10 hover:bg-zinc-50 dark:bg-white/10 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-white/15',
    primary: 'bg-blue-600 text-white shadow-sm hover:bg-blue-500',
    ghost: 'text-zinc-600 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10',
  }[variant];
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-[13px] ${v} ${className}`}
    >
      {icon}
      {children}
    </button>
  );
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (b: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
    </button>
  );
}

export function IssueBox({ issue, onAction }: { issue: Issue; onAction?: (id: 'shunt100' | 'divider2') => void }) {
  const warn = issue.level === 'warn';
  return (
    <div className={`flex gap-3 rounded-xl border p-3 text-[13px] leading-relaxed ${warn
      ? 'border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100'
      : 'border-rose-300/60 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-100'}`}>
      {warn ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="flex-1">
        <p>{issue.msg}</p>
        {issue.action && onAction && (
          <button onClick={() => onAction(issue.action!.id)} className="mt-2 rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-400 active:scale-95">
            {issue.action.label}
          </button>
        )}
      </div>
    </div>
  );
}

export function TrafficLights() {
  return (
    <div className="group flex gap-2">
      <span className="h-3 w-3 rounded-full bg-[#ff5f57] ring-1 ring-black/10" />
      <span className="h-3 w-3 rounded-full bg-[#febc2e] ring-1 ring-black/10" />
      <span className="h-3 w-3 rounded-full bg-[#28c840] ring-1 ring-black/10" />
    </div>
  );
}
