import { useMemo, useRef, useState } from 'react';
import { ArrowRightLeft, Check, ClipboardCopy, Download, FileCode2, FileUp, MapPin, Sparkles, Wand2, Cable, GitCompare, Code2, Cpu } from 'lucide-react';
import { LOGGERS, LOGGER_LIST, LoggerId, detectLogger } from '../lib/loggers';
import { SAMPLE_FILENAME, SAMPLE_PROGRAM } from '../lib/sample';
import { PALEMBANG_FILENAME, PALEMBANG_CH201_PROGRAM } from '../lib/sample_ch201';
import { SERANG_FILENAME, SERANG_MARITIM_PROGRAM } from '../lib/sample_maritim';
import { ParsedSensor, buildOwners, findUnits, parseSensors, patchProgram } from '../lib/parser';
import { findFree, freeList, isFree, pinLabel, resources } from '../lib/pins';
import { SensorSpec, Output, defaultSpec, instruction, kindOf, tagBottom, tagTop, validate, wiringFor, outputLabel } from '../lib/sensor';
import { diffLines } from '../lib/diff';
import { copyText, downloadText, safeName, todayStr, ascii } from '../lib/util';
import { Btn, Card, Field, IssueBox, Segmented, Select } from './ui';
import { SensorSpecForm } from './SensorSpecForm';
import { PinMap } from './PinMap';
import { CodeView, DiffView } from './CodeView';
import { WiringGuide } from './WiringGuide';

type Tab = 'code' | 'diff' | 'wiring';
const KIND_NAME = { se: 'analog (SE)', diff: 'analog (Diff)', pulse: 'pulse', sdi: 'digital SDI-12', rg: 'arus RG (Current)', com: 'serial (COM)' } as const;

export default function Mode1({ onOpenGuide }: { onOpenGuide?: (page: number) => void }) {
  const [code, setCode] = useState('');
  const [fileName, setFileName] = useState('');
  const [loggerId, setLoggerId] = useState<LoggerId>('CR1000');
  const [autoDetected, setAutoDetected] = useState<LoggerId | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [spec, setSpec] = useState<SensorSpec>(defaultSpec());
  const [pinOverride, setPinOverride] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('code');
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const logger = LOGGERS[loggerId];
  const sensors = useMemo(() => parseSensors(code, logger), [code, logger]);
  const units = useMemo(() => findUnits(code), [code]);
  const owners = useMemo(() => buildOwners(sensors), [sensors]);
  const sel = sensors.find((s) => s.id === selId) ?? null;

  const load = (text: string, name: string) => {
    setCode(text);
    setFileName(name);
    const d = detectLogger(text, name);
    setAutoDetected(d);
    if (d) setLoggerId(d);
    setSelId(null);
    setTab('code');
  };
  const onFile = async (f?: File) => { if (f) load(await f.text(), f.name); };

  const choose = (s: ParsedSensor) => {
    setSelId(s.id);
    const u = units[s.varName] ?? '';

    // Kenali & pertahankan konfigurasi sensor asli dari program operasional BMKG
    if (s.instr === 'CurrentSE' || s.kind === 'rg' || s.raw.includes('RG')) {
      const mult = Number(s.args[7]) || 1;
      const offset = Number(s.args[8]) || 0;
      const targetPin = (s.startPin ?? 1) as 1 | 2;
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'ma',
        maMode: 'rg',
        rgPin: targetPin,
        pMult: mult,
        pOffset: offset,
        yMin: 0,
        yMax: 15,
        unit: u || 'm',
      }));
      setPinOverride(targetPin);
    } else if (s.instr === 'SDI12Recorder') {
      const addr = (s.args[2] || '0').replace(/"/g, '');
      const cmd = (s.args[3] || 'MC!').replace(/"/g, '');
      const mult = Number(s.args[4]) || 1;
      const offset = Number(s.args[5]) || 0;
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'sdi12',
        sdiAddr: addr,
        sdiCmd: cmd,
        sdiMult: mult,
        sdiOffset: offset,
        unit: u,
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else if (s.instr === 'PulseCount') {
      const cfg = Number(s.args[3]);
      const ptype = cfg === 2 ? 'tipping' : cfg === 5 ? 'lowlevel' : 'anemo';
      const mult = Number(s.args[5]) || 1;
      const offset = Number(s.args[6]) || 0;
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'pulse',
        pulseType: ptype,
        pMult: mult,
        pOffset: offset,
        unit: u,
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else if (s.instr === 'BrHalf4W') {
      const vx = (s.args[5] as 'Vx1' | 'Vx2' | 'Vx3' | 'Vx4') || 'Vx1';
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'prt4w',
        vxChan: ['Vx1', 'Vx2', 'Vx3', 'Vx4'].includes(vx) ? vx : 'Vx1',
        unit: u || 'Deg C',
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else if (s.instr === 'Therm109') {
      const vx = (s.args[3] as 'Vx1' | 'Vx2' | 'Vx3' | 'Vx4') || 'Vx1';
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'therm109',
        vxChan: ['Vx1', 'Vx2', 'Vx3', 'Vx4'].includes(vx) ? vx : 'Vx1',
        unit: u || 'Deg C',
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else if (s.instr === 'SerialInRecord') {
      const portTxt = (s.args[0] || '').toUpperCase();
      const proto = portTxt.includes('PTB') ? 'ptb330_rs232' : portTxt.includes('GILL') ? 'gill_rs232' : s.varName.toUpperCase().includes('RM') ? 'rmy86000_rs485' : 'custom_serial';
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'serial',
        serialProto: proto,
        serialBaud: 9600,
        unit: u,
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else if (s.instr === 'VoltDiff') {
      const mult = Number(s.args[7]) || 1;
      const offset = Number(s.args[8]) || 0;
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'diff',
        xMin: 0,
        xMax: 5000,
        pMult: mult,
        pOffset: offset,
        unit: u,
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    } else {
      const mult = Number(s.args[7]) || 1;
      const offset = Number(s.args[8]) || 0;
      setSpec(defaultSpec({
        varName: s.varName,
        output: 'se',
        vPreset: '5000',
        pMult: mult,
        pOffset: offset,
        unit: u,
      }));
      if (s.startPin != null) setPinOverride(s.startPin);
      else setPinOverride(null);
    }
    setTab('code');
  };
  const updateSpec = (n: SensorSpec) => {
    if (kindOf(n) !== kindOf(spec)) setPinOverride(null);
    setSpec(n);
  };

  // --- Resolusi pin cerdas ---
  const occ = useMemo(() => {
    const o = new Set(owners.keys());
    sel?.resources.forEach((r) => o.delete(r)); // pin lama sensor yang diganti boleh dipakai lagi
    return o;
  }, [owners, sel]);
  const newKind = kindOf(spec);
  const sameKind = !!sel && sel.kind === newKind;
  const defaultPin = sel
    ? sameKind && sel.startPin != null && isFree(logger, newKind, sel.startPin, occ) ? sel.startPin : findFree(logger, newKind, occ)
    : null;
  const pin = pinOverride ?? defaultPin;
  const pinOptions = freeList(logger, newKind, occ);
  const pinOk = pin != null && isFree(logger, newKind, pin, occ);

  const issues = validate(spec, logger);
  const multiRep = !!sel && sel.reps > 1;
  const canApply = !!sel && pinOk && issues.length === 0 && !multiRep;

  const result = useMemo(() => {
    if (!sel || !canApply || pin == null) return null;
    const today = todayStr();
    const lines = [tagTop(spec, 'Diganti', today), ascii(instruction(spec, logger, pin)), tagBottom(spec)];
    const patched = patchProgram(code, sel, lines);
    return { patched, rows: diffLines(code, patched) };
  }, [sel, canApply, pin, spec, logger, code]);

  const out = result?.patched ?? '';
  const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : 'Program_AWS';
  const outName = `${safeName(baseName)}_AWS-Companion${logger.ext}`;
  const stat = result ? { add: result.rows.filter((r) => r.type === 'add').length, del: result.rows.filter((r) => r.type === 'del').length } : null;

  const doCopy = async () => { if (await copyText(out)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } };

  return (
    <div className="flex flex-col lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[minmax(380px,0.9fr)_minmax(0,1.1fr)]">
      {/* ===== KIRI: input ===== */}
      <div className="no-print min-w-0 space-y-4 border-black/5 p-3 sm:p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r dark:border-white/10">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Ganti 1 Sensor</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">Ganti satu baris sensor tanpa mengubah DataTable, interval simpan, atau rumus lain yang sudah ada di program.</p>
        </div>

        <Card title="1. Program Eksisting" icon={<FileCode2 className="h-4 w-4 text-blue-500" />}>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
            onClick={() => fileRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${drag ? 'border-blue-500 bg-blue-500/10' : 'border-black/15 hover:border-blue-400 dark:border-white/15'}`}
          >
            <FileUp className="h-6 w-6 text-blue-500" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{fileName || 'Tarik berkas program ke sini atau klik untuk memilih'}</p>
            <p className="text-xs text-zinc-500">.CR1 .CR1X .CR300 .CR8 .CR6 atau .txt</p>
            <input ref={fileRef} type="file" hidden accept=".cr1,.cr1x,.cr300,.cr8,.cr6,.txt,.crb" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          <textarea
            value={code}
            onChange={(e) => { setCode(e.target.value); setAutoDetected(detectLogger(e.target.value, fileName)); setSelId(null); }}
            placeholder="Atau tempel kode CRBasic langsung di sini"
            spellCheck={false}
            className="input-base mt-3 h-32 resize-y font-mono text-xs"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Btn variant="primary" icon={<Sparkles className="h-4 w-4" />} onClick={() => load(SAMPLE_PROGRAM, SAMPLE_FILENAME)}>Contoh Dasar (.CR1)</Btn>
            <Btn icon={<Sparkles className="h-4 w-4 text-amber-500" />} onClick={() => load(PALEMBANG_CH201_PROGRAM, 'AWS_Digitalisasi_Contoh.CR1X')}>Contoh AWS Digitalisasi</Btn>
            <Btn icon={<Sparkles className="h-4 w-4 text-cyan-500" />} onClick={() => load(SERANG_MARITIM_PROGRAM, 'AWS_Maritim_Contoh.CR1X')}>Contoh AWS Maritim</Btn>
          </div>
          <Field label="Seri datalogger" className="mt-3" hint={autoDetected ? `Terdeteksi: ${LOGGERS[autoDetected].label}. Ubah jika seri logger berbeda.` : 'Seri logger belum terdeteksi dari kode. Pilih secara manual.'}>
            <Select value={loggerId} onChange={(v) => { setLoggerId(v); setSelId(null); }} options={LOGGER_LIST.map((l) => ({ value: l.id, label: `${l.label} (${l.ext})` }))} />
          </Field>
        </Card>

        {!code.trim() ? (
          <Card><p className="py-4 text-center text-sm text-zinc-500">Belum ada program yang dimuat. Unggah berkas program, tempel kodenya, atau pilih salah satu contoh di atas.</p></Card>
        ) : (
          <>
            <Card title={`2. Sensor Terdeteksi (${sensors.length})`} icon={<Cpu className="h-4 w-4 text-blue-500" />}>
              {sensors.length === 0 ? (
                <p className="text-sm text-zinc-500">Instruksi sensor (VoltSE, VoltDiff, PulseCount, SDI12Recorder, BrHalf, CurrentSE, BrHalf4W) belum ditemukan. Periksa kembali isi program.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {sensors.map((s) => (
                    <button key={s.id} onClick={() => choose(s)} className={`rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md ${sel?.id === s.id ? 'border-blue-500 bg-blue-500/10 ring-2 ring-blue-500/30' : 'border-black/10 bg-white/60 dark:border-white/10 dark:bg-white/5'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-sm font-semibold text-zinc-900 dark:text-white">{s.varName}</span>
                        <span className="rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-200">{s.startPin != null ? pinLabel(logger, s.kind, s.startPin) : '?'}{s.reps > 1 ? ` +${s.reps - 1}` : ''}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-500">{s.instr} · baris {s.lineStart + 1}</div>
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-zinc-500">Pilih kartu sensor yang ingin diganti.</p>
            </Card>

            <Card title="Status Terminal Pin" icon={<MapPin className="h-4 w-4 text-blue-500" />}>
              <PinMap logger={logger} owners={owners} oldRes={sel ? new Set(sel.resources) : undefined} newRes={canApply && pin != null ? new Set(resources(logger, newKind, pin)) : undefined} />
            </Card>

            {sel && (
              <Card title={`3. Pengaturan Sensor Pengganti (${sel.varName})`} icon={<Wand2 className="h-4 w-4 text-blue-500" />}>
                {sel.kind === 'rg' && (
                  <div className="mb-3 rounded-lg border border-blue-500/20 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-400/20 dark:bg-blue-950/40 dark:text-blue-200">
                    <p className="font-semibold flex items-center gap-1.5">Sensor Water Level Arus (Pin RG1)</p>
                    <p className="mt-1">Sensor ini memakai terminal arus <b>RG1</b> dengan instruksi <code>CurrentSE</code>. Pin RG1 dipertahankan agar sesuai dengan pengkabelan AWS Maritim.</p>
                  </div>
                )}
                {multiRep && <div className="mb-3"><IssueBox issue={{ level: 'error', msg: `Instruksi ${sel.instr} membaca ${sel.reps} kanal sekaligus (Reps > 1), sehingga tidak bisa diganti otomatis. Pisahkan dahulu menjadi satu baris per sensor.` }} /></div>}
                <SensorSpecForm spec={spec} onChange={updateSpec} logger={logger} onOpenGuide={onOpenGuide} preserveVarName />
                <div className="mt-4 rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <div className="mb-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">Pin untuk sensor baru</div>
                  <p className="mb-2 text-xs text-zinc-500">
                    {sameKind
                      ? `Tipe sinyal sama (${KIND_NAME[sel.kind]}), nomor pin lama dipertahankan agar kabel tidak perlu dipindah.`
                      : `Tipe sinyal berubah (${KIND_NAME[sel.kind]} → ${KIND_NAME[newKind]}). Dipilihkan pin kosong pertama yang belum terpakai.`}
                  </p>
                  {pinOptions.length === 0 ? (
                    <IssueBox issue={{ level: 'error', msg: `Tidak ada pin kosong tersisa untuk tipe sinyal ini pada ${logger.label}.` }} />
                  ) : (
                    <Select value={pin ?? pinOptions[0]} onChange={(n) => setPinOverride(Number(n))} options={pinOptions.map((n) => ({ value: n, label: `${pinLabel(logger, newKind, n)}${n === defaultPin ? '  (disarankan)' : ''}` }))} />
                  )}
                </div>
              </Card>
            )}
          </>
        )}
      </div>

      {/* ===== KANAN: hasil ===== */}
      <div className="print-reset flex min-w-0 flex-col border-t border-black/10 p-3 sm:p-5 lg:min-h-0 lg:border-t-0 dark:border-white/10">
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <Segmented<Tab> className="w-full sm:w-auto" value={tab} onChange={setTab} options={[
            { value: 'code', label: 'Kode Baru', icon: <Code2 className="h-3.5 w-3.5" /> },
            { value: 'diff', label: 'Diff', icon: <GitCompare className="h-3.5 w-3.5" /> },
            { value: 'wiring', label: 'Panduan Kabel', icon: <Cable className="h-3.5 w-3.5" /> },
          ]} />
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            <Btn icon={copied ? <Check className="h-4 w-4 text-emerald-500" /> : <ClipboardCopy className="h-4 w-4" />} disabled={!result} onClick={doCopy}>{copied ? 'Tersalin' : 'Salin Kode'}</Btn>
            <Btn variant="primary" icon={<Download className="h-4 w-4" />} disabled={!result} onClick={() => downloadText(outName, out)} title={outName}>Unduh {logger.ext}</Btn>
          </div>
        </div>

        <div className="print-reset min-w-0 flex-1 lg:min-h-0 lg:overflow-y-auto">
          {!result ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center text-sm text-zinc-500 lg:h-full">
              <ArrowRightLeft className="h-10 w-10 opacity-40" />
              <p className="max-w-xs">{!sel ? 'Pilih salah satu sensor di panel kiri untuk melihat hasil programnya.' : issues.length || multiRep || !pinOk ? 'Perbaiki peringatan pada pengaturan di panel kiri sebelum membuat kode.' : ''}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {tab === 'code' && <>
                <div className="no-print rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-800 sm:text-sm dark:text-emerald-200">Hanya baris <b>{sel!.varName}</b> yang diperbarui. DataTable, PreserveVariables, dan rumus lain tetap utuh; baris baru ditandai warna hijau.</div>
                <CodeView text={out} targetLine={sel ? sel.lineStart + 1 : null} />
              </>}
              {tab === 'diff' && <>
                <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-zinc-600 dark:text-zinc-300"><b className="text-rose-500">−{stat!.del}</b> baris dihapus · <b className="text-emerald-500">+{stat!.add}</b> baris ditambah · baris lainnya tidak berubah.</span>
                  <Btn variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Ringkas' : 'Tampilkan semua'}</Btn>
                </div>
                <DiffView rows={result.rows} showAll={showAll} />
              </>}
              {tab === 'wiring' && (
                <WiringGuide
                  mode="patch" loggerLabel={logger.label} ext={logger.ext}
                  onOpenGuide={onOpenGuide}
                  items={[wiringFor(spec, logger, pin!, `${sel!.varName} – ${outputLabel(spec)} → ${pinLabel(logger, newKind, pin!)}`)]}
                  extraSteps={sel!.startPin != null ? [`Matikan catu daya logger atau sensor terlebih dahulu, lalu lepas kabel sensor lama dari terminal ${pinLabel(logger, sel!.kind, sel!.startPin)}.`] : undefined}
                />
              )}
              {tab !== 'wiring' && <Btn className="no-print" icon={<Check className="h-4 w-4" />} onClick={() => { setCode(out); setSelId(null); }}>Terapkan &amp; lanjut ganti sensor lain</Btn>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
