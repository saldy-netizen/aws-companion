import type { LoggerSpec, PinKind } from './loggers';

/**
 * Model pin: semua terminal fisik dipetakan jadi "resource":
 *  A{n}  = channel analog ke-n (SE n, atau terminal U n di CR6). Diff d memakai A{2d-1} dan A{2d}.
 *  P{n}  = terminal pulse (kecuali CR6 yang memakai terminal U)
 *  C{n}  = terminal kontrol / SDI-12. Port serial ComC{n} memakai C{n} dan C{n+1}.
 *  CS_IO = port CS I/O (ComME pada CR1000X)
 *  RG{n} = terminal arus khusus RG1 / RG2 pada CR1000X
 */
export function pinCount(l: LoggerSpec, kind: PinKind): number {
  switch (kind) {
    case 'se': return l.analog;
    case 'diff': return l.diff;
    case 'pulse': return l.pulse;
    case 'sdi': return l.ctrl;
    case 'rg': return l.rg ?? 0;
    case 'com': return l.comPorts?.length ?? 0;
  }
}

export function resources(l: LoggerSpec, kind: PinKind, n: number): string[] {
  switch (kind) {
    case 'se': return [`A${n}`];
    case 'diff': return [`A${2 * n - 1}`, `A${2 * n}`];
    case 'pulse': return l.family === 'universal' ? [`A${n}`] : [`P${n}`];
    case 'sdi': return [`C${n}`];
    case 'rg': return [`RG${n}`];
    case 'com': return n === 99 ? ['CS_IO'] : [`C${n}`, `C${n + 1}`];
  }
}

export function pinLabel(l: LoggerSpec, kind: PinKind, n: number): string {
  const u = l.family === 'universal';
  switch (kind) {
    case 'se': return u ? `U${n}` : `SE${n}`;
    case 'diff': return u ? `U${2 * n - 1}/U${2 * n}` : `${n}H/${n}L`;
    case 'pulse': return u ? `U${n}` : `P${n}`;
    case 'sdi': return `C${n}`;
    case 'rg': return `RG${n}`;
    case 'com': return n === 99 ? 'CS I/O (ComME)' : `ComC${n} (C${n}/C${n + 1})`;
  }
}

/** Argumen pin yang ditulis di instruksi CRBasic. */
export function pinArg(l: LoggerSpec, kind: PinKind, n: number): string {
  const u = l.family === 'universal';
  switch (kind) {
    case 'se': return u ? `U${n}` : `${n}`;
    case 'diff': return u ? `U${2 * n - 1}` : `${n}`;
    case 'pulse': return u ? `U${n}` : `${n}`;
    case 'sdi': return l.family === 'classic' ? `${n}` : `C${n}`;
    case 'rg': return `RG${n}`;
    case 'com': return n === 99 ? 'ComME' : `ComC${n}`;
  }
}

function validPinNumbers(l: LoggerSpec, kind: PinKind): number[] {
  if (kind === 'sdi' && l.sdiPins) return l.sdiPins;
  if (kind === 'com') return l.comPorts ?? [];
  const cnt = pinCount(l, kind);
  return Array.from({ length: cnt }, (_, i) => i + 1);
}

export function isFree(l: LoggerSpec, kind: PinKind, n: number, occ: Set<string>): boolean {
  if (!validPinNumbers(l, kind).includes(n)) return false;
  return resources(l, kind, n).every((r) => !occ.has(r));
}

export function freeList(l: LoggerSpec, kind: PinKind, occ: Set<string>): number[] {
  return validPinNumbers(l, kind).filter((n) => isFree(l, kind, n, occ));
}

export function findFree(l: LoggerSpec, kind: PinKind, occ: Set<string>): number | null {
  return freeList(l, kind, occ)[0] ?? null;
}

export interface PinAssign { kind: PinKind; n: number }

/** Auto-Pin Allocator: menghormati preferredPin bila kosong agar sesuai standar pengkabelan V4.3b. */
export function allocateAll(l: LoggerSpec, items: { id: string; kind: PinKind; preferred?: number }[]) {
  const occ = new Set<string>();
  const owners = new Map<string, string>();
  const out: Record<string, PinAssign | null> = {};
  for (const it of items) {
    const n = it.preferred != null && isFree(l, it.kind, it.preferred, occ)
      ? it.preferred
      : findFree(l, it.kind, occ);
    if (n == null) { out[it.id] = null; continue; }
    resources(l, it.kind, n).forEach((r) => { occ.add(r); owners.set(r, it.id); });
    out[it.id] = { kind: it.kind, n };
  }
  return { out, occ, owners };
}
