import { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Download, RotateCw, Search, ZoomIn, ZoomOut, List, X } from 'lucide-react';
import { V43B_CHAPTERS } from '../lib/v43bCatalog';
import { Btn } from './ui';

const rawModules = import.meta.glob('../assets/v43b-pages/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const PAGES: string[] = Object.keys(rawModules)
  .sort()
  .map((k) => rawModules[k]);

const ZOOMS = [75, 100, 125, 150, 200];

export default function WiringDocViewer({ page, onPageChange }: { page: number; onPageChange: (p: number) => void }) {
  const [query, setQuery] = useState('');
  const [zoom, setZoom] = useState(100);
  const [rot, setRot] = useState(0);
  const [pageInput, setPageInput] = useState(String(page));
  const [tocOpen, setTocOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));

  const total = PAGES.length || 40;
  const safePage = Math.max(1, Math.min(total, page));

  useEffect(() => {
    setPageInput(String(safePage));
  }, [safePage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') onPageChange(Math.max(1, safePage - 1));
      if (e.key === 'ArrowRight') onPageChange(Math.min(total, safePage + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safePage, total, onPageChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return V43B_CHAPTERS;
    return V43B_CHAPTERS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q),
    );
  }, [query]);

  const activeChapter = V43B_CHAPTERS.find((c) => safePage >= c.startPage && safePage <= c.endPage);
  const imgSrc = PAGES[safePage - 1];

  return (
    <div className="flex min-w-0 flex-col lg:h-full lg:min-h-0 lg:flex-row">
      {/* Panel Daftar Isi */}
      <aside className={`${tocOpen ? 'flex' : 'hidden'} w-full shrink-0 flex-col border-b border-black/10 bg-white/60 lg:flex lg:w-72 lg:border-b-0 lg:border-r dark:border-white/10 dark:bg-zinc-900/40`}>
        <div className="border-b border-black/5 p-3 dark:border-white/10">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              <BookOpen className="h-3.5 w-3.5 text-blue-500" />
              Daftar Isi Panduan Pengkabelan
            </span>
            <button onClick={() => setTocOpen(false)} className="rounded p-1 text-zinc-400 hover:bg-black/5 lg:hidden" aria-label="Tutup daftar isi">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari sensor, port, atau topik..."
              className="input-base pl-8 text-xs"
            />
          </div>
        </div>
        <div className="min-h-0 max-h-64 flex-1 space-y-1 overflow-y-auto p-2 lg:max-h-none">
          {filtered.length === 0 ? (
            <p className="p-3 text-center text-xs text-zinc-400">Topik tidak ditemukan.</p>
          ) : (
            filtered.map((ch) => {
              const active = activeChapter?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  onClick={() => {
                    onPageChange(ch.startPage);
                    setRot(0);
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) setTocOpen(false);
                  }}
                  className={`w-full rounded-lg px-2.5 py-2 text-left transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10'
                  }`}
                >
                  <div className={`text-[10px] font-semibold uppercase tracking-wide ${active ? 'text-blue-100' : 'text-zinc-400'}`}>
                    {ch.category} · Hal. {ch.startPage}{ch.endPage > ch.startPage ? `–${ch.endPage}` : ''}
                  </div>
                  <div className="text-xs font-medium leading-snug">{ch.title}</div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Panel Tampilan Halaman */}
      <div className="flex min-w-0 flex-1 flex-col lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-white/50 px-2.5 py-2 sm:px-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex items-center gap-1.5">
            <Btn
              variant="default"
              className="lg:hidden"
              icon={<List className="h-3.5 w-3.5" />}
              onClick={() => setTocOpen(!tocOpen)}
              title="Daftar isi"
            >
              Daftar Isi
            </Btn>
            <Btn
              variant="default"
              icon={<ChevronLeft className="h-4 w-4" />}
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              title="Halaman sebelumnya"
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = parseInt(pageInput, 10);
                if (!isNaN(n)) onPageChange(Math.max(1, Math.min(total, n)));
              }}
              className="flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-300"
            >
              <span>Hal.</span>
              <input
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const n = parseInt(pageInput, 10);
                  if (!isNaN(n)) onPageChange(Math.max(1, Math.min(total, n)));
                  else setPageInput(String(safePage));
                }}
                className="w-10 rounded-md border border-black/10 bg-white px-1 py-0.5 text-center font-mono text-xs text-zinc-900 dark:border-white/10 dark:bg-white/10 dark:text-white"
              />
              <span>/ {total}</span>
            </form>
            <Btn
              variant="default"
              icon={<ChevronRight className="h-4 w-4" />}
              disabled={safePage >= total}
              onClick={() => onPageChange(safePage + 1)}
              title="Halaman berikutnya"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <Btn
              variant="ghost"
              icon={<ZoomOut className="h-4 w-4" />}
              disabled={zoom <= ZOOMS[0]}
              onClick={() => {
                const idx = ZOOMS.indexOf(zoom);
                if (idx > 0) setZoom(ZOOMS[idx - 1]);
              }}
              title="Perkecil"
            />
            <span className="min-w-[40px] text-center font-mono text-xs text-zinc-600 dark:text-zinc-300">{zoom}%</span>
            <Btn
              variant="ghost"
              icon={<ZoomIn className="h-4 w-4" />}
              disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
              onClick={() => {
                const idx = ZOOMS.indexOf(zoom);
                if (idx < ZOOMS.length - 1) setZoom(ZOOMS[idx + 1]);
              }}
              title="Perbesar"
            />
            <Btn
              variant="ghost"
              icon={<RotateCw className="h-4 w-4" />}
              onClick={() => setRot((r) => (r + 90) % 360)}
              title="Putar halaman 90°"
            />
            <a
              href="./docs/Panduan_Pengkabelan_AWS_CR1000X.pdf"
              download="Panduan_Pengkabelan_AWS_CR1000X.pdf"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh PDF
            </a>
          </div>
        </div>

        <div className="min-h-[65vh] flex-1 overflow-auto bg-zinc-200/70 p-2 sm:p-4 lg:min-h-0 dark:bg-zinc-950/60">
          <div className="flex min-h-full items-start justify-center">
            {imgSrc ? (
              <img
                src={imgSrc}
                alt={`Panduan Pengkabelan Halaman ${safePage}`}
                style={
                  zoom === 100
                    ? { transform: rot ? `rotate(${rot}deg)` : undefined }
                    : {
                        width: `${zoom}%`,
                        maxWidth: zoom < 100 ? `${Math.round((760 * zoom) / 100)}px` : `${Math.round((760 * zoom) / 100)}px`,
                        minWidth: zoom > 100 ? `${Math.round((360 * zoom) / 100)}px` : undefined,
                        transform: rot ? `rotate(${rot}deg)` : undefined,
                      }
                }
                className={`${zoom === 100 ? 'w-full max-w-[760px]' : 'max-w-none'} h-auto rounded-lg bg-white shadow-lg ring-1 ring-black/10 transition-all duration-200`}
              />
            ) : (
              <p className="py-12 text-sm text-zinc-500">Halaman tidak ditemukan.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
