import { useMemo, useState } from 'react';
import { Check, ChevronDown, ClipboardCopy, Download, Plus, Settings2, Trash2, Cable, Code2, Layers, Building2, Anchor, BookOpen } from 'lucide-react';
import { LOGGERS, LOGGER_LIST, LoggerId } from '../lib/loggers';
import { pinLabel } from '../lib/pins';
import { SensorSpec, calcMO, defaultSpec, isAnalog, outputLabel, validate, applyAction, wiringFor } from '../lib/sensor';
import { RebuildSensor, STATS, STAT_LABEL, Stat, TABLE_DEFS, TableId, allocateSensors, generateProgram } from '../lib/generator';
import { V43B_BY_ID, V43B_PRESETS, V43bPreset } from '../lib/v43bCatalog';
import { copyText, downloadText, safeName } from '../lib/util';
import { Btn, Card, Field, IssueBox, NumInput, Segmented, Select, TextInput, Toggle } from './ui';
import { SensorSpecForm } from './SensorSpecForm';
import { CodeView } from './CodeView';
import { WiringGuide } from './WiringGuide';
import { PinMap } from './PinMap';

type Tab = 'code' | 'wiring';
export type StationType = 'digitalisasi' | 'maritim';

interface CatalogEntry {
  label: string;
  make: () => { spec: SensorSpec; stats: Stat[]; preferredPin?: RebuildSensor['preferredPin'] };
}

function buildCatalog(scope: StationType): Record<string, CatalogEntry> {
  const out: Record<string, CatalogEntry> = {};
  V43B_PRESETS
    .filter((p: V43bPreset) => p.stationScope === 'both' || p.stationScope === scope)
    .forEach((p) => {
      out[p.id] = {
        label: `[${p.category}] ${p.label}`,
        make: () => ({
          spec: defaultSpec({ ...p.spec, presetId: p.id }),
          stats: [...p.defaultStats],
          preferredPin: p.preferredPin,
        }),
      };
    });
  out.custom = {
    label: '[Lainnya] Sensor Kustom',
    make: () => ({
      spec: defaultSpec({ varName: 'Custom1', output: 'se', vPreset: '5000', yMin: 0, yMax: 100, unit: '' }),
      stats: ['Average'],
    }),
  };
  return out;
}

const CATALOG_DIGITAL = buildCatalog('digitalisasi');
const CATALOG_MARITIM = buildCatalog('maritim');

const DEFAULTS_DIGITAL = [
  'gill_opt13_rs232',
  'hmp155_ta',
  'hmp155_rh',
  'ptb330_rs232',
  'splite2',
  'tb4_02',
  'qmt110',
  'thies_073',
  'rmy_03xxx',
  'ch201',
];

const DEFAULTS_MARITIM = [
  'vegapuls_c21',
  'qmt110',
  'gill_opt13_rs232',
  'hmp155_ta',
  'hmp155_rh',
  'ptb330_rs232',
  'splite2',
  'tb4_02',
  'ch201',
];

let uidc = 0;
const mk = (cat: Record<string, CatalogEntry>, k: string): RebuildSensor => {
  const entry = cat[k] ?? cat.custom;
  const c = entry.make();
  const preset = V43B_BY_ID[k];
  return {
    uid: `s${++uidc}`,
    label: preset ? preset.label : entry.label,
    enabled: true,
    ...c,
  };
};

export default function Mode2({ onOpenGuide }: { onOpenGuide?: (page: number) => void }) {
  const [stationType, setStationType] = useState<StationType>('digitalisasi');
  const [name, setName] = useState('AWS_Digitalisasi_01');
  const [loggerId, setLoggerId] = useState<LoggerId>('CR1000X');
  const [scan, setScan] = useState(3);
  const [tables, setTables] = useState<TableId[]>(['1min', '1hr']);
  const [sensors, setSensors] = useState<RebuildSensor[]>(() => DEFAULTS_DIGITAL.map((k) => mk(CATALOG_DIGITAL, k)));
  const [open, setOpen] = useState<string | null>(null);
  const [addKey, setAddKey] = useState('campbell109');
  const [tab, setTab] = useState<Tab>('code');
  const [copied, setCopied] = useState(false);

  const activeCatalog = stationType === 'digitalisasi' ? CATALOG_DIGITAL : CATALOG_MARITIM;

  const handleStationTypeChange = (type: StationType) => {
    setStationType(type);
    if (type === 'digitalisasi') {
      setName('AWS_Digitalisasi_01');
      setSensors(DEFAULTS_DIGITAL.map((k) => mk(CATALOG_DIGITAL, k)));
      setAddKey('campbell109');
    } else {
      setName('AWS_Maritim_01');
      setSensors(DEFAULTS_MARITIM.map((k) => mk(CATALOG_MARITIM, k)));
      setAddKey('cs475_sdi');
    }
  };

  const logger = LOGGERS[loggerId];
  const cfg = { name, logger: loggerId, scan, tables };
  const gen = useMemo(() => generateProgram(cfg, sensors), [name, loggerId, scan, tables, sensors]); // eslint-disable-line react-hooks/exhaustive-deps
  const alloc = useMemo(() => allocateSensors(loggerId, sensors), [loggerId, sensors]);
  const active = sensors.filter((s) => s.enabled);

  const patch = (uid: string, p: Partial<RebuildSensor>) => setSensors((a) => a.map((s) => (s.uid === uid ? { ...s, ...p } : s)));
  const issuesFor = (s: RebuildSensor) => {
    const i = validate(s.spec, logger);
    if (active.some((o) => o.uid !== s.uid && o.spec.varName.toLowerCase() === s.spec.varName.toLowerCase()))
      i.push({ level: 'error', msg: `Nama variabel ${s.spec.varName} sudah dipakai sensor lain. Gunakan nama yang berbeda.` });
    if (alloc.out[s.uid] === null) i.push({ level: 'error', msg: `Pin ${logger.label} untuk tipe sinyal ini sudah penuh.` });
    return i;
  };
  const allIssues = active.flatMap(issuesFor);
  const blocked = allIssues.length > 0 || active.length === 0;
  const ext = logger.ext;
  const outName = `${safeName(name)}${ext}`;

  const pinTable = active.map((s) => {
    const a = alloc.out[s.uid];
    return { pin: a ? pinLabel(logger, a.kind, a.n) : '—', who: `${s.label} (${s.spec.varName})` };
  });
  const wiring = active.filter((s) => alloc.out[s.uid]).map((s) => {
    const a = alloc.out[s.uid]!;
    return wiringFor(s.spec, logger, a.n, `${s.label} (${s.spec.varName}) → ${pinLabel(logger, a.kind, a.n)}`);
  });
  const owners = new Map<string, string>();
  alloc.owners.forEach((uid, r) => owners.set(r, sensors.find((s) => s.uid === uid)?.spec.varName ?? ''));

  const doCopy = async () => { if (await copyText(gen.code)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } };
  const toggleTable = (id: TableId) => setTables((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const toggleStat = (s: RebuildSensor, st: Stat) => patch(s.uid, { stats: s.stats.includes(st) ? s.stats.filter((x) => x !== st) : [...s.stats, st] });

  return (
    <div className="flex flex-col lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[minmax(380px,0.9fr)_minmax(0,1.1fr)]">
      <div className="no-print min-w-0 space-y-4 border-black/5 p-3 sm:p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r dark:border-white/10">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Resistem Semua Sensor</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">Susun program CRBasic dari awal sesuai standar Panduan Pengkabelan untuk instalasi baru atau peremajaan stasiun.</p>
        </div>

        <Card title="Pilih Kategori Stasiun AWS" icon={<Layers className="h-4 w-4 text-blue-500" />}>
          <Segmented<StationType>
            value={stationType}
            onChange={handleStationTypeChange}
            options={[
              { value: 'digitalisasi', label: 'AWS Digitalisasi', icon: <Building2 className="h-3.5 w-3.5" /> },
              { value: 'maritim', label: 'AWS Maritim', icon: <Anchor className="h-3.5 w-3.5" /> },
            ]}
          />
          <p className="mt-2 text-xs text-zinc-500">
            {stationType === 'digitalisasi'
              ? 'Paket standar: Gill WindSonic (ComC3), HMP155 (DIFF1/2), PTB330 (ComC5), SP Lite 2 (DIFF3), TB4 (P1), QMT110 (DIFF5), Thies 073 (SE7), RMY 03XXX (P2), dan CH201 (C7).'
              : 'Paket maritim: VEGAPULS C21 (RG1), Vaisala QMT110 (DIFF5), Gill WindSonic (ComC3), HMP155 (DIFF1/2), PTB330 (ComC5), SP Lite 2 (DIFF3), TB4 (P1), dan CH201 (C7).'}
          </p>
        </Card>

        <Card title="1. Stasiun & Datalogger" icon={<Settings2 className="h-4 w-4 text-blue-500" />}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nama Stasiun" className="sm:col-span-2"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Seri Datalogger"><Select value={loggerId} onChange={setLoggerId} options={LOGGER_LIST.map((l) => ({ value: l.id, label: `${l.label} (${l.ext})` }))} /></Field>
            <Field label="Scan Rate"><NumInput value={scan} onChange={(n) => setScan(Math.max(1, Math.round(n)))} suffix="detik" /></Field>
          </div>
          <div className="mt-3">
            <div className="mb-1 text-xs font-medium text-zinc-500">Interval DataTable</div>
            <div className="flex flex-wrap gap-2">
              {TABLE_DEFS.map((t) => (
                <button key={t.id} onClick={() => toggleTable(t.id)} className={`rounded-lg px-3 py-1 text-[13px] font-medium ring-1 transition ${tables.includes(t.id) ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white/70 ring-black/10 dark:bg-white/5 dark:ring-white/10'}`}>{t.label}</button>
              ))}
            </div>
          </div>
        </Card>

        <Card title={`2. Rakitan Sensor (${active.length} aktif)`} icon={<Layers className="h-4 w-4 text-blue-500" />}>
          <div className="space-y-2">
            {sensors.map((s) => {
              const a = alloc.out[s.uid];
              const iss = s.enabled ? issuesFor(s) : [];
              const isOpen = open === s.uid;
              const c = isAnalog(s.spec.output) ? calcMO(s.spec) : null;
              const preset = s.spec.presetId ? V43B_BY_ID[s.spec.presetId] : undefined;
              return (
                <div key={s.uid} className={`rounded-xl border transition ${iss.length ? 'border-amber-400/60' : 'border-black/10 dark:border-white/10'} ${s.enabled ? 'bg-white/60 dark:bg-white/5' : 'opacity-60'}`}>
                  <div className="flex items-center gap-3 p-3">
                    <Toggle on={s.enabled} onChange={(enabled) => patch(s.uid, { enabled })} />
                    <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(isOpen ? null : s.uid)}>
                      <div className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{s.label} <span className="font-mono text-xs font-normal text-zinc-500">{s.spec.varName}</span></div>
                      <div className="truncate text-xs text-zinc-500">{outputLabel(s.spec)}{s.enabled && a ? ` · ${pinLabel(logger, a.kind, a.n)}` : ''}{c && !(s.spec.output === 'ma' && s.spec.maMode === 'rg') ? ` · Mult ${+c.mult.toFixed(6)}` : ''}</div>
                    </button>
                    {preset?.pdfPage && onOpenGuide && (
                      <button
                        onClick={() => onOpenGuide(preset.pdfPage!)}
                        title={`Lihat di Panduan Pengkabelan (Halaman ${preset.pdfPage})`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 hover:bg-blue-500/20 dark:text-sky-300"
                      >
                        <BookOpen className="h-3 w-3" />Hal. {preset.pdfPage}
                      </button>
                    )}
                    <button onClick={() => setSensors((x) => x.filter((o) => o.uid !== s.uid))} className="text-zinc-400 transition hover:text-rose-500" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                    <button onClick={() => setOpen(isOpen ? null : s.uid)}><ChevronDown className={`h-4 w-4 text-zinc-400 transition ${isOpen ? 'rotate-180' : ''}`} /></button>
                  </div>
                  {!isOpen && iss.map((i, k) => <div key={k} className="px-3 pb-3"><IssueBox issue={i} onAction={(id) => patch(s.uid, { spec: applyAction(s.spec, id) })} /></div>)}
                  {isOpen && (
                    <div className="space-y-3 border-t border-black/5 p-3 dark:border-white/10">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field label="Nama sensor"><TextInput value={s.label} onChange={(e) => patch(s.uid, { label: e.target.value })} /></Field>
                        <Field label="Nama variabel"><TextInput className="font-mono" value={s.spec.varName} onChange={(e) => patch(s.uid, { spec: { ...s.spec, varName: e.target.value } })} /></Field>
                      </div>
                      <SensorSpecForm
                        spec={s.spec}
                        logger={logger}
                        onOpenGuide={onOpenGuide}
                        onChange={(spec) => {
                          const p = spec.presetId ? V43B_BY_ID[spec.presetId] : undefined;
                          patch(s.uid, {
                            spec,
                            label: p ? p.label : s.label,
                            preferredPin: p ? p.preferredPin : undefined,
                          });
                        }}
                      />
                      {!validate(s.spec, logger).some((i) => i.msg.startsWith('Nama variabel')) ? null : <IssueBox issue={validate(s.spec, logger).find((i) => i.msg.startsWith('Nama variabel'))!} />}
                      <div>
                        <div className="mb-1 text-xs font-medium text-zinc-500">Disimpan di DataTable sebagai</div>
                        <div className="flex flex-wrap gap-1.5">
                          {STATS.map((st) => (
                            <button key={st} onClick={() => toggleStat(s, st)} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 transition ${s.stats.includes(st) ? 'bg-emerald-500 text-white ring-emerald-500' : 'bg-white/70 ring-black/10 dark:bg-white/5 dark:ring-white/10'}`}>{STAT_LABEL[st]}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex min-w-0 gap-2">
            <div className="min-w-0 flex-1"><Select value={addKey} onChange={setAddKey} options={Object.entries(activeCatalog).map(([k, v]) => ({ value: k, label: v.label }))} /></div>
            <Btn icon={<Plus className="h-4 w-4" />} onClick={() => { const s = mk(activeCatalog, addKey); setSensors((x) => [...x, s]); setOpen(s.uid); }}>Tambah</Btn>
          </div>
        </Card>

        <Card title="Peta Pin Hasil Alokasi Otomatis">
          <PinMap logger={logger} owners={owners} />
        </Card>
      </div>

      <div className="print-reset flex min-w-0 flex-col border-t border-black/10 p-3 sm:p-5 lg:min-h-0 lg:border-t-0 dark:border-white/10">
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <Segmented<Tab> className="w-full sm:w-auto" value={tab} onChange={setTab} options={[
            { value: 'code', label: 'Kode Baru', icon: <Code2 className="h-3.5 w-3.5" /> },
            { value: 'wiring', label: 'Panduan Kabel', icon: <Cable className="h-3.5 w-3.5" /> },
          ]} />
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            <Btn icon={copied ? <Check className="h-4 w-4 text-emerald-500" /> : <ClipboardCopy className="h-4 w-4" />} disabled={blocked} onClick={doCopy}>{copied ? 'Tersalin' : 'Salin Kode'}</Btn>
            <Btn variant="primary" icon={<Download className="h-4 w-4" />} disabled={blocked} onClick={() => downloadText(outName, gen.code)} title={outName}>Unduh {ext}</Btn>
          </div>
        </div>
        <div className="print-reset min-w-0 flex-1 space-y-3 lg:min-h-0 lg:overflow-y-auto">
          {blocked && <div className="no-print"><IssueBox issue={{ level: 'warn', msg: active.length === 0 ? 'Aktifkan atau tambahkan minimal satu sensor.' : `Masih ada ${allIssues.length} peringatan pada daftar sensor (ditandai kuning/merah) yang perlu diperbaiki sebelum berkas diunduh.` }} /></div>}
          {tab === 'code' ? <CodeView text={gen.code} /> : (
            <WiringGuide mode="rebuild" loggerLabel={logger.label} ext={ext} items={wiring} pinTable={pinTable} onOpenGuide={onOpenGuide} />
          )}
        </div>
      </div>
    </div>
  );
}
