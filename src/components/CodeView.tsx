import { Fragment, useEffect, useRef } from 'react';
import { commentIndex } from '../lib/parser';
import type { DiffRow } from '../lib/diff';

const KW = /\b(Public|Dim|Const|Alias|Units|DataTable|EndTable|DataInterval|BeginProg|EndProg|Scan|NextScan|CallTable|VoltSE|VoltDiff|PulseCount|SDI12Recorder|BrHalf|CurrentSE|CurrentDiff|BrHalf4W|PRTCalc|Therm109|SerialOpen|SerialInRecord|SplitStr|PanelTemp|Battery|Average|Maximum|Minimum|Sample|Totalize|Round|If|Then|Else|EndIf|PreserveVariables|DewPoint)\b/;

export function Hl({ line }: { line: string }) {
  const ci = commentIndex(line);
  const code = ci < 0 ? line : line.slice(0, ci);
  const com = ci < 0 ? '' : line.slice(ci);
  const tag = com.includes('AWS-COMPANION');
  return (
    <>
      {code.split(KW).map((p, i) =>
        i % 2 === 1 ? <span key={i} className="font-semibold text-blue-600 dark:text-sky-300">{p}</span> : <Fragment key={i}>{p}</Fragment>,
      )}
      {com && <span className={tag ? 'font-semibold text-emerald-600 dark:text-emerald-300' : 'italic text-zinc-400 dark:text-zinc-500'}>{com}</span>}
    </>
  );
}

export function CodeView({ text, targetLine }: { text: string; targetLine?: number | null }) {
  const lines = text.split(/\r?\n/);
  const lineRef = useRef<HTMLDivElement>(null);
  let inTag = false;

  useEffect(() => {
    if (targetLine && lineRef.current) {
      lineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [targetLine, text]);

  return (
    <div className="max-h-[65vh] max-w-full overflow-auto rounded-xl border border-black/10 bg-white/80 py-2 font-mono text-[11.5px] leading-6 sm:text-[12.5px] lg:max-h-none dark:border-white/10 dark:bg-black/30">
      {lines.map((ln, i) => {
        const lineNo = i + 1;
        const open = /\[AWS-COMPANION:/.test(ln);
        const close = /\[\/AWS-COMPANION:/.test(ln);
        if (open) inTag = true;
        const mark = inTag;
        if (close) inTag = false;
        const isTarget = targetLine === lineNo;

        return (
          <div
            key={i}
            ref={isTarget ? lineRef : undefined}
            className={`flex min-w-max px-3 transition-colors duration-300 ${
              isTarget
                ? 'bg-blue-500/25 ring-1 ring-inset ring-blue-500'
                : mark
                ? 'bg-emerald-500/10'
                : ''
            }`}
          >
            <span className={`mr-4 w-8 shrink-0 select-none text-right font-medium ${isTarget ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-zinc-400'}`}>
              {lineNo}
            </span>
            <pre className="whitespace-pre text-zinc-800 dark:text-zinc-200"><Hl line={ln} /></pre>
          </div>
        );
      })}
    </div>
  );
}

export function DiffView({ rows, showAll }: { rows: DiffRow[]; showAll: boolean }) {
  const ctx = 3;
  const keep = new Array(rows.length).fill(showAll);
  if (!showAll) rows.forEach((r, i) => { if (r.type !== 'same') for (let k = Math.max(0, i - ctx); k <= Math.min(rows.length - 1, i + ctx); k++) keep[k] = true; });
  const out: JSX.Element[] = [];
  let skipped = 0;
  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (targetRef.current) {
      targetRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [rows]);

  let firstAdded = false;
  rows.forEach((r, i) => {
    if (!keep[i]) { skipped++; return; }
    if (skipped) { out.push(<div key={`s${i}`} className="bg-zinc-100 px-3 py-0.5 text-center text-[11px] text-zinc-400 dark:bg-white/5">⋯ {skipped} baris tidak berubah ⋯</div>); skipped = 0; }
    const cls = r.type === 'del' ? 'bg-rose-500/15' : r.type === 'add' ? 'bg-emerald-500/15' : '';
    const isFirstAdd = r.type === 'add' && !firstAdded;
    if (isFirstAdd) firstAdded = true;

    out.push(
      <div
        key={i}
        ref={isFirstAdd ? targetRef : undefined}
        className={`flex min-w-max px-3 ${cls}`}
      >
        <span className="w-8 shrink-0 select-none text-right text-zinc-400">{r.oldNo ?? ''}</span>
        <span className="mr-2 w-8 shrink-0 select-none text-right text-zinc-400">{r.newNo ?? ''}</span>
        <span className={`w-4 shrink-0 select-none font-bold ${r.type === 'del' ? 'text-rose-500' : r.type === 'add' ? 'text-emerald-500' : 'text-transparent'}`}>{r.type === 'del' ? '−' : r.type === 'add' ? '+' : ' '}</span>
        <pre className={`whitespace-pre ${r.type === 'del' ? 'text-rose-800 line-through decoration-rose-400/50 dark:text-rose-200' : 'text-zinc-800 dark:text-zinc-200'}`}><Hl line={r.text} /></pre>
      </div>,
    );
  });
  if (skipped) out.push(<div key="end" className="bg-zinc-100 px-3 py-0.5 text-center text-[11px] text-zinc-400 dark:bg-white/5">⋯ {skipped} baris tidak berubah ⋯</div>);
  return <div className="max-h-[65vh] max-w-full overflow-auto rounded-xl border border-black/10 bg-white/80 py-2 font-mono text-[11.5px] leading-6 sm:text-[12.5px] lg:max-h-none dark:border-white/10 dark:bg-black/30">{out}</div>;
}
