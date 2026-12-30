/**
 * [INPUT]: 依赖 lucide-react、./I18nProvider 的 useI18n 与 @/lib/exportTiers 的 ExportTier
 * [OUTPUT]: 对外提供 ExportTierPanel，作为平面导出与 3D 剖面导出 Step 2 右栏共享的三档规格、解锁横幅与主下载按钮壳层
 * [POS]: components 的共享导出壳层，被 ExportStudioOverlay 与 deconstruct/DeconstructExportOverlay 共同复用，消除双份导出 UI 维护
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { ReactNode } from 'react';
import { ArrowUpRight, Check, Download, Loader2, Sparkles, TreePine } from 'lucide-react';
import type { ExportTier } from '@/lib/exportTiers';
import { useI18n } from './I18nProvider';

export interface ExportTierDimsMap {
  '1080p': { width: number; height: number };
  print: { width: number; height: number };
  '8k': { width: number; height: number };
}

export interface ExportTierPanelProps {
  variant: 'flat' | '3d';
  cityName: string;
  presetName: string;
  tierDims: ExportTierDimsMap;
  quality: ExportTier;
  onSelectQuality: (q: ExportTier) => void;
  busy: boolean;
  busyLabel: string;
  onDownload: () => void;
  onOpenCompare: () => void;
  /** 可选底部扩展卡（例如 3D 透明分层 PNG 压缩包 .ZIP 按钮） */
  extraFooter?: ReactNode;
}

export function ExportTierPanel({
  variant,
  cityName,
  presetName,
  tierDims,
  quality,
  onSelectQuality,
  busy,
  busyLabel,
  onDownload,
  onOpenCompare,
  extraFooter,
}: ExportTierPanelProps) {
  const { m, fmt } = useI18n();
  const tier2Desc = variant === 'flat' ? m.export.tier2DescFlat : m.export.tier2Desc3d;
  const tier3Desc = variant === 'flat' ? m.export.tier3DescFlat : m.export.tier3Desc3d;

  return (
    <div className="flex flex-col justify-between gap-3 md:col-span-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/85 via-teal-50/55 to-emerald-50/70 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-950">
            <TreePine className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span className="truncate">{m.export.holidayBannerText}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100/95 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            <Sparkles className="h-3 w-3" />
            <span>{m.export.free100Badge}</span>
          </span>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onSelectQuality('1080p')}
            className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
              quality === '1080p'
                ? 'border-2 border-neutral-950 bg-white'
                : 'border-black/12 bg-white hover:border-black/28'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                {m.export.tier1Title}
              </span>
              <span className="rounded-md bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800">
                {m.common.free}
              </span>
            </div>
            <p className="m-0 text-xs leading-relaxed text-neutral-500">
              {fmt(m.export.tier1Desc, {
                preset: presetName,
                w: tierDims['1080p'].width,
                h: tierDims['1080p'].height,
              })}
            </p>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onSelectQuality('print')}
            className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
              quality === 'print'
                ? 'border-2 border-neutral-950 bg-white'
                : 'border-black/12 bg-white hover:border-black/28'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                {m.export.tier2Title}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full border border-black/12 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                  {m.export.noAccountNeeded}
                </span>
                <span className="text-sm font-bold text-neutral-950">{m.common.free}</span>
              </div>
            </div>
            <p className="m-0 text-xs leading-relaxed text-neutral-500">
              {fmt(tier2Desc, {
                city: cityName,
                preset: presetName,
                w: tierDims.print.width,
                h: tierDims.print.height,
              })}
            </p>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onSelectQuality('8k')}
            className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
              quality === '8k'
                ? 'border-2 border-neutral-950 bg-white'
                : 'border-black/12 bg-white hover:border-black/28'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-neutral-950">
                <Sparkles className="h-4 w-4 shrink-0 text-neutral-800" />
                <span>{m.export.tier3Title}</span>
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {m.export.bestFor8k}
                </span>
                <span className="text-sm font-bold text-neutral-950">{m.common.free}</span>
              </div>
            </div>
            <p className="m-0 text-xs leading-relaxed text-neutral-500">
              {fmt(tier3Desc, { w: tierDims['8k'].width, h: tierDims['8k'].height })}
            </p>
          </button>
        </div>
      </div>

      <div className="space-y-3 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={onDownload}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-65"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : quality === '1080p' ? (
            <Download className="h-4 w-4" />
          ) : quality === 'print' ? (
            <Check className="h-4 w-4" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>
            {busy
              ? busyLabel
              : quality === '1080p'
                ? m.export.btnDownload1080p
                : quality === 'print'
                  ? m.export.btnDownload300dpi
                  : m.export.btnDownload8k}
          </span>
        </button>

        <div className="flex items-center justify-between px-1 text-xs text-neutral-500">
          <span>{m.export.noPaymentSub}</span>
          <button
            type="button"
            disabled={busy}
            onClick={onOpenCompare}
            className="inline-flex items-center gap-1 font-medium text-neutral-600 transition hover:text-neutral-950 disabled:opacity-50"
          >
            <span>{m.export.compareAllPlans}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {extraFooter}
      </div>
    </div>
  );
}
