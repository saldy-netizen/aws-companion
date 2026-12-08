export function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** File CRBasic sebaiknya ASCII murni: ganti simbol khusus supaya LoggerNet tidak rewel. */
export function ascii(s: string): string {
  return s
    .replace(/°/g, 'Deg ')
    .replace(/[–—−]/g, '-')
    .replace(/Ω/g, 'Ohm')
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/⏚/g, 'GND')
    .replace(/[^\x00-\x7F]/g, '');
}

/** Angka rapi: maksimal 6 desimal, tanpa trailing zero. */
export function fmt(n: number): string {
  if (!isFinite(n)) return '0';
  let s = n.toFixed(6).replace(/\.?0+$/, '');
  if (s === '-0' || s === '' || s === '-') s = '0';
  return s;
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text.replace(/\r?\n/g, '\r\n')], { type: 'text/plain;charset=us-ascii' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function safeName(s: string): string {
  return s.trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Program_AWS';
}
