import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ClipboardCopy, Plug, PlugZap, RefreshCw, Send, Terminal, Trash2, Usb, AlertTriangle } from 'lucide-react';
import { Btn, Card, Field, Select, TextInput } from './ui';

interface PortEntry {
  id: string;
  port: SerialPort;
  vid?: number;
  pid?: number;
  vendorName: string;
}

interface LogLine {
  id: number;
  dir: 'tx' | 'rx' | 'sys';
  time: string;
  text: string;
}

interface SerialParams {
  baudRate: number;
  dataBits: 7 | 8;
  parity: 'none' | 'even' | 'odd';
  stopBits: 1 | 2;
  dtrRts: boolean;
}

const VENDOR_MAP: Record<number, string> = {
  0x1c77: 'Campbell Scientific (CR1000X / CR300 / CR6)',
  0x0403: 'FTDI USB-to-Serial (Kabel RS232 / Service)',
  0x1a86: 'WCH CH340 / CH341 USB-Serial',
  0x067b: 'Prolific PL2303 USB-Serial',
  0x10c4: 'Silicon Labs CP210x USB-Serial',
  0x04d8: 'Microchip USB-Serial',
  0x2341: 'Arduino / CDC Serial',
  0x1b4f: 'SparkFun USB-Serial',
};

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const hex4 = (n?: number) => (n == null ? '----' : n.toString(16).toUpperCase().padStart(4, '0'));
const nowTime = () => new Date().toLocaleTimeString('id-ID', { hour12: false });

/** Format byte serial seperti Termite: ASCII tampil normal, byte kontrol (0x01, 0x02, 0x03, dll.) tampil sebagai [01][02][03] */
function formatRxBytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x0a || b === 0x0d || b === 0x09) {
      out += String.fromCharCode(b);
    } else if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    } else {
      out += `[${hex2(b)}]`;
    }
  }
  return out;
}

function describePort(port: SerialPort, idx: number): PortEntry {
  const info = port.getInfo();
  const vid = info.usbVendorId;
  const pid = info.usbProductId;
  const vendorName = vid != null ? VENDOR_MAP[vid] ?? `Perangkat USB Serial (VID 0x${hex4(vid)})` : 'Port Serial Sistem';
  return {
    id: `${vid ?? 'sys'}-${pid ?? '0'}-${idx}`,
    port,
    vid,
    pid,
    vendorName,
  };
}

const PTB_FORM_CMD = '#001 "PTB" ADDR #002 ERR " " 4.2 P " " P3H " " A3H " " P1 " " P2 " " P3 #003 CS4 #rn';

export default function UsbSerialPanel({ onOpenGuide }: { onOpenGuide?: (page: number) => void }) {
  const supported = typeof navigator !== 'undefined' && 'serial' in navigator && !!navigator.serial;
  const [ports, setPorts] = useState<PortEntry[]>([]);
  const [activePort, setActivePort] = useState<SerialPort | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [baudRate, setBaudRate] = useState(19200);
  const [dataBits, setDataBits] = useState<8 | 7>(8);
  const [parity, setParity] = useState<'none' | 'even' | 'odd'>('none');
  const [stopBits, setStopBits] = useState<1 | 2>(1);
  const [lineEnd, setLineEnd] = useState<'crlf' | 'cr' | 'lf' | 'none'>('crlf');
  const [dtrRts, setDtrRts] = useState(true);

  const [cmd, setCmd] = useState('');
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [copied, setCopied] = useState(false);
  const [txBytes, setTxBytes] = useState(0);
  const [rxBytes, setRxBytes] = useState(0);

  const activePortRef = useRef<SerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const writerRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  const logIdRef = useRef(0);

  const pushLog = useCallback((dir: LogLine['dir'], text: string) => {
    setLogs((prev) => [...prev.slice(-300), { id: ++logIdRef.current, dir, time: nowTime(), text }]);
  }, []);

  const refreshPorts = useCallback(async () => {
    if (!supported || !navigator.serial) return;
    try {
      const list = await navigator.serial.getPorts();
      setPorts(list.map((p, i) => describePort(p, i)));
    } catch {
      /* abaikan */
    }
  }, [supported]);

  const closeActivePort = useCallback(async (silent = false) => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    try {
      if (readerRef.current) {
        await readerRef.current.cancel().catch(() => {});
        try {
          readerRef.current.releaseLock();
        } catch {
          /* abaikan */
        }
        readerRef.current = null;
      }
      if (writerRef.current) {
        await writerRef.current.close().catch(() => {});
        try {
          writerRef.current.releaseLock();
        } catch {
          /* abaikan */
        }
        writerRef.current = null;
      }
      if (activePortRef.current) {
        await activePortRef.current.close().catch(() => {});
      }
    } finally {
      activePortRef.current = null;
      setConnected(false);
      setActivePort(null);
      if (!silent) pushLog('sys', 'Koneksi serial ditutup.');
    }
  }, [pushLog]);

  useEffect(() => {
    if (!supported || !navigator.serial) return;
    refreshPorts();
    const onConn = () => {
      pushLog('sys', 'Kabel USB Serial terdeteksi terhubung.');
      refreshPorts();
    };
    const onDisconn = (ev: Event) => {
      pushLog('sys', 'Kabel USB Serial dilepas.');
      const target = (ev as unknown as { target?: SerialPort }).target;
      if (target && target === activePortRef.current) {
        activePortRef.current = null;
        setConnected(false);
        setActivePort(null);
      }
      refreshPorts();
    };
    navigator.serial.addEventListener('connect', onConn);
    navigator.serial.addEventListener('disconnect', onDisconn);
    return () => {
      navigator.serial?.removeEventListener('connect', onConn);
      navigator.serial?.removeEventListener('disconnect', onDisconn);
    };
  }, [supported, refreshPorts, pushLog]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
      if (readerRef.current) readerRef.current.cancel().catch(() => {});
      if (activePortRef.current) activePortRef.current.close().catch(() => {});
    };
  }, []);

  const connectPort = useCallback(async (port: SerialPort, override?: Partial<SerialParams>) => {
    const params: SerialParams = {
      baudRate: override?.baudRate ?? baudRate,
      dataBits: override?.dataBits ?? dataBits,
      parity: override?.parity ?? parity,
      stopBits: override?.stopBits ?? stopBits,
      dtrRts: override?.dtrRts ?? dtrRts,
    };

    setError(null);
    if (activePortRef.current) {
      await closeActivePort(true);
    }
    setBusy(true);
    setTxBytes(0);
    setRxBytes(0);

    try {
      await port.open({
        baudRate: params.baudRate,
        dataBits: params.dataBits,
        parity: params.parity,
        stopBits: params.stopBits,
        flowControl: 'none',
      });

      // Samakan dengan perilaku Termite: aktifkan sinyal DTR & RTS saat port dibuka
      let signalNote = '';
      try {
        await port.setSignals({
          dataTerminalReady: params.dtrRts,
          requestToSend: params.dtrRts,
        });
        signalNote = params.dtrRts ? ' · DTR/RTS ON' : ' · DTR/RTS OFF';
      } catch {
        /* beberapa driver virtual tidak mendukung setSignals */
      }

      activePortRef.current = port;
      setActivePort(port);
      setConnected(true);
      pushLog('sys', `Terhubung (${params.baudRate} bps, ${params.dataBits}${params.parity[0].toUpperCase()}${params.stopBits}${signalNote}).`);

      if (port.writable) {
        writerRef.current = port.writable.getWriter();
      }
      if (port.readable) {
        const reader = port.readable.getReader();
        readerRef.current = reader;
        let buffer = '';

        const flushBuffer = () => {
          if (flushTimerRef.current !== null) {
            window.clearTimeout(flushTimerRef.current);
            flushTimerRef.current = null;
          }
          if (buffer.length > 0) {
            pushLog('rx', buffer);
            buffer = '';
          }
        };

        (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              if (value && value.length > 0) {
                setRxBytes((n) => n + value.length);
                buffer += formatRxBytes(value);
                const parts = buffer.split(/\r\n|\n|\r/);
                buffer = parts.pop() ?? '';
                parts.forEach((line) => {
                  if (line.length > 0) pushLog('rx', line);
                });

                // Flush sisa buffer tanpa newline (seperti prompt ">" atau "? " di PTB330)
                if (flushTimerRef.current !== null) {
                  window.clearTimeout(flushTimerRef.current);
                  flushTimerRef.current = null;
                }
                if (buffer.length > 0) {
                  flushTimerRef.current = window.setTimeout(flushBuffer, 90);
                }
              }
            }
          } catch (readErr) {
            if (activePortRef.current === port) {
              const msg = readErr instanceof Error ? readErr.message : String(readErr);
              if (!/cancel|closed/i.test(msg)) {
                pushLog('sys', `Pembacaan terhenti: ${msg}`);
              }
            }
          } finally {
            flushBuffer();
          }
        })();
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      if (/already open|Failed to open serial port/i.test(raw)) {
        setError('Port gagal dibuka. Pastikan LoggerNet, DevConfig, atau Termite tidak sedang memakai port COM ini.');
      } else {
        setError(raw);
      }
      activePortRef.current = null;
      setConnected(false);
      setActivePort(null);
    } finally {
      setBusy(false);
    }
  }, [baudRate, dataBits, parity, stopBits, dtrRts, closeActivePort, pushLog]);

  const applyParams = useCallback(async (next: Partial<SerialParams>, nextLineEnd?: 'crlf' | 'cr' | 'lf' | 'none') => {
    if (next.baudRate !== undefined) setBaudRate(next.baudRate);
    if (next.dataBits !== undefined) setDataBits(next.dataBits);
    if (next.parity !== undefined) setParity(next.parity);
    if (next.stopBits !== undefined) setStopBits(next.stopBits);
    if (next.dtrRts !== undefined) setDtrRts(next.dtrRts);
    if (nextLineEnd !== undefined) setLineEnd(nextLineEnd);

    // Jika sedang terhubung dan parameter port berubah, otomatis buka ulang port
    const port = activePortRef.current;
    if (port && connected) {
      const onlyDtrChanged =
        next.dtrRts !== undefined &&
        next.baudRate === undefined &&
        next.dataBits === undefined &&
        next.parity === undefined &&
        next.stopBits === undefined;

      if (onlyDtrChanged) {
        try {
          await port.setSignals({
            dataTerminalReady: next.dtrRts,
            requestToSend: next.dtrRts,
          });
          pushLog('sys', `Sinyal DTR/RTS diubah ke ${next.dtrRts ? 'ON' : 'OFF'}.`);
        } catch {
          /* abaikan */
        }
      } else if (
        next.baudRate !== undefined ||
        next.dataBits !== undefined ||
        next.parity !== undefined ||
        next.stopBits !== undefined
      ) {
        await connectPort(port, next);
      }
    }
  }, [connected, connectPort, pushLog]);

  const requestUsbPort = async () => {
    if (!supported || !navigator.serial) return;
    setError(null);
    try {
      const port = await navigator.serial.requestPort();
      await refreshPorts();
      const info = port.getInfo();
      const label = info.usbVendorId != null ? VENDOR_MAP[info.usbVendorId] ?? `VID 0x${hex4(info.usbVendorId)}` : 'Port Serial';
      pushLog('sys', `Port dipilih: ${label} (VID:${hex4(info.usbVendorId)} PID:${hex4(info.usbProductId)})`);
      await connectPort(port);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/No port selected/i.test(msg)) setError(msg);
    }
  };

  const sendText = async (text: string) => {
    if (!connected || !writerRef.current) return;
    const suffix = lineEnd === 'crlf' ? '\r\n' : lineEnd === 'cr' ? '\r' : lineEnd === 'lf' ? '\n' : '';
    try {
      const data = new TextEncoder().encode(text + suffix);
      await writerRef.current.write(data);
      setTxBytes((n) => n + data.length);
      pushLog('tx', text.length > 0 ? text : '(Enter)');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const copyLogs = async () => {
    const txt = logs.map((l) => `[${l.time}] ${l.dir.toUpperCase()}: ${l.text}`).join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* abaikan */
    }
  };

  return (
    <div className="flex flex-col lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[minmax(360px,0.85fr)_minmax(0,1.15fr)]">
      {/* Kiri: Deteksi Port & Pengaturan Serial */}
      <div className="min-w-0 space-y-4 border-black/5 p-3 sm:p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r dark:border-white/10">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Deteksi Port USB &amp; Serial</h2>
          <p className="text-xs text-zinc-600 sm:text-sm dark:text-zinc-300">
            Pindai kabel USB datalogger atau konverter USB-to-Serial yang terpasang di laptop, lalu uji komunikasi serial langsung dari browser.
          </p>
        </div>

        {!supported ? (
          <div className="flex gap-3 rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Browser ini belum mendukung Web Serial API</p>
              <p className="mt-1">Buka situs ini memakai <b>Google Chrome</b> atau <b>Microsoft Edge</b> di laptop Windows/macOS/Linux agar bisa mendeteksi port USB secara langsung.</p>
            </div>
          </div>
        ) : (
          <>
            <Card title="1. Perangkat USB / COM Terdeteksi" icon={<Usb className="h-4 w-4 text-blue-500" />}>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" icon={<Plug className="h-4 w-4" />} onClick={requestUsbPort}>
                  Deteksi / Pilih Port USB
                </Btn>
                <Btn icon={<RefreshCw className="h-4 w-4" />} onClick={refreshPorts}>
                  Segarkan
                </Btn>
                {connected && (
                  <Btn icon={<PlugZap className="h-4 w-4 text-rose-500" />} onClick={() => closeActivePort(false)}>
                    Putuskan
                  </Btn>
                )}
              </div>

              <div className="mt-3 space-y-2">
                {ports.length === 0 ? (
                  <p className="rounded-lg bg-black/[0.03] p-3 text-xs text-zinc-500 dark:bg-white/5 dark:text-zinc-400">
                    Belum ada port yang diizinkan. Klik <b>Deteksi / Pilih Port USB</b> di atas untuk memunculkan daftar port COM/USB di laptop Anda.
                  </p>
                ) : (
                  ports.map((p) => {
                    const isAct = activePort === p.port && connected;
                    return (
                      <div
                        key={p.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 transition ${
                          isAct
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-black/10 bg-white/60 dark:border-white/10 dark:bg-white/5'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-zinc-900 sm:text-sm dark:text-white">{p.vendorName}</div>
                          <div className="font-mono text-[11px] text-zinc-500">
                            VID: 0x{hex4(p.vid)} · PID: 0x{hex4(p.pid)}
                          </div>
                        </div>
                        {isAct ? (
                          <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">Terhubung</span>
                        ) : (
                          <Btn disabled={busy} onClick={() => connectPort(p.port)}>Hubungkan</Btn>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {error && (
                <div className="mt-3 rounded-lg border border-rose-300/60 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
                  {error}
                </div>
              )}
            </Card>

            <Card title="2. Parameter Koneksi Serial" icon={<Terminal className="h-4 w-4 text-blue-500" />}>
              <div className="mb-3 flex flex-wrap gap-2">
                <Btn
                  disabled={busy}
                  onClick={() => applyParams({ baudRate: 19200, dataBits: 8, parity: 'none', stopBits: 1, dtrRts: true }, 'crlf')}
                >
                  Service PTB330 (19200 8N1)
                </Btn>
                <Btn
                  disabled={busy}
                  onClick={() => applyParams({ baudRate: 4800, dataBits: 7, parity: 'even', stopBits: 1, dtrRts: true }, 'crlf')}
                >
                  RS232 Bawaan PTB330 (4800 7E1)
                </Btn>
                <Btn
                  disabled={busy}
                  onClick={() => applyParams({ baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1, dtrRts: true }, 'crlf')}
                >
                  PTB330 / Logger (9600 8N1)
                </Btn>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Baud Rate">
                  <Select
                    value={baudRate}
                    onChange={(v) => applyParams({ baudRate: Number(v) })}
                    options={[
                      { value: 4800, label: '4800 bps' },
                      { value: 9600, label: '9600 bps' },
                      { value: 19200, label: '19200 bps' },
                      { value: 38400, label: '38400 bps' },
                      { value: 115200, label: '115200 bps' },
                    ]}
                  />
                </Field>
                <Field label="Data Bits">
                  <Select
                    value={dataBits}
                    onChange={(v) => applyParams({ dataBits: Number(v) as 7 | 8 })}
                    options={[
                      { value: 8, label: '8 bit' },
                      { value: 7, label: '7 bit' },
                    ]}
                  />
                </Field>
                <Field label="Parity">
                  <Select
                    value={parity}
                    onChange={(v) => applyParams({ parity: v as 'none' | 'even' | 'odd' })}
                    options={[
                      { value: 'none', label: 'None (N)' },
                      { value: 'even', label: 'Even (E)' },
                      { value: 'odd', label: 'Odd (O)' },
                    ]}
                  />
                </Field>
                <Field label="Akhiran Baris">
                  <Select
                    value={lineEnd}
                    onChange={(v) => setLineEnd(v as 'crlf' | 'cr' | 'lf' | 'none')}
                    options={[
                      { value: 'crlf', label: 'CR + LF' },
                      { value: 'cr', label: 'CR saja' },
                      { value: 'lf', label: 'LF saja' },
                      { value: 'none', label: 'Tanpa akhiran' },
                    ]}
                  />
                </Field>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/[0.03] px-3 py-2 text-xs dark:bg-white/5">
                <label className="flex cursor-pointer items-center gap-2 text-zinc-700 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={dtrRts}
                    onChange={(e) => applyParams({ dtrRts: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-blue-600"
                  />
                  <span>Aktifkan sinyal DTR / RTS (sama seperti Termite)</span>
                </label>
                {connected && (
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    Auto-reconnect aktif
                  </span>
                )}
              </div>

              {onOpenGuide && (
                <button
                  onClick={() => onOpenGuide(12)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-sky-400"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Buka Panduan Seting Service Port PTB330 (Hal. 12)
                </button>
              )}
              <p className="mt-2 text-[11px] text-zinc-500">
                Catatan: Satu port COM hanya bisa dipakai satu aplikasi dalam satu waktu. Tutup koneksi di LoggerNet, DevConfig, atau Termite sebelum menghubungkan di sini.
              </p>
            </Card>
          </>
        )}
      </div>

      {/* Kanan: Mini Serial Terminal */}
      <div className="flex min-w-0 flex-col border-t border-black/10 p-3 sm:p-5 lg:min-h-0 lg:border-t-0 dark:border-white/10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            <Terminal className="h-4 w-4 text-blue-500" />
            <span>Serial Monitor</span>
            {connected && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {baudRate} {dataBits}{parity[0].toUpperCase()}{stopBits} · TX {txBytes}B / RX {rxBytes}B
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Btn icon={copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <ClipboardCopy className="h-3.5 w-3.5" />} disabled={logs.length === 0} onClick={copyLogs}>
              {copied ? 'Tersalin' : 'Salin Log'}
            </Btn>
            <Btn icon={<Trash2 className="h-3.5 w-3.5" />} disabled={logs.length === 0} onClick={() => setLogs([])}>
              Bersihkan
            </Btn>
          </div>
        </div>

        {/* Tombol cepat PTB330 */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-500">Perintah cepat PTB330:</span>
          <button
            disabled={!connected}
            onClick={() => sendText('')}
            title="Kirim Enter kosong untuk memancing prompt >"
            className="rounded-md bg-black/[0.05] px-2 py-1 font-mono text-[11px] text-zinc-700 transition hover:bg-blue-500/15 disabled:opacity-40 dark:bg-white/10 dark:text-zinc-200"
          >
            Enter
          </button>
          {['open', '?', 'SERI', 'SERI 9600 N 8 1', 'SMODE RUN', 'INTV 1 s', 'SEND'].map((c) => (
            <button
              key={c}
              disabled={!connected}
              onClick={() => sendText(c)}
              className="rounded-md bg-black/[0.05] px-2 py-1 font-mono text-[11px] text-zinc-700 transition hover:bg-blue-500/15 disabled:opacity-40 dark:bg-white/10 dark:text-zinc-200"
            >
              {c}
            </button>
          ))}
          <button
            disabled={!connected}
            onClick={() => sendText(PTB_FORM_CMD)}
            title={PTB_FORM_CMD}
            className="rounded-md bg-blue-500/15 px-2 py-1 font-mono text-[11px] font-medium text-blue-700 transition hover:bg-blue-500/25 disabled:opacity-40 dark:text-sky-300"
          >
            Set FORM Standar
          </button>
        </div>

        {connected && txBytes > 0 && rxBytes === 0 && (
          <div className="mb-2 flex gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Data terkirim (TX {txBytes}B), tetapi belum ada balasan (RX 0B). Coba ganti preset ke <b>4800 7E1</b> (RS232 bawaan PTB330), <b>9600 8N1</b>, atau <b>19200 8N1</b> (Service Port) — port akan otomatis dibuka ulang. Jika tetap kosong, cek daya PTB330 atau posisi kabel TX/RX.
            </span>
          </div>
        )}

        <div className="min-h-[280px] max-h-[55vh] flex-1 overflow-auto rounded-xl border border-black/10 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200 lg:max-h-none">
          {logs.length === 0 ? (
            <p className="text-zinc-500">Belum ada data serial. Hubungkan port USB untuk mulai memantau.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="whitespace-pre-wrap break-all">
                <span className="mr-2 text-zinc-500">[{l.time}]</span>
                <span
                  className={
                    l.dir === 'tx'
                      ? 'font-semibold text-sky-400'
                      : l.dir === 'sys'
                      ? 'italic text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {l.dir === 'tx' ? '> ' : l.dir === 'rx' ? '' : '* '}
                  {l.text}
                </span>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!connected) return;
            sendText(cmd);
            setCmd('');
          }}
          className="mt-3 flex gap-2"
        >
          <TextInput
            value={cmd}
            disabled={!connected}
            onChange={(e) => setCmd(e.target.value)}
            placeholder={connected ? 'Ketik perintah (atau langsung Enter untuk memancing prompt >)...' : 'Hubungkan port terlebih dahulu...'}
            className="font-mono text-xs"
          />
          <Btn variant="primary" disabled={!connected} icon={<Send className="h-3.5 w-3.5" />}>
            Kirim
          </Btn>
        </form>
      </div>
    </div>
  );
}
