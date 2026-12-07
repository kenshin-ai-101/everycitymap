'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Download, Link2, X } from 'lucide-react';
import {
  renderShareCardFromCanvas,
  triggerDataUrlDownload,
} from '@/lib/exportEngine';
import type { ThemeId } from '@/lib/types';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  getCanvas: () => HTMLCanvasElement | null;
  citySlug: string;
  cityName: string;
  country: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  shareUrl: string;
}

export function ShareModal({
  open,
  onClose,
  getCanvas,
  citySlug,
  cityName,
  country,
  themeId,
  lat,
  lng,
  shareUrl,
}: ShareModalProps) {
  const [showLocation, setShowLocation] = useState(true);
  const [showCoordinates, setShowCoordinates] = useState(true);
  const [authorName, setAuthorName] = useState('');
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const canvas = getCanvas();
    if (!canvas) return;
    const url = renderShareCardFromCanvas(canvas, {
      cityName,
      country,
      themeId,
      lat,
      lng,
      showLocation,
      showCoordinates,
      authorName,
    });
    setCardUrl(url);
  }, [
    open,
    getCanvas,
    cityName,
    country,
    themeId,
    lat,
    lng,
    showLocation,
    showCoordinates,
    authorName,
  ]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4">
          <h2 className="font-serif text-base font-bold">Share this map</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12">
          {/* Card Preview */}
          <div className="flex items-center justify-center rounded-xl bg-neutral-100 p-3 md:col-span-7">
            {cardUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cardUrl}
                alt={`${cityName} share card`}
                className="w-full rounded-lg border border-black/10 shadow-md"
              />
            ) : (
              <div className="py-20 text-xs text-neutral-500">
                Preparing share card…
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={showLocation}
                  onChange={(e) => setShowLocation(e.target.checked)}
                  className="h-4 w-4 accent-neutral-950"
                />
                <span>Show city &amp; country</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={showCoordinates}
                  onChange={(e) => setShowCoordinates(e.target.checked)}
                  className="h-4 w-4 accent-neutral-950"
                />
                <span>Show coordinates</span>
              </label>

              <div className="pt-1">
                <label className="mb-1 block text-[11px] text-neutral-500">
                  Add your signature (optional)
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Your name or handle…"
                  className="w-full rounded-xl border border-black/14 px-3 py-2 text-xs outline-none focus:border-neutral-950"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {/* Interactive URL copy box */}
              <div>
                <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-neutral-500">
                  <Link2 className="h-3 w-3" />
                  <span>Interactive view link (restores camera &amp; theme)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 truncate rounded-xl border border-black/12 bg-neutral-50 px-2.5 py-2 font-mono text-[11px] text-neutral-600 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-black/15 px-3 py-2 text-xs font-semibold hover:bg-neutral-100"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!cardUrl}
                onClick={() =>
                  cardUrl &&
                  triggerDataUrlDownload(
                    cardUrl,
                    `everycitymap-${citySlug}-${themeId}-card.png`
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save share card PNG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
