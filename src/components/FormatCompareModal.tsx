'use client';

import { Check, FileArchive, Grid2x2, Sparkles, X } from 'lucide-react';

export interface FormatCompareModalProps {
  open: boolean;
  onClose: () => void;
  cityName: string;
  presetName: string;
  dims1080: string;
  dimsPrint: string;
  dims8k: string;
  selectedQuality: '1080p' | 'print' | '8k';
  onSelectQuality: (q: '1080p' | 'print' | '8k') => void;
  onDownloadZip?: () => void;
  onDownloadUnfolded?: () => void;
}

/**
 * Clean local export comparison modal opened via "Compare all plans ↗" in Step 2 Download,
 * detailing 1080p, Native 300 DPI Print HD, 8K Ultra HD, and 6 Transparent PNG Layers (.ZIP) —
 * all 100% free and rendered locally with zero paywalls.
 */
export function FormatCompareModal({
  open,
  onClose,
  cityName,
  presetName,
  dims1080,
  dimsPrint,
  dims8k,
  selectedQuality,
  onSelectQuality,
  onDownloadZip,
  onDownloadUnfolded,
}: FormatCompareModalProps) {
  if (!open) return null;

  const tiers = [
    {
      id: '1080p' as const,
      title: 'Social Preview · 1080p',
      badge: 'Free',
      dims: dims1080,
      watermark: 'Subtle signature',
      features: [
        'Instant 1080p preview render',
        'Ready for X, RedNote, Threads & decks',
        'Includes Holiday Card Frames & Title options',
      ],
    },
    {
      id: 'print' as const,
      title: 'Single City · 300 DPI HD',
      badge: 'No account needed',
      dims: dimsPrint,
      watermark: 'Watermark-free',
      features: [
        `Exact native ${presetName} print resolution`,
        'Crisp vector typography & layer callouts',
        'Zero watermark · Unlimited local exports',
      ],
    },
    {
      id: '8k' as const,
      title: 'City Pass · 8K Master',
      badge: 'Best detail',
      dims: dims8k,
      watermark: 'Watermark-free',
      features: [
        'True tiled 8000px archival WebGL render',
        'All cities, 3D Stack, Cascade & Unfold 6',
        '8K wall prints, Holiday frames & flat 8K maps',
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Compare export formats"
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4">
          <div>
            <h3 className="text-base font-bold tracking-tight">
              Compare All Export Formats · {cityName}
            </h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              Every format &amp; resolution up to 8000px is 100% free and rendered locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 p-6 md:grid-cols-3">
          {tiers.map((t) => {
            const active = selectedQuality === t.id;
            return (
              <div
                key={t.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  active
                    ? 'border-2 border-neutral-950 bg-neutral-50/50'
                    : 'border-black/12 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-950">
                      {t.id === '8k' && <Sparkles className="h-3.5 w-3.5" />}
                      {t.title}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-lg font-bold text-neutral-950">Free</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        t.id === '8k'
                          ? 'bg-neutral-950 text-white'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      {t.badge}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-medium text-neutral-700">
                    {t.dims}
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-700">
                    {t.watermark}
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-black/8 pt-3 text-[11px] text-neutral-600">
                    {t.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectQuality(t.id);
                    onClose();
                  }}
                  className={`mt-4 w-full rounded-full py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-neutral-950 text-white'
                      : 'border border-black/15 bg-white text-neutral-900 hover:bg-neutral-100'
                  }`}
                >
                  {active ? 'Selected' : 'Use this format'}
                </button>
              </div>
            );
          })}
        </div>

        {(onDownloadZip || onDownloadUnfolded) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/8 bg-neutral-50/70 px-6 py-3.5">
            <span className="text-xs font-medium text-neutral-600">
              Designer &amp; Figma Packs (Included Free):
            </span>
            <div className="flex items-center gap-2">
              {onDownloadZip && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDownloadZip();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/14 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100"
                >
                  <FileArchive className="h-3.5 w-3.5" />
                  <span>6 Transparent PNG Layers (.ZIP)</span>
                </button>
              )}
              {onDownloadUnfolded && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDownloadUnfolded();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/14 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100"
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                  <span>Unfolded 2×3 PNG</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
