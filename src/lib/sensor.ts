import { LoggerSpec, PinKind, pickRange } from './loggers';
import { pinArg, pinLabel } from './pins';
import { ascii, fmt } from './util';
import { V43B_BY_ID } from './v43bCatalog';

export type Output = 'se' | 'diff' | 'ma' | 'prt4w' | 'therm109' | 'pulse' | 'sdi12' | 'serial';
export type MaMode = 'shunt' | 'rg'; // 'shunt' = Resistor Shunt 100 Ohm / CURS100; 'rg' = Pin RG1/RG2 (CurrentSE)
export type PulseType = 'anemo' | 'tipping' | 'highfreq' | 'lowlevel';
export type SerialProtocol =
  | 'gill_rs232'
  | 'gill_rs485_conv'
  | 'gill_rs485_direct'
  | 'rmy86000_rs485'
  | 'ptb330_rs232'
  | 'handyport_c1'
  | 'handyport_comme'
  | 'custom_serial';

export interface SensorSpec {
  varName: string;
  output: Output;
  maMode: MaMode;
  rgPin: 1 | 2;
  vPreset: '5000' | '2500' | '1000' | 'custom';
  xMin: number; // mV (custom / diff)
  xMax: number;
  shunt: number; // Ohm
  divider: 1 | 2;
  vxChan: 'Vx1' | 'Vx2' | 'Vx3' | 'Vx4';
  pulseType: PulseType;
  pMult: number;
  pOffset: number;
  sdiAddr: string;
  sdiCmd: string;
  sdiMult: number;
  sdiOffset: number;
  sdiArraySize?: number;
  sdiExtraArg?: string;
  serialProto: SerialProtocol;
  serialBaud: number;
  postFormula?: string;
  presetId?: string;
  yMin: number;
  yMax: number;
  unit: string;
}

export const defaultSpec = (o: Partial<SensorSpec> = {}): SensorSpec => ({
  varName: 'Sensor1', output: 'se', maMode: 'shunt', rgPin: 1, vPreset: '1000', xMin: 0, xMax: 1000, shunt: 100, divider: 1,
  vxChan: 'Vx1', pulseType: 'anemo', pMult: 1, pOffset: 0,
  sdiAddr: '0', sdiCmd: 'M!', sdiMult: 1, sdiOffset: 0,
  serialProto: 'gill_rs232', serialBaud: 9600,
  yMin: 0, yMax: 100, unit: '', ...o,
});

export const OUTPUT_LABEL: Record<Output, string> = {
  se: 'Tegangan Single-Ended',
  diff: 'Tegangan Differential',
  ma: 'Arus 4–20 mA / 0–20 mA',
  prt4w: 'Suhu Pasif PT100 (4-Wire Bridge / QMT110)',
  therm109: 'Termistor Campbell 109 (Therm109)',
  pulse: 'Pulse / Tipping Bucket / Anemometer / ORA',
  sdi12: 'Digital SDI-12',
  serial: 'Serial RS232 / RS485 / CS I/O',
};

export const SERIAL_PROTO_LABEL: Record<SerialProtocol, string> = {
  gill_rs232: 'Gill WindSonic OPT-1/3 (RS232)',
  gill_rs485_conv: 'Gill WindSonic OPT-3 + Konverter RS485–RS232',
  gill_rs485_direct: 'Gill WindSonic OPT-3 Langsung (RS485)',
  rmy86000_rs485: 'R.M. Young 86000-RS485',
  ptb330_rs232: 'Vaisala PTB330 Barometer (RS232)',
  handyport_c1: 'HandyPort HPS-120 (RS232 ComC1)',
  handyport_comme: 'HandyPort HPS-120 (CS I/O ComME)',
  custom_serial: 'Serial Kustom (SerialInRecord)',
};

export const kindOf = (o: Output | SensorSpec): PinKind => {
  if (typeof o === 'object') {
    if (o.output === 'diff' || o.output === 'prt4w') return 'diff';
    if (o.output === 'pulse') return 'pulse';
    if (o.output === 'sdi12') return 'sdi';
    if (o.output === 'serial') return 'com';
    if (o.output === 'ma' && o.maMode === 'rg') return 'rg';
    return 'se';
  }
  return o === 'diff' || o === 'prt4w'
    ? 'diff'
    : o === 'pulse'
    ? 'pulse'
    : o === 'sdi12'
    ? 'sdi'
    : o === 'serial'
    ? 'com'
    : 'se';
};

export const isAnalog = (o: Output) => o === 'se' || o === 'diff' || o === 'ma';

/** Rentang listrik yang benar-benar dilihat logger (mV atau mA). */
export function electrical(s: SensorSpec): { xMin: number; xMax: number } {
  let a = 0, b = 0;
  if (s.output === 'se') {
    if (s.vPreset === 'custom') { a = s.xMin; b = s.xMax; } else { b = Number(s.vPreset); }
  } else if (s.output === 'diff') { a = s.xMin; b = s.xMax; }
  else if (s.output === 'ma') {
    if (s.maMode === 'rg') return { xMin: 4, xMax: 20 };
    a = 4 * s.shunt; b = 20 * s.shunt;
  }
  const d = s.output === 'se' || s.output === 'diff' ? s.divider : 1;
  return { xMin: a / d, xMax: b / d };
}

export function calcMO(s: SensorSpec) {
  const { xMin, xMax } = electrical(s);
  const dx = xMax - xMin;
  const mult = dx === 0 ? 0 : (s.yMax - s.yMin) / dx;
  const offset = s.yMin - mult * xMin;
  return { xMin, xMax, mult, offset, absMax: Math.max(Math.abs(xMin), Math.abs(xMax)) };
}

export interface Issue {
  level: 'warn' | 'error';
  msg: string;
  action?: { id: 'shunt100' | 'divider2'; label: string };
}

export function validate(s: SensorSpec, l: LoggerSpec): Issue[] {
  const out: Issue[] = [];
  if (!/^[A-Za-z][A-Za-z0-9_]{0,38}$/.test(s.varName))
    out.push({ level: 'error', msg: 'Nama variabel hanya boleh memakai huruf, angka, dan garis bawah, diawali huruf tanpa spasi (contoh: Suhu_Udara).' });
  if (s.output === 'ma' && s.maMode === 'rg' && (!l.rg || l.rg === 0)) {
    out.push({ level: 'error', msg: `${l.label} tidak memiliki terminal RG. Gunakan mode Resistor Shunt 100 Ohm atau modul CURS100 pada terminal Single-Ended (SE).` });
  }
  if (s.output === 'serial' && (!l.comPorts || l.comPorts.length === 0)) {
    out.push({ level: 'error', msg: `${l.label} tidak memiliki port serial COM yang mendukung.` });
  }
  if (isAnalog(s.output)) {
    const c = calcMO(s);
    if (s.output === 'ma' && s.maMode === 'shunt' && !(s.shunt > 0))
      out.push({ level: 'error', msg: 'Nilai resistor shunt harus lebih dari 0 Ohm.' });
    else if (c.xMax === c.xMin)
      out.push({ level: 'error', msg: 'Nilai tegangan minimum dan maksimum tidak boleh sama.' });
    else if (s.output !== 'ma' || s.maMode === 'shunt') {
      if (c.absMax > l.maxMv) {
        if (s.output === 'ma') {
          const ok = 20 * 100 <= l.maxMv;
          const maxMa = 20 * s.shunt;
          out.push({
            level: l.id === 'CR300' ? 'warn' : 'error',
            msg: l.id === 'CR300'
              ? `Batas input CR300 adalah 2500 mV. Dengan shunt ${s.shunt} Ohm, arus 20 mA menghasilkan ${fmt(maxMa)} mV sehingga melewati batas. Gunakan resistor shunt 100 Ohm (rentang 400–2000 mV) agar pembacaan tetap aman.`
              : `Dengan shunt ${s.shunt} Ohm, arus 20 mA menghasilkan ${fmt(maxMa)} mV, melebihi batas ${l.label} (${l.maxMv} mV). Ganti ke resistor shunt 100 Ohm agar masuk rentang aman.`,
            action: ok && s.shunt !== 100 ? { id: 'shunt100', label: 'Ubah ke Resistor 100 Ohm Otomatis' } : undefined,
          });
        } else {
          const canDiv = s.divider === 1 && c.absMax / 2 <= l.maxMv;
          out.push({
            level: l.id === 'CR300' ? 'warn' : 'error',
            msg: `Batas input ${l.label} adalah ${l.maxMv} mV, sedangkan keluaran sensor mencapai ${fmt(c.absMax)} mV. ${canDiv ? `Gunakan Voltage Divider 2:1 agar tegangan turun menjadi ${fmt(c.absMax / 2)} mV.` : 'Turunkan tegangan keluaran sensor (misalnya dengan voltage divider) sebelum disambungkan ke logger.'}`,
            action: canDiv ? { id: 'divider2', label: 'Terapkan Voltage Divider 2:1' } : undefined,
          });
        }
      }
      if (s.yMax === s.yMin)
        out.push({ level: 'error', msg: 'Rentang nilai fisik minimum dan maksimum tidak boleh sama. Periksa kembali lembar data sensor.' });
    }
  }
  if (s.output === 'pulse' && s.pMult === 0)
    out.push({ level: 'error', msg: 'Multiplier pulse tidak boleh 0.' });
  if (s.output === 'sdi12' && (!s.sdiAddr.trim() || !s.sdiCmd.trim()))
    out.push({ level: 'error', msg: 'Isi alamat dan perintah SDI-12 terlebih dahulu (contoh: "0" dan "M!").' });
  return out;
}

export function applyAction(s: SensorSpec, id: 'shunt100' | 'divider2'): SensorSpec {
  return id === 'shunt100' ? { ...s, shunt: 100 } : { ...s, divider: 2 };
}

export function outputLabel(s: SensorSpec): string {
  const div = (s.output === 'se' || s.output === 'diff') && s.divider === 2 ? ' + Divider 2:1' : '';
  switch (s.output) {
    case 'se': return (s.vPreset === 'custom' ? `${fmt(s.xMin)}-${fmt(s.xMax)} mV` : `0-${Number(s.vPreset) / 1000} V`) + ' (SE)' + div;
    case 'diff': return `${fmt(s.xMin)}-${fmt(s.xMax)} mV (Diff)` + div;
    case 'ma':
      return s.maMode === 'rg' ? 'Arus RG (CurrentSE)' : `4-20 mA (Shunt ${fmt(s.shunt)} Ohm / CURS100)`;
    case 'prt4w': return `PT100 4-Wire (${s.vxChan})`;
    case 'therm109': return `Therm109 (${s.vxChan})`;
    case 'pulse': return `Pulse (${{ anemo: 'Anemometer', tipping: 'Tipping Bucket', highfreq: 'High Freq', lowlevel: 'Low-Level AC' }[s.pulseType]})`;
    case 'sdi12': return 'SDI-12';
    case 'serial': return SERIAL_PROTO_LABEL[s.serialProto];
  }
}

export function rangeLabel(s: SensorSpec): string {
  if (s.output === 'ma' && s.maMode === 'rg') return `Mult ${fmt(s.pMult)} Offset ${fmt(s.pOffset)}`;
  if (s.output === 'prt4w') return `${fmt(s.yMin)} s.d. ${fmt(s.yMax)} ${s.unit} (4-Wire)`.trim();
  if (s.output === 'therm109') return '-50 s.d. 70 Deg C (Therm109)';
  if (s.output === 'serial') return `${s.serialBaud} bps`;
  if (isAnalog(s.output)) return `${fmt(s.yMin)} s.d. ${fmt(s.yMax)} ${s.unit}`.trim();
  if (s.output === 'pulse') return `Mult ${fmt(s.pMult)} Offset ${fmt(s.pOffset)}`;
  return `Addr ${s.sdiAddr} Cmd ${s.sdiCmd}`;
}

export function tagTop(s: SensorSpec, verb: string, date: string): string {
  return ascii(`' [AWS-COMPANION: ${s.varName} | ${verb}: ${date} | Output: ${outputLabel(s)} | Range: ${rangeLabel(s)}]`);
}
export const tagBottom = (s: SensorSpec) => `' [/AWS-COMPANION: ${s.varName}]`;

const PULSE_CFG: Record<PulseType, [number, number]> = {
  anemo: [1, 1],
  tipping: [2, 0],
  highfreq: [0, 1],
  lowlevel: [5, 1],
};

/** Instruksi pengukuran CRBasic (bisa lebih dari satu baris, tanpa indentasi). */
export function instruction(s: SensorSpec, l: LoggerSpec, n: number): string {
  const v = s.varName;
  let core = '';

  if (s.output === 'pulse') {
    const [cfg, opt] = PULSE_CFG[s.pulseType];
    core = `PulseCount(${v},1,${pinArg(l, 'pulse', n)},${cfg},${opt},${fmt(s.pMult)},${fmt(s.pOffset)})`;
  } else if (s.output === 'sdi12') {
    const dest = s.sdiArraySize ? `${v}()` : v;
    const extra = s.sdiExtraArg ? `,${s.sdiExtraArg}` : '';
    core = `SDI12Recorder(${dest},${pinArg(l, 'sdi', n)},"${s.sdiAddr.trim()}","${s.sdiCmd.trim()}",${fmt(s.sdiMult)},${fmt(s.sdiOffset)}${extra})`;
  } else if (s.output === 'prt4w') {
    core = `BrHalf4W(${v}_RsRo,1,mV1000,mV1000,${pinArg(l, 'diff', n)},${s.vxChan},1,4000,True,True,0,${l.notch},1.0,0)\nPRTCalc(${v},1,${v}_RsRo,0,1.0,0)`;
  } else if (s.output === 'therm109') {
    core = `Therm109(${v},1,${pinArg(l, 'se', n)},${s.vxChan},0,${l.notch},1,0)`;
  } else if (s.output === 'serial') {
    const port = pinArg(l, 'com', n);
    if (s.serialProto === 'gill_rs232' || s.serialProto === 'gill_rs485_conv' || s.serialProto === 'gill_rs485_direct') {
      const pname = port === 'ComC3' ? 'GILLPORT' : port;
      core = `SerialInRecord(${pname},SGILL,2,0,13,UNR,01)\nSplitStr(SGILLA(),SGILL,",",15,4)`;
    } else if (s.serialProto === 'rmy86000_rs485') {
      core = `SerialInRecord(${port},RMString,0,20,13,NBytesReturned,0)`;
    } else if (s.serialProto === 'ptb330_rs232') {
      const pname = port === 'ComC5' ? 'PTBPORT' : port;
      core = `SerialInRecord(${pname},SPTB,1,0,3,NR,00)\nSplitStr(SPTBA(),SPTB,CHR(32),3,0)\n${v}=SPTBA(3)`;
    } else if (s.serialProto === 'handyport_c1' || s.serialProto === 'handyport_comme') {
      core = `' Streaming radio aktif lewat ${port} (${s.serialBaud} bps, dibuka lewat SerialOpen di BeginProg)`;
    } else {
      core = `SerialInRecord(${port},${v}_Str,0,0,13,NBytes_${v},0)`;
    }
  } else if (s.output === 'ma' && s.maMode === 'rg') {
    const m = fmt(s.pMult);
    const o = fmt(s.pOffset);
    core = `CurrentSE(${v},1,mv200,${pinArg(l, 'rg', n)},True,0,${l.notch},${m},${o})`;
  } else {
    const c = calcMO(s);
    const range = pickRange(l, c.absMax);
    const m = fmt(c.mult), o = fmt(c.offset);
    core = s.output === 'diff'
      ? `VoltDiff(${v},1,${range},${pinArg(l, 'diff', n)},True,0,${l.notch},${m},${o})`
      : `VoltSE(${v},1,${range},${pinArg(l, 'se', n)},${l.measOff},0,${l.notch},${m},${o})`;
  }

  if (s.postFormula && s.postFormula.trim()) {
    return `${core}\n${s.postFormula.trim()}`;
  }
  return core;
}

export interface WiringItem {
  title: string;
  rows: { wire: string; terminal: string }[];
  notes: string[];
  pdfPage?: number;
}

export function wiringFor(s: SensorSpec, l: LoggerSpec, n: number, title: string): WiringItem {
  const kind = kindOf(s);
  const pin = pinLabel(l, kind, n);
  const gnd = l.family === 'classic' ? 'AG (simbol ground)' : '\u23DA (simbol ground)';

  const preset = s.presetId ? V43B_BY_ID[s.presetId] : undefined;
  if (preset) {
    return {
      title,
      rows: preset.wireRows(pin, gnd),
      notes: preset.wireNotes,
      pdfPage: preset.pdfPage,
    };
  }

  const rows: WiringItem['rows'] = [];
  const notes: string[] = [];
  const pwr = { wire: 'Kabel Power (+)', terminal: '12V (sesuai datasheet sensor)' };
  if (s.output === 'se') {
    rows.push({ wire: 'Kabel Sinyal (+)', terminal: `Terminal ${pin}` }, { wire: 'Kabel Ground (\u2212)', terminal: `Terminal ${gnd}` }, pwr);
    if (s.divider === 2) { rows.push({ wire: 'Voltage Divider 2:1', terminal: `Sinyal sensor → R1 → titik tengah ke ${pin} → R2 → ${gnd}` }); notes.push('Pakai dua resistor sama besar (misalnya 10 kΩ, toleransi 1%).'); }
  } else if (s.output === 'diff') {
    const u = l.family === 'universal';
    rows.push(
      { wire: 'Kabel Sinyal (+)', terminal: `Terminal ${u ? `U${2 * n - 1}` : `${n}H`}` },
      { wire: 'Kabel Sinyal (\u2212)', terminal: `Terminal ${u ? `U${2 * n}` : `${n}L`}` },
      { wire: 'Kabel Shield / Ground', terminal: `Terminal ${gnd}` }, pwr);
    notes.push(`Kanal differential memakai dua terminal sekaligus (${pin}); jangan digabung dengan sensor Single-Ended lain.`);
    if (s.divider === 2) rows.push({ wire: 'Voltage Divider 2:1', terminal: `Pasang di sinyal (+) sebelum masuk ${u ? `U${2 * n - 1}` : `${n}H`}` });
  } else if (s.output === 'ma') {
    if (s.maMode === 'rg') {
      rows.push(
        { wire: 'Kabel Power (+) (Coklat)', terminal: 'Terminal 12V' },
        { wire: 'Kabel Sinyal 4–20 mA (Biru)', terminal: `Terminal ${pin} (Port Current/Resistance)` },
        { wire: 'Kabel Shield / Ground', terminal: `Terminal G / ${gnd}` },
      );
      notes.push(`Sensor arus (seperti Thies 040 atau VEGAPULS C21) disambungkan langsung ke pin ${pin} tanpa resistor shunt luar karena logger membaca arus melalui rangkaian internal.`);
    } else {
      rows.push(
        { wire: 'Kabel Power / loop (+)', terminal: '12V' },
        { wire: 'Kabel Sinyal arus 4–20 mA', terminal: `Terminal ${pin}` },
        { wire: `Resistor Shunt ${fmt(s.shunt)} Ohm / Modul CURS100`, terminal: `Menjembatani ${pin} dan ${gnd}` });
      notes.push(`Pada 4–20 mA dengan shunt ${fmt(s.shunt)} Ohm, logger membaca ${fmt(4 * s.shunt)}–${fmt(20 * s.shunt)} mV. Jika memakai modul CURS100, pasang modul di terminal ${pin}.`);
    }
  } else if (s.output === 'prt4w') {
    const u = l.family === 'universal';
    rows.push(
      { wire: 'Kabel Putih (DIFF H)', terminal: `Terminal ${u ? `U${2 * n - 1}` : `${n}H`}` },
      { wire: 'Kabel Biru (DIFF L)', terminal: `Terminal ${u ? `U${2 * n}` : `${n}L`}` },
      { wire: `Kabel Coklat & Hitam (4WPB100 / ${s.vxChan})`, terminal: `Terminal ${s.vxChan} & ${gnd}` },
    );
    notes.push('Untuk sensor suhu 4-wire (Vaisala QMT110 atau HMP155D pasif), gunakan modul 4WPB100 atau modul CURS untuk mengompensasi resistansi kabel.');
  } else if (s.output === 'therm109') {
    rows.push(
      { wire: 'Kabel Sinyal (Merah)', terminal: `Terminal ${pin}` },
      { wire: `Kabel Eksitasi (Hitam)`, terminal: `Terminal ${s.vxChan}` },
      { wire: 'Kabel Ground / Shield (Ungu & Clear)', terminal: `Terminal ${gnd}` },
    );
    notes.push('Probe suhu Campbell 109 dibaca dengan instruksi Therm109 tanpa memerlukan resistor tambahan.');
  } else if (s.output === 'serial') {
    rows.push(
      { wire: 'Kabel TX / RX Serial', terminal: `Terminal ${pin}` },
      { wire: 'Kabel Power (+)', terminal: 'Terminal 12V' },
      { wire: 'Kabel Serial & Power Ground', terminal: `Terminal G / ${gnd}` },
    );
    notes.push(`Pastikan baud rate sensor sesuai (${s.serialBaud} bps). Jika data tidak terbaca pada koneksi RS232, coba tukar posisi kabel Tx dan Rx.`);
  } else if (s.output === 'pulse') {
    rows.push({ wire: 'Kabel Sinyal Pulse', terminal: `Terminal ${pin}` }, { wire: 'Kabel Ground (\u2212)', terminal: `Terminal ${gnd}` });
    if (s.pulseType === 'anemo') notes.push('Anemometer umumnya memakai dua kabel (sinyal dan ground). Jika tersedia kabel daya, sesuaikan dengan lembar data sensor.');
    if (s.pulseType === 'lowlevel') notes.push('Sensor ORA Low-Level AC (RMY 03XXX / Vaisala WAA151) menggunakan PulseCount konfigurasi 5, 1.');
  } else {
    rows.push({ wire: 'Kabel Data SDI-12', terminal: `Terminal ${pin}` }, { wire: 'Kabel Power (+)', terminal: '12V' }, { wire: 'Kabel Ground (\u2212)', terminal: 'G (ground)' });
    notes.push(`Pastikan alamat SDI-12 pada sensor sudah diatur ke ${s.sdiAddr} sebelum dihubungkan.`);
  }
  return { title, rows, notes };
}
