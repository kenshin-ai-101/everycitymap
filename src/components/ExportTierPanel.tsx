/**
 * [INPUT]: 依赖 lucide-react、./PosterMockupPreview、./I18nProvider 的 useI18n 与 @/lib/exportTiers 的 ExportTier
 * [OUTPUT]: 对外提供 ExportTierPanel（三档规格卡与主下载栏）与 ExportStep2ModalShell（Step 2 导出弹窗共享外壳与含实景装裱切换的左侧预览壳）
 * [POS]: components 的 Step 2 共享导出壳层，被 ExportStudioOverlay 与 deconstruct/DeconstructExportOverlay 共同复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Crop,
  Download,
  FileText,
  Loader2,
  PenTool,
  Sparkles,
  TreePine,
  X,
} from 'lucide-react';
import type { ExportTier } from '@/lib/exportTiers';
import { useI18n } from './I18nProvider';
import { PosterMockupPreview } from './PosterMockupPreview';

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
  onDownloadPdf?: () => void;
  onDownloadSvg?: () => void;
  svgPrintMarks?: boolean;
  onToggleSvgPrintMarks?: () => void;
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
  onDownloadPdf,
  onDownloadSvg,
  svgPrintMarks = false,
  onToggleSvgPrintMarks,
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

        {(onDownloadPdf || onDownloadSvg) && (
          <div className={onDownloadPdf && onDownloadSvg ? 'grid grid-cols-2 gap-2' : ''}>
            {onDownloadPdf && (
              <button
                type="button"
                disabled={busy}
                data-testid="download-print-pdf-btn"
                onClick={onDownloadPdf}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-black/14 bg-white px-3 py-2.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-55"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{m.export.btnDownloadPdf}</span>
              </button>
            )}
            {onDownloadSvg && (
              <button
                type="button"
                disabled={busy}
                data-testid="download-vector-svg-btn"
                onClick={onDownloadSvg}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-black/14 bg-white px-3 py-2.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-55"
              >
                <PenTool className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{m.export.btnDownloadSvg}</span>
              </button>
            )}
          </div>
        )}

        {(onDownloadPdf || onDownloadSvg) && onToggleSvgPrintMarks && (
          <button
            type="button"
            disabled={busy}
            data-testid="svg-print-marks-toggle"
            aria-pressed={svgPrintMarks}
            onClick={onToggleSvgPrintMarks}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition disabled:opacity-50 ${
              svgPrintMarks
                ? 'border-neutral-950 bg-neutral-950/6 text-neutral-950'
                : 'border-black/10 bg-neutral-50/70 text-neutral-600 hover:border-black/22 hover:text-neutral-950'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Crop className="h-3.5 w-3.5 shrink-0" />
              <span>{m.export.svgPrintMarksLabel}</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                svgPrintMarks ? 'bg-neutral-950 text-white' : 'bg-black/8 text-neutral-500'
              }`}
            >
              {svgPrintMarks ? '3mm ON' : 'OFF'}
            </span>
          </button>
        )}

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

export interface ExportStep2ModalShellProps {
  ariaLabel: string;
  heading: string;
  presetName: string;
  previewUrl: string | null;
  previewAlt: string;
  busy: boolean;
  progress: number;
  statusText: string;
  /** 是否在无预览图时也叠放进度蒙层（3D 导出为 true，平面导出仅在有预览图时叠放） */
  showProgressWithoutPreview?: boolean;
  onBackToStep1: () => void;
  onClose: () => void;
  bottomLeft?: ReactNode;
  rightPanel: ReactNode;
}

export function ExportStep2ModalShell({
  ariaLabel,
  heading,
  presetName,
  previewUrl,
  previewAlt,
  busy,
  progress,
  statusText,
  showProgressWithoutPreview = false,
  onBackToStep1,
  onClose,
  bottomLeft,
  rightPanel,
}: ExportStep2ModalShellProps) {
  const { m, fmt } = useI18n();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        <div className="flex items-center justify-between px-7 pt-5 pb-2">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={busy}
              onClick={onBackToStep1}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1 font-medium text-neutral-600 transition hover:border-black/25 hover:bg-neutral-50 hover:text-neutral-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{fmt(m.export.step1Frame, { preset: presetName })}</span>
            </button>
            <span className="text-neutral-400">→</span>
            <span className="rounded-full bg-neutral-950 px-3.5 py-1 font-semibold text-white">
              {m.export.step2Download}
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-baseline justify-between px-7 pt-2 pb-1">
          <h2 className="text-[22px] font-bold tracking-tight text-neutral-950">{heading}</h2>
          <span className="text-xl font-bold tracking-tight text-neutral-950">{m.common.free}</span>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-7 overflow-y-auto px-7 pt-3 pb-7 md:grid-cols-12">
          <div className="flex flex-col justify-between md:col-span-6">
            <div className="relative flex min-h-[340px] flex-1 items-center justify-center py-2">
              {previewUrl ? (
                <PosterMockupPreview
                  previewUrl={previewUrl}
                  previewAlt={previewAlt}
                  heading={heading}
                  presetName={presetName}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="h-5 w-5 animate-spin text-neutral-800" />
                  <span>{statusText || m.export.generatingPreview}</span>
                </div>
              )}
              {busy && (showProgressWithoutPreview || previewUrl) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-white/85 p-4 text-center backdrop-blur-xs">
                  <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
                  <div className="mt-2 text-xs font-semibold text-neutral-900">{statusText}</div>
                  <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-neutral-200">
                    <div
                      className="h-full rounded-full bg-neutral-950 transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
            {bottomLeft}
          </div>

          {rightPanel}
        </div>
      </div>
    </div>
  );
}
