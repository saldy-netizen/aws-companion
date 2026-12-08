import type { LoggerSpec, PinKind } from '../lib/loggers';
import { isFree, pinCount, pinLabel, resources } from '../lib/pins';

interface Props {
  logger: LoggerSpec;
  owners: Map<string, string>;
  oldRes?: Set<string>;
  newRes?: Set<string>;
}

function Chip({ label, who, state }: { label: string; who: string; state: 'free' | 'used' | 'old' | 'new' }) {
  const cls = {
    free: 'bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300',
    used: 'bg-zinc-500/15 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
    old: 'bg-blue-500/20 text-blue-700 ring-blue-500/60 dark:text-blue-200',
    new: 'bg-indigo-500/15 text-indigo-700 ring-2 ring-indigo-500 ring-dashed dark:text-indigo-200',
  }[state];
  return (
    <div title={who || 'Kosong'} className={`min-w-[64px] rounded-lg px-2 py-1 text-center ring-1 transition ${cls}`}>
      <div className="text-[11px] font-bold">{label}</div>
      <div className="max-w-[84px] truncate text-[10px] opacity-80">{state === 'new' ? 'baru' : who || 'Kosong'}</div>
    </div>
  );
}

export function PinMap({ logger, owners, oldRes, newRes }: Props) {
  const groups: { title: string; kind: PinKind; note?: string }[] = [
    { title: 'Single-Ended', kind: 'se', note: logger.family === 'universal' ? 'terminal universal (U)' : undefined },
    { title: 'Differential', kind: 'diff', note: 'berbagi terminal dengan SE' },
    ...(logger.family === 'universal' ? [] : [{ title: 'Pulse', kind: 'pulse' as PinKind }]),
    {
      title: 'Control / SDI-12 / Serial COM',
      kind: 'sdi' as PinKind,
      note: logger.id === 'CR1000X' ? 'SDI-12: C1, C3, C5, C7 · RS-485/422: C5–C8' : undefined,
    },
    ...(logger.rg && logger.rg > 0 ? [{ title: 'Current Loop / RG', kind: 'rg' as PinKind, note: 'terminal arus khusus (Thies 040 / VEGAPULS)' }] : []),
  ];
  const occ = new Set(owners.keys());
  const csUsed = owners.has('CS_IO') || !!newRes?.has('CS_IO') || !!oldRes?.has('CS_IO');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-[11px] text-zinc-500">
        <Legend c="bg-emerald-500" t="Kosong" /><Legend c="bg-zinc-500" t="Terpakai" /><Legend c="bg-blue-500" t="Sensor yang diganti" /><Legend c="bg-indigo-500" t="Pin baru" />
      </div>
      {groups.map((g) => (
        <div key={g.kind}>
          <div className="mb-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">{g.title} {g.note && <span className="font-normal text-zinc-400">– {g.note}</span>}</div>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: pinCount(logger, g.kind) }, (_, i) => i + 1).map((n) => {
              const res = resources(logger, g.kind, n);
              const who = [...new Set(res.map((r) => owners.get(r)).filter(Boolean) as string[])].join(' + ');
              const isNew = !!newRes && res.some((r) => newRes.has(r));
              const isOld = !!oldRes && res.some((r) => oldRes.has(r));
              const state = isNew ? 'new' : isOld ? 'old' : isFree(logger, g.kind, n, occ) ? 'free' : 'used';
              return <Chip key={n} label={pinLabel(logger, g.kind, n)} who={who} state={state} />;
            })}
            {g.kind === 'sdi' && csUsed && (
              <Chip
                label="CS I/O"
                who={owners.get('CS_IO') ?? 'ComME'}
                state={newRes?.has('CS_IO') ? 'new' : oldRes?.has('CS_IO') ? 'old' : 'used'}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

const Legend = ({ c, t }: { c: string; t: string }) => (
  <span className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${c}`} />{t}</span>
);
