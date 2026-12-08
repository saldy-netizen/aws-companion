import type { LoggerSpec, PinKind } from './loggers';
import { resources } from './pins';

export interface ParsedSensor {
  id: string;
  instr: string;
  varName: string;
  kind: PinKind;
  reps: number;
  startPin: number | null;
  resources: string[];
  lineStart: number;
  lineEnd: number;
  indent: string;
  raw: string;
  args: string[];
}

/** Index tanda komentar (') pertama yang berada di luar tanda kutip, atau -1. */
export function commentIndex(line: string): number {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') q = !q;
    else if (c === "'" && !q) return i;
  }
  return -1;
}
const stripComment = (line: string) => {
  const i = commentIndex(line);
  return i < 0 ? line : line.slice(0, i);
};

function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0, q = false, cur = '';
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q) {
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    }
    cur += c;
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

function extractArgs(joined: string): string[] | null {
  const open = joined.indexOf('(');
  if (open < 0) return null;
  let depth = 0, q = false;
  for (let i = open; i < joined.length; i++) {
    const c = joined[i];
    if (c === '"') q = !q;
    if (q) continue;
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return splitArgs(joined.slice(open + 1, i)); }
  }
  return null;
}

const tailNum = (tok: string | undefined): number | null => {
  const m = tok?.trim().match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
};

const INSTR = /^(VoltSE|VoltDiff|PulseCount|SDI12Recorder|BrHalf|CurrentSE|CurrentDiff|BrHalf4W|Therm109|SerialInRecord)\s*\(/i;
const KNOWN = {
  VoltSE: 1, VoltDiff: 1, PulseCount: 1, SDI12Recorder: 1, BrHalf: 1,
  CurrentSE: 1, CurrentDiff: 1, BrHalf4W: 1, Therm109: 1, SerialInRecord: 1,
};

function parseComConsts(lines: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of lines) {
    const m = stripComment(line).match(/^\s*Const\s+([A-Za-z_]\w*)\s*=\s*(ComC\d+|ComME|\d+)\b/i);
    if (m) out[m[1].toUpperCase()] = m[2];
  }
  return out;
}

function resolveComPort(tok: string | undefined, consts: Record<string, string>): number | null {
  if (!tok) return null;
  const raw = consts[tok.trim().toUpperCase()] ?? tok.trim();
  if (/^ComME$/i.test(raw)) return 99;
  const m = raw.match(/ComC(\d+)/i) ?? raw.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
}

export function parseSensors(text: string, l: LoggerSpec): ParsedSensor[] {
  const lines = text.split(/\r?\n/);
  const comConsts = parseComConsts(lines);
  const out: ParsedSensor[] = [];
  for (let i = 0; i < lines.length; i++) {
    const code = stripComment(lines[i]);
    const m = INSTR.exec(code.trim());
    if (!m) continue;
    let end = i;
    let joined = code;
    while (/\s_\s*$/.test(joined) && end + 1 < lines.length) {
      joined = joined.replace(/\s_\s*$/, ' ') + stripComment(lines[++end]);
    }
    const args = extractArgs(joined.trim());
    if (!args || args.length < 2) { i = end; continue; }
    const name = Object.keys(KNOWN).find((k) => k.toLowerCase() === m[1].toLowerCase())!;
    let kind: PinKind = 'se';
    if (name === 'VoltDiff' || name === 'CurrentDiff' || name === 'BrHalf4W') kind = 'diff';
    else if (name === 'PulseCount') kind = 'pulse';
    else if (name === 'SDI12Recorder') kind = 'sdi';
    else if (name === 'SerialInRecord') kind = 'com';
    else if (name === 'CurrentSE') {
      const chan = args[3]?.toUpperCase() || '';
      kind = chan.includes('RG') ? 'rg' : 'se';
    }

    const varRaw = name === 'SerialInRecord' ? args[1] : args[0];
    const varName = varRaw.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)/)?.[1] ?? varRaw;
    const reps = kind === 'sdi' || kind === 'com' ? 1 : Math.max(1, Number(args[1]) || 1);

    let start: number | null = null;
    if (name === 'SerialInRecord') {
      start = resolveComPort(args[0], comConsts);
    } else {
      const chanTok =
        kind === 'pulse' ? args[2] :
        kind === 'sdi' ? args[1] :
        name === 'BrHalf4W' ? args[4] :
        name === 'Therm109' ? args[2] :
        args[3];
      start = tailNum(chanTok);
      if (start != null && kind === 'diff' && l.family === 'universal') start = Math.ceil(start / 2);
    }

    const res: string[] = [];
    if (start != null) for (let r = 0; r < reps; r++) res.push(...resources(l, kind, start + r));
    out.push({
      id: String(i), instr: name, varName, kind, reps, startPin: start, resources: res,
      lineStart: i, lineEnd: end, indent: /^\s*/.exec(lines[i])![0], raw: lines.slice(i, end + 1).join('\n'), args,
    });
    i = end;
  }
  return out;
}

/** Ambil satuan dari pernyataan "Units Var = ..." jika ada. */
export function findUnits(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = stripComment(line).match(/^\s*Units\s+([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/i);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function buildOwners(sensors: ParsedSensor[]): Map<string, string> {
  const owners = new Map<string, string>();
  for (const s of sensors) for (const r of s.resources) owners.set(r, s.varName);
  return owners;
}

/** Ganti baris sensor dengan blok baru (diberi penanda). Baris lain 100% tidak disentuh. */
export function patchProgram(text: string, s: ParsedSensor, newLines: string[]): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  let a = s.lineStart, b = s.lineEnd;
  // Kalau sebelumnya sudah pernah dipatch, buang penanda lama supaya tidak menumpuk.
  if (a > 0 && /^\s*'\s*\[AWS-COMPANION:/.test(lines[a - 1]) && /^\s*'\s*\[\/AWS-COMPANION:/.test(lines[b + 1] ?? '')) { a -= 1; b += 1; }
  lines.splice(a, b - a + 1, ...newLines.map((x) => s.indent + x));
  return lines.join(eol);
}
