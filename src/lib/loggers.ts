export type LoggerId = 'CR1000' | 'CR1000X' | 'CR800' | 'CR6' | 'CR300';
export type PinKind = 'se' | 'diff' | 'pulse' | 'sdi' | 'rg' | 'com';

export interface RangeDef {
  name: string;
  limit: number; // mV, batas atas range
}

export interface LoggerSpec {
  id: LoggerId;
  label: string;
  ext: string;
  family: 'classic' | 'x' | 'universal';
  maxMv: number;
  ranges: RangeDef[];
  analog: number; // jumlah channel SE (atau terminal U untuk CR6)
  diff: number;
  pulse: number;
  ctrl: number;
  rg?: number; // port input arus RG (RG1, RG2 di CR1000X)
  sdiPins?: number[]; // terminal C valid untuk SDI-12 (CR1000X: C1, C3, C5, C7)
  comPorts?: number[]; // port serial COM: 1=ComC1, 3=ComC3, 5=ComC5, 7=ComC7, 99=ComME (CS I/O)
  notch: string;
  measOff: string;
  gnd: string;
}

export const LOGGERS: Record<LoggerId, LoggerSpec> = {
  CR1000: {
    id: 'CR1000', label: 'CR1000', ext: '.CR1', family: 'classic', maxMv: 5000,
    ranges: [{ name: 'mV250', limit: 250 }, { name: 'mV2500', limit: 2500 }, { name: 'mV5000', limit: 5000 }],
    analog: 16, diff: 8, pulse: 2, ctrl: 8, rg: 0, sdiPins: [1, 3, 5, 7], comPorts: [1, 3, 5, 7],
    notch: '_50Hz', measOff: '0', gnd: 'AG',
  },
  CR800: {
    id: 'CR800', label: 'CR800', ext: '.CR8', family: 'classic', maxMv: 5000,
    ranges: [{ name: 'mV250', limit: 250 }, { name: 'mV2500', limit: 2500 }, { name: 'mV5000', limit: 5000 }],
    analog: 12, diff: 6, pulse: 2, ctrl: 4, rg: 0, sdiPins: [1, 3], comPorts: [1, 3],
    notch: '_50Hz', measOff: '0', gnd: 'AG',
  },
  CR1000X: {
    id: 'CR1000X', label: 'CR1000X', ext: '.CR1X', family: 'x', maxMv: 5000,
    ranges: [{ name: 'mV200', limit: 200 }, { name: 'mV1000', limit: 1000 }, { name: 'mV5000', limit: 5000 }],
    analog: 16, diff: 8, pulse: 2, ctrl: 8, rg: 2, sdiPins: [1, 3, 5, 7], comPorts: [1, 3, 5, 7, 99],
    notch: '50', measOff: 'True', gnd: '\u23DA',
  },
  CR6: {
    id: 'CR6', label: 'CR6', ext: '.CR6', family: 'universal', maxMv: 5000,
    ranges: [{ name: 'mV200', limit: 200 }, { name: 'mV1000', limit: 1000 }, { name: 'mV5000', limit: 5000 }],
    analog: 12, diff: 6, pulse: 12, ctrl: 4, rg: 0, sdiPins: [1, 2, 3, 4], comPorts: [1, 3],
    notch: '50', measOff: 'True', gnd: '\u23DA',
  },
  CR300: {
    id: 'CR300', label: 'CR300 / CR310', ext: '.CR300', family: 'x', maxMv: 2500,
    ranges: [{ name: 'mV34', limit: 34 }, { name: 'mV250', limit: 250 }, { name: 'mV2500', limit: 2500 }],
    analog: 7, diff: 3, pulse: 2, ctrl: 4, rg: 0, sdiPins: [1, 3], comPorts: [1, 3],
    notch: '50', measOff: 'True', gnd: '\u23DA',
  },
};

export const LOGGER_LIST = Object.values(LOGGERS);

export function pickRange(l: LoggerSpec, absMv: number): string {
  return (l.ranges.find((r) => absMv <= r.limit) ?? l.ranges[l.ranges.length - 1]).name;
}

/** Deteksi seri logger dari ekstensi file dan isi kode. */
export function detectLogger(text: string, fileName = ''): LoggerId | null {
  const ext = fileName.toLowerCase().match(/\.(cr1x|cr1|cr300|cr8|cr6)$/)?.[1];
  const byExt: Record<string, LoggerId> = { cr1: 'CR1000', cr1x: 'CR1000X', cr300: 'CR300', cr8: 'CR800', cr6: 'CR6' };
  if (ext) return byExt[ext];
  const m = text.match(/\bCR(1000X|1000|800|6|300|310)\b/i);
  if (m) {
    const k = m[1].toUpperCase();
    return k === '310' ? 'CR300' : (`CR${k}` as LoggerId);
  }
  if (/_50Hz|_60Hz/i.test(text)) return 'CR1000';
  if (/,\s*True\s*,\s*0\s*,\s*(50|60)\s*,/i.test(text)) return 'CR1000X';
  return null;
}
