import { useState } from 'react';
import { CheckSquare, Printer, Square, Cable, ShieldCheck, BookOpen } from 'lucide-react';
import type { WiringItem } from '../lib/sensor';
import { Btn, Card } from './ui';

export function WiringGuide({ mode, items, pinTable, extraSteps, loggerLabel, ext, onOpenGuide }: {
  mode: 'patch' | 'rebuild';
  items: WiringItem[];
  pinTable?: { pin: string; who: string }[];
  extraSteps?: string[];
  loggerLabel: string;
  ext: string;
  onOpenGuide?: (page: number) => void;
}) {
  const checklist = mode === 'patch'
    ? [
        'Cadangkan program lama terlebih dahulu di LoggerNet (Connect → File Control → unduh berkas program terakhir dari logger).',
        'Pastikan status koneksi logger sudah Connected, baik lewat kabel langsung di lokasi maupun jarak jauh dari kantor.',
        `Buka menu Send New di LoggerNet, lalu pilih berkas ${ext} yang sudah diunduh.`,
        'Centang opsi "Do not erase logger data files" agar data lama di memori logger tidak terhapus.',
        'Setelah program terkirim, buka Numeric Display untuk memeriksa pembacaan sensor baru dan bandingkan dengan alat ukur manual.',
        'Sesuaikan waktu logger (Set Clock) bila perlu, lalu catat tanggal penggantian di buku log stasiun.',
      ]
    : [
        'Jika stasiun sudah beroperasi, tarik seluruh data lama terlebih dahulu (Collect Now) karena perubahan struktur DataTable akan menghapus data tersimpan.',
        'Pastikan status koneksi logger sudah Connected (kabel langsung atau jarak jauh).',
        `Buka menu Send New di LoggerNet, lalu pilih berkas ${ext} yang sudah diunduh.`,
        'Sambungkan semua kabel sensor sesuai tabel alokasi pin di atas sebelum program dijalankan.',
        'Buka Numeric Display dan periksa pembacaan setiap sensor satu per satu untuk memastikan nilainya wajar.',
        'Sesuaikan waktu logger (Set Clock), lalu catat tanggal instalasi dan versi program di buku log stasiun.',
      ];
  const [done, setDone] = useState<Record<number, boolean>>({});
  return (
    <div className="print-area space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 sm:text-base dark:text-white"><Cable className="h-5 w-5 shrink-0 text-blue-500" />Panduan Pengkabelan &amp; Langkah LoggerNet</h3>
          <p className="mt-1 text-xs text-zinc-600 sm:text-sm dark:text-zinc-300">Program siap dipakai. Sambungkan kabel sensor ke terminal {loggerLabel} sesuai tabel pin di bawah ini.</p>
        </div>
        <Btn className="no-print" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>Cetak / Simpan</Btn>
      </div>

      {extraSteps && extraSteps.length > 0 && (
        <Card title="Langkah Pelepasan Sensor Lama">
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">{extraSteps.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </Card>
      )}

      {pinTable && (
        <Card title="Tabel Alokasi Pin">
          <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {pinTable.map((p, i) => (
              <div key={i} className="flex justify-between border-b border-black/5 py-1 dark:border-white/10">
                <span className="font-mono font-semibold text-blue-600 dark:text-sky-300">{p.pin}</span><span className="text-right text-zinc-700 dark:text-zinc-300">{p.who}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {items.map((it, i) => (
        <Card
          key={i}
          title={it.title}
          right={it.pdfPage && onOpenGuide ? (
            <button
              onClick={() => onOpenGuide(it.pdfPage!)}
              className="no-print inline-flex items-center gap-1 rounded-md bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-500/20 dark:text-sky-300"
            >
              <BookOpen className="h-3 w-3" />
              Hal. {it.pdfPage}
            </button>
          ) : undefined}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <tbody>
                {it.rows.map((r, k) => (
                  <tr key={k} className="border-b border-black/5 last:border-0 dark:border-white/10">
                    <td className="py-1.5 pr-3 text-zinc-600 dark:text-zinc-300">{r.wire}</td>
                    <td className="py-1.5 text-right font-medium text-zinc-900 dark:text-white"><span className="text-zinc-400">→ </span>{r.terminal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {it.notes.map((n, k) => <p key={k} className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">• {n}</p>)}
        </Card>
      ))}

      <Card title="Daftar Periksa Unggah Program di LoggerNet" icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
        <ul className="space-y-1.5">
          {checklist.map((c, i) => (
            <li key={i}>
              <button onClick={() => setDone({ ...done, [i]: !done[i] })} className="flex w-full items-start gap-2 text-left text-sm text-zinc-700 dark:text-zinc-300">
                {done[i] ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />}
                <span className={done[i] ? 'text-zinc-400 line-through' : ''}>{c}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
