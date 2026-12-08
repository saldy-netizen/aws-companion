import { BookOpen, Calculator } from 'lucide-react';
import type { LoggerSpec } from '../lib/loggers';
import { pickRange } from '../lib/loggers';
import {
  Output,
  OUTPUT_LABEL,
  PulseType,
  SensorSpec,
  SERIAL_PROTO_LABEL,
  SerialProtocol,
  applyAction,
  calcMO,
  defaultSpec,
  isAnalog,
  validate,
} from '../lib/sensor';
import { V43B_BY_ID, V43B_PRESETS } from '../lib/v43bCatalog';
import { fmt } from '../lib/util';
import { Card, Field, IssueBox, NumInput, Select, TextInput } from './ui';

const OUTPUTS: Output[] = ['se', 'diff', 'ma', 'prt4w', 'therm109', 'pulse', 'sdi12', 'serial'];
const VX_CHANS: ('Vx1' | 'Vx2' | 'Vx3' | 'Vx4')[] = ['Vx1', 'Vx2', 'Vx3', 'Vx4'];
const SERIAL_PROTOS = Object.keys(SERIAL_PROTO_LABEL) as SerialProtocol[];

export function FormulaCard({ spec, logger }: { spec: SensorSpec; logger: LoggerSpec }) {
  const c = calcMO(spec);
  const src =
    spec.output === 'ma'
      ? spec.maMode === 'rg'
        ? '(sinyal arus 4–20 mA langsung dibaca melalui pin internal RG1/RG2)'
        : `(4 mA × ${fmt(spec.shunt)} Ω = ${fmt(c.xMin)} mV ; 20 mA × ${fmt(spec.shunt)} Ω = ${fmt(c.xMax)} mV)`
      : spec.divider === 2
      ? '(sinyal sensor dibagi 2 oleh voltage divider)'
      : '';
  return (
    <Card title="Rincian Hitungan Rumus" icon={<Calculator className="h-4 w-4 text-blue-500" />} className="bg-blue-50/60 dark:bg-blue-400/5">
      <div className="space-y-1 overflow-x-auto break-words font-mono text-[11.5px] leading-relaxed text-zinc-700 sm:text-[12px] dark:text-zinc-300">
        <p>X_min = {fmt(c.xMin)} {spec.output === 'ma' && spec.maMode === 'rg' ? 'mA' : 'mV'} &nbsp; X_max = {fmt(c.xMax)} {spec.output === 'ma' && spec.maMode === 'rg' ? 'mA' : 'mV'} <span className="text-zinc-400">{src}</span></p>
        <p>Y_min = {fmt(spec.yMin)} &nbsp; Y_max = {fmt(spec.yMax)} {spec.unit}</p>
        <p>Mult = (Y_max − Y_min) / (X_max − X_min)</p>
        <p className="pl-4">= ({fmt(spec.yMax)} − {fmt(spec.yMin)}) / ({fmt(c.xMax)} − {fmt(c.xMin)}) = <b className="text-blue-600 dark:text-blue-300">{fmt(c.mult)}</b></p>
        <p>Offset = Y_min − (Mult × X_min)</p>
        <p className="pl-4">= {fmt(spec.yMin)} − ({fmt(c.mult)} × {fmt(c.xMin)}) = <b className="text-blue-600 dark:text-blue-300">{fmt(c.offset)}</b></p>
        <p>Range kode: <b>{spec.output === 'ma' && spec.maMode === 'rg' ? 'mv200 (CurrentSE)' : pickRange(logger, c.absMax)}</b> <span className="text-zinc-400">{spec.output === 'ma' && spec.maMode === 'rg' ? '(Current loop RG)' : `(sinyal maks. ${fmt(c.absMax)} mV)`}</span></p>
      </div>
    </Card>
  );
}

export function SensorSpecForm({
  spec,
  onChange,
  logger,
  onOpenGuide,
  preserveVarName = false,
}: {
  spec: SensorSpec;
  onChange: (s: SensorSpec) => void;
  logger: LoggerSpec;
  onOpenGuide?: (page: number) => void;
  preserveVarName?: boolean;
}) {
  const set = (p: Partial<SensorSpec>) => onChange({ ...spec, ...p });
  const issues = validate(spec, logger).filter((i) => !i.msg.startsWith('Nama variabel'));
  const activePreset = spec.presetId ? V43B_BY_ID[spec.presetId] : undefined;

  const applyPreset = (id: string) => {
    if (!id) {
      set({ presetId: undefined });
      return;
    }
    const p = V43B_BY_ID[id];
    if (!p) return;
    onChange(
      defaultSpec({
        ...p.spec,
        varName: preserveVarName ? spec.varName : (p.spec.varName ?? spec.varName),
        presetId: p.id,
      }),
    );
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Field label="Model Sensor (Standar Panduan)">
          <Select
            value={spec.presetId ?? ''}
            onChange={applyPreset}
            options={[
              { value: '', label: '— Atur manual sesuai datasheet —' },
              ...V43B_PRESETS.map((p) => ({
                value: p.id,
                label: p.pdfPage ? `[${p.category}] ${p.label} (Hal. ${p.pdfPage})` : `[${p.category}] ${p.label}`,
              })),
            ]}
          />
        </Field>
        {activePreset?.pdfPage && onOpenGuide && (
          <button
            type="button"
            onClick={() => onOpenGuide(activePreset.pdfPage!)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-sky-400"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Lihat diagram pengkabelan {activePreset.model} di Panduan Pengkabelan (Hal. {activePreset.pdfPage})
          </button>
        )}
      </div>

      <Field label="Tipe Output Sensor">
        <Select
          value={spec.output}
          onChange={(output) => set({ output, divider: 1, presetId: undefined })}
          options={OUTPUTS.map((o) => ({ value: o, label: OUTPUT_LABEL[o] }))}
        />
      </Field>

      {spec.output === 'se' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Rentang Tegangan">
            <Select value={spec.vPreset} onChange={(vPreset) => set({ vPreset })} options={[
              { value: '5000', label: '0 – 5 V' }, { value: '2500', label: '0 – 2,5 V' }, { value: '1000', label: '0 – 1 V' }, { value: 'custom', label: 'Custom (mV)' },
            ]} />
          </Field>
          {spec.vPreset === 'custom' && <><Field label="X min"><NumInput value={spec.xMin} onChange={(xMin) => set({ xMin })} suffix="mV" /></Field><Field label="X max"><NumInput value={spec.xMax} onChange={(xMax) => set({ xMax })} suffix="mV" /></Field></>}
        </div>
      )}

      {spec.output === 'diff' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="X min"><NumInput value={spec.xMin} onChange={(xMin) => set({ xMin })} suffix="mV" /></Field>
          <Field label="X max"><NumInput value={spec.xMax} onChange={(xMax) => set({ xMax })} suffix="mV" /></Field>
        </div>
      )}

      {spec.output === 'ma' && (
        <div className="space-y-3">
          <Field label="Metode Pembacaan Arus 4–20 mA">
            <Select
              value={spec.maMode}
              onChange={(maMode) => set({ maMode })}
              options={[
                { value: 'shunt', label: '1. Resistor Shunt 100 Ω / Modul CURS100 (Terminal SE biasa)' },
                { value: 'rg', label: '2. Pin Arus RG1 / RG2 (Thies 040 / VEGAPULS CurrentSE)' },
              ]}
            />
          </Field>
          {spec.maMode === 'shunt' ? (
            <Field label="Resistor Shunt" hint="Umumnya 100 Ω (400–2000 mV) atau modul CURS100">
              <div className="flex gap-2">
                <div className="flex-1"><NumInput value={spec.shunt} onChange={(shunt) => set({ shunt })} suffix="Ohm" /></div>
                {[100, 250].map((r) => (
                  <button key={r} onClick={() => set({ shunt: r })} className={`rounded-lg px-3 text-xs font-medium ring-1 transition ${spec.shunt === r ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white/70 ring-black/10 dark:bg-white/5 dark:ring-white/10'}`}>{r} Ω</button>
                ))}
              </div>
            </Field>
          ) : (
            <div className="rounded-lg bg-blue-500/10 p-3 text-xs text-blue-900 dark:text-blue-200">
              <p className="font-semibold">Mode Pin Arus RG (CurrentSE)</p>
              <p className="mt-1">Kabel sinyal arus 4–20 mA (atau 0–20 mA pada Thies 040) disambung langsung ke terminal <b>RG1</b>. Logger membaca arus lewat rangkaian internal tanpa resistor shunt tambahan.</p>
            </div>
          )}
        </div>
      )}

      {(spec.output === 'prt4w' || spec.output === 'therm109') && (
        <div className="space-y-3">
          <Field label="Channel Eksitasi (Vx)">
            <Select
              value={spec.vxChan}
              onChange={(vxChan) => set({ vxChan })}
              options={VX_CHANS.map((v) => ({ value: v, label: v }))}
            />
          </Field>
          <div className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200">
            <p className="font-semibold">
              {spec.output === 'prt4w' ? 'Sensor PT100 4-Wire (Vaisala QMT110 / HMP155D)' : 'Termistor Campbell 109 (Therm109)'}
            </p>
            <p className="mt-1">
              {spec.output === 'prt4w'
                ? `Memakai BrHalf4W + PRTCalc dengan eksitasi ${spec.vxChan} melalui modul 4WPB100 atau CURS.`
                : `Memakai instruksi langsung Therm109 dengan eksitasi ${spec.vxChan} pada terminal Single-Ended.`}
            </p>
          </div>
        </div>
      )}

      {spec.output === 'serial' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Protokol / Model Serial" className="sm:col-span-2">
            <Select
              value={spec.serialProto}
              onChange={(serialProto) => set({ serialProto })}
              options={SERIAL_PROTOS.map((k) => ({ value: k, label: SERIAL_PROTO_LABEL[k] }))}
            />
          </Field>
          <Field label="Baud Rate">
            <Select
              value={spec.serialBaud}
              onChange={(serialBaud) => set({ serialBaud: Number(serialBaud) })}
              options={[
                { value: 9600, label: '9600 bps (Standar)' },
                { value: 19200, label: '19200 bps (Service Port)' },
                { value: 4800, label: '4800 bps' },
                { value: 38400, label: '38400 bps' },
              ]}
            />
          </Field>
        </div>
      )}

      {spec.output === 'pulse' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Jenis Sinyal Pulse" className="sm:col-span-2">
            <Select value={spec.pulseType} onChange={(pulseType: PulseType) => set({ pulseType })} options={[
              { value: 'anemo', label: 'Anemometer (frekuensi, Hz)' },
              { value: 'tipping', label: 'Tipping Bucket / TB4 (switch closure)' },
              { value: 'lowlevel', label: 'Low-Level AC — RMY 03XXX / WAA151 (5, 1)' },
              { value: 'highfreq', label: 'High Frequency (Hz)' },
            ]} />
          </Field>
          <Field label="Multiplier" hint={spec.pulseType === 'tipping' ? 'Resolusi per pulsa, mis. 0,2 mm' : 'Misal 0.75 (RMY 03XXX) atau 0.1 (WAA151)'}><NumInput value={spec.pMult} onChange={(pMult) => set({ pMult })} /></Field>
          <Field label="Offset"><NumInput value={spec.pOffset} onChange={(pOffset) => set({ pOffset })} /></Field>
        </div>
      )}

      {spec.output === 'sdi12' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Alamat SDI-12"><TextInput value={spec.sdiAddr} onChange={(e) => set({ sdiAddr: e.target.value })} /></Field>
          <Field label="Perintah"><TextInput value={spec.sdiCmd} onChange={(e) => set({ sdiCmd: e.target.value })} /></Field>
          <Field label="Multiplier"><NumInput value={spec.sdiMult} onChange={(sdiMult) => set({ sdiMult })} /></Field>
          <Field label="Offset"><NumInput value={spec.sdiOffset} onChange={(sdiOffset) => set({ sdiOffset })} /></Field>
        </div>
      )}

      {spec.output === 'ma' && spec.maMode === 'rg' ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs dark:border-blue-800 dark:bg-blue-950/20">
          <p className="font-semibold text-blue-900 dark:text-blue-100">Pembacaan Arus Pin RG (CurrentSE)</p>
          <p className="mt-1 text-zinc-600 dark:text-zinc-300">
            Untuk VEGAPULS pakai <b>Multiplier = 1, Offset = 0</b> (arus mA mentah lalu diproses di baris <code>WL_meas</code>). Untuk Thies 040 pakai <b>Multiplier = 5, Offset = 0</b>.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Multiplier"><NumInput value={spec.pMult} onChange={(pMult) => set({ pMult })} /></Field>
            <Field label="Offset"><NumInput value={spec.pOffset} onChange={(pOffset) => set({ pOffset })} /></Field>
          </div>
        </div>
      ) : isAnalog(spec.output) ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Y min (datasheet)"><NumInput value={spec.yMin} onChange={(yMin) => set({ yMin })} /></Field>
            <Field label="Y max (datasheet)"><NumInput value={spec.yMax} onChange={(yMax) => set({ yMax })} /></Field>
            <Field label="Satuan"><TextInput value={spec.unit} placeholder="°C, hPa, %, m" onChange={(e) => set({ unit: e.target.value })} /></Field>
          </div>
          {spec.divider === 2 && (
            <p className="text-xs text-zinc-500">Voltage divider 2:1 aktif. <button className="text-blue-600 underline" onClick={() => set({ divider: 1 })}>Batalkan</button></p>
          )}
          <FormulaCard spec={spec} logger={logger} />
        </>
      ) : null}
      {issues.map((i, k) => <IssueBox key={k} issue={i} onAction={(id) => onChange(applyAction(spec, id))} />)}
    </div>
  );
}
