'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Image as ImageIcon, Ruler } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { PRINT_PAPER_FORMATS } from '@/lib/exportPresets';

export default function PrintSizeCalculatorPage() {
  const [calcMode, setCalcMode] = useState<'image-to-print' | 'print-to-pixels'>(
    'image-to-print'
  );
  const [imgW, setImgW] = useState(4032);
  const [imgH, setImgH] = useState(3024);
  const [printW, setPrintW] = useState(18);
  const [printH, setPrintH] = useState(24);
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [targetPpi, setTargetPpi] = useState(300);
  const [selectedPreset, setSelectedPreset] = useState<string>('18x24');
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);

  const printWIn = unit === 'in' ? printW : printW / 2.54;
  const printHIn = unit === 'in' ? printH : printH / 2.54;

  const effectivePpi = useMemo(() => {
    if (printWIn <= 0 || printHIn <= 0) return 0;
    // Match orientation automatically so users don't get penalized for portrait vs landscape
    const pLong = Math.max(printWIn, printHIn);
    const pShort = Math.min(printWIn, printHIn);
    const iLong = Math.max(imgW, imgH);
    const iShort = Math.min(imgW, imgH);
    return Math.round(Math.min(iLong / pLong, iShort / pShort));
  }, [imgW, imgH, printWIn, printHIn]);

  const qualityBand = useMemo(() => {
    if (effectivePpi >= 240)
      return {
        label: 'Excellent',
        summary: 'Gallery & close-viewing print quality',
        color: 'text-emerald-600',
        pct: Math.min(100, Math.round((effectivePpi / 320) * 100)),
      };
    if (effectivePpi >= 150)
      return {
        label: 'Good',
        summary: 'Good for a framed wall poster',
        color: 'text-amber-600',
        pct: Math.min(82, Math.round((effectivePpi / 320) * 100)),
      };
    return {
      label: 'Low',
      summary: 'Visible softness up close — export higher resolution',
      color: 'text-rose-600',
      pct: Math.max(8, Math.round((effectivePpi / 320) * 100)),
    };
  }, [effectivePpi]);

  const requiredPixels = useMemo(
    () => ({
      w: Math.round(printWIn * targetPpi),
      h: Math.round(printHIn * targetPpi),
    }),
    [printWIn, printHIn, targetPpi]
  );

  const applyPaperPreset = (id: string) => {
    const p = PRINT_PAPER_FORMATS.find((f) => f.id === id);
    if (!p) return;
    setSelectedPreset(id);
    if (unit === 'in') {
      setPrintW(p.widthIn);
      setPrintH(p.heightIn);
    } else {
      setPrintW(p.widthCm);
      setPrintH(p.heightCm);
    }
  };

  const toggleUnit = (next: 'in' | 'cm') => {
    if (next === unit) return;
    if (next === 'cm') {
      setPrintW(Number((printW * 2.54).toFixed(1)));
      setPrintH(Number((printH * 2.54).toFixed(1)));
    } else {
      setPrintW(Number((printW / 2.54).toFixed(2)));
      setPrintH(Number((printH / 2.54).toFixed(2)));
    }
    setUnit(next);
  };

  const handleInspectLocalFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgW(img.naturalWidth);
      setImgH(img.naturalHeight);
      setLoadedFileName(`${file.name} (${img.naturalWidth} × ${img.naturalHeight} px)`);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-neutral-950">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-6 py-14 sm:px-10">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
          <Ruler className="h-3.5 w-3.5" />
          <span>Free print tool</span>
        </div>
        <h1 className="mt-2 font-serif text-4xl font-black tracking-tight sm:text-5xl">
          Poster &amp; Image Print Size Calculator
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-neutral-600">
          Convert pixels to poster size, check effective PPI/DPI, or find the exact pixels needed for A4, A3, A2, 18 × 24, and 24 × 36 prints.
        </p>

        {/* Calculator Card */}
        <section className="mt-8 rounded-3xl border border-black/10 bg-white p-6 shadow-sm sm:p-8">
          {/* Mode Tabs */}
          <div className="inline-flex rounded-xl bg-neutral-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCalcMode('image-to-print')}
              className={`rounded-lg px-4 py-2 transition ${
                calcMode === 'image-to-print'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              Image → print
            </button>
            <button
              type="button"
              onClick={() => setCalcMode('print-to-pixels')}
              className={`rounded-lg px-4 py-2 transition ${
                calcMode === 'print-to-pixels'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              Print → pixels
            </button>
          </div>

          {calcMode === 'image-to-print' ? (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-600">
                    Image dimensions (px)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={imgW}
                      onChange={(e) => setImgW(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <span className="text-neutral-400">×</span>
                    <input
                      type="number"
                      min={1}
                      value={imgH}
                      onChange={(e) => setImgH(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <span className="text-xs text-neutral-500">px</span>
                  </div>

                  {/* Inspect local file */}
                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-black/15 bg-neutral-50 px-3 py-2 text-xs text-neutral-600 hover:border-black/35">
                    <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {loadedFileName ?? 'Inspect a local image file (stays in your browser)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleInspectLocalFile(f);
                      }}
                    />
                  </label>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-600">
                    Target print size
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={printW}
                      onChange={(e) => {
                        setPrintW(Number(e.target.value) || 0);
                        setSelectedPreset('');
                      }}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <span className="text-neutral-400">×</span>
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={printH}
                      onChange={(e) => {
                        setPrintH(Number(e.target.value) || 0);
                        setSelectedPreset('');
                      }}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <select
                      value={unit}
                      onChange={(e) => toggleUnit(e.target.value as 'in' | 'cm')}
                      className="rounded-xl border border-black/15 bg-white px-2.5 py-2.5 text-xs font-semibold outline-none"
                    >
                      <option value="in">in</option>
                      <option value="cm">cm</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Effective PPI Gauge */}
              <div className="rounded-2xl border border-black/8 bg-[#fafaf8] p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className={`text-xs font-bold ${qualityBand.color}`}>
                      {effectivePpi} PPI · {qualityBand.label}
                    </div>
                    <div className="mt-1 font-serif text-2xl font-bold">
                      {qualityBand.summary}
                    </div>
                  </div>
                  <div className="font-mono text-xs text-neutral-500">
                    {printWIn.toFixed(1)} × {printHIn.toFixed(1)} in ({(printWIn * 2.54).toFixed(1)} × {(printHIn * 2.54).toFixed(1)} cm)
                  </div>
                </div>

                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                    <div
                      className="h-full rounded-full bg-neutral-950 transition-all duration-300"
                      style={{ width: `${qualityBand.pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[11px] text-neutral-500">
                    <span>Low (&lt;150 PPI)</span>
                    <span>Good (150–240 PPI)</span>
                    <span>Excellent (240–300+ PPI)</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-600">
                    Print dimensions
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={printW}
                      onChange={(e) => {
                        setPrintW(Number(e.target.value) || 0);
                        setSelectedPreset('');
                      }}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <span className="text-neutral-400">×</span>
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={printH}
                      onChange={(e) => {
                        setPrintH(Number(e.target.value) || 0);
                        setSelectedPreset('');
                      }}
                      className="w-full rounded-xl border border-black/15 px-3 py-2.5 font-mono text-sm outline-none focus:border-neutral-950"
                    />
                    <select
                      value={unit}
                      onChange={(e) => toggleUnit(e.target.value as 'in' | 'cm')}
                      className="rounded-xl border border-black/15 bg-white px-2.5 py-2.5 text-xs font-semibold outline-none"
                    >
                      <option value="in">in</option>
                      <option value="cm">cm</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-600">
                    Target print PPI
                  </label>
                  <div className="flex items-center gap-2">
                    {[150, 240, 300].map((ppi) => (
                      <button
                        key={ppi}
                        type="button"
                        onClick={() => setTargetPpi(ppi)}
                        className={`flex-1 rounded-xl border py-2.5 font-mono text-xs font-semibold transition ${
                          targetPpi === ppi
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-black/14 hover:border-black/35'
                        }`}
                      >
                        {ppi} PPI
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-black/8 bg-[#fafaf8] p-5">
                <div className="text-xs font-semibold text-neutral-500">
                  Required pixel dimensions at {targetPpi} PPI
                </div>
                <div className="mt-1 font-mono text-3xl font-bold">
                  {requiredPixels.w.toLocaleString()} × {requiredPixels.h.toLocaleString()} px
                </div>
                <p className="mt-1.5 text-xs text-neutral-500">
                  {Math.max(requiredPixels.w, requiredPixels.h) <= 8000
                    ? 'Fits directly inside EveryCityMap Studio’s 8000px native PNG export.'
                    : 'Use 240 PPI or 8000px Studio export for large wall-distance viewing.'}
                </p>
              </div>
            </div>
          )}

          {/* Quick Paper Presets */}
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRINT_PAPER_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => applyPaperPreset(f.id)}
                className={`rounded-xl border px-3 py-2.5 text-center transition ${
                  selectedPreset === f.id
                    ? 'border-neutral-950 bg-neutral-100 font-semibold'
                    : 'border-black/10 hover:border-black/30'
                }`}
              >
                <div className="text-xs font-bold">{f.name}</div>
                <div className="mt-0.5 text-[11px] text-neutral-500">
                  {unit === 'in' ? f.labelImperial : f.labelMetric}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 300 PPI Reference Table */}
        <section className="mt-12">
          <p className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            300 PPI quick reference
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold">
            Common poster sizes in pixels at 300 PPI
          </h2>

          <div className="mt-5 overflow-hidden rounded-2xl border border-black/10 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/8 bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Size</th>
                  <th className="px-5 py-3 font-semibold">Print dimensions</th>
                  <th className="px-5 py-3 font-semibold">Required pixels (300 PPI)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {PRINT_PAPER_FORMATS.map((f) => (
                  <tr key={f.id} className="hover:bg-neutral-50/70">
                    <td className="px-5 py-3 font-bold">{f.name}</td>
                    <td className="px-5 py-3 text-neutral-600">
                      {f.labelMetric} · {f.labelImperial}
                    </td>
                    <td className="px-5 py-3 font-mono font-medium">
                      {f.px300W.toLocaleString()} × {f.px300H.toLocaleString()} px
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 flex items-center justify-between rounded-2xl border border-black/10 bg-white p-6">
            <div>
              <div className="font-serif text-lg font-bold">
                Ready to design your city map poster?
              </div>
              <p className="mt-0.5 text-xs text-neutral-600">
                Frame any city in 2D or 3D and export watermark-free up to 8000px.
              </p>
            </div>
            <Link
              href="/studio/shanghai"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>Open Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
