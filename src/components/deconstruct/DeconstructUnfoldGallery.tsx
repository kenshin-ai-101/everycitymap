/**
 * [INPUT]: 依赖 react、lucide-react、../I18nProvider、@/lib/exportPackaging 的 triggerDataUrlDownload、@/lib/sectionGeometry 与 ./types
 * [OUTPUT]: 对外提供 FloatingLayerPills（3D 悬浮层标注胶囊）、DeconstructUnfoldGallery（2D 展开网格）与 LayerLightboxModal（单层全屏灯箱）
 * [POS]: components/deconstruct 的图板展示与单层检视子模块，由 DeconstructView 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useRef } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import { triggerDataUrlDownload } from '@/lib/exportPackaging';
import type { SectionGrid } from '@/lib/sectionGeometry';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { ProjectedLabel } from './types';

export function FloatingLayerPills({
  labels,
  plates,
  layout,
  hoveredLayer,
  focusedLayer,
  bookPageIdx,
  isDarkUi,
  onEnterPill,
  onLeavePill,
  onClickPill,
}: {
  labels: ProjectedLabel[];
  plates: DeconstructPlate[];
  layout: Exclude<DeconstructLayout, 'unfold'>;
  hoveredLayer: DeconstructLayerId | null;
  focusedLayer: DeconstructLayerId | null;
  bookPageIdx: number;
  isDarkUi: boolean;
  onEnterPill: (id: DeconstructLayerId) => void;
  onLeavePill: () => void;
  onClickPill: (id: DeconstructLayerId) => void;
}) {
  const { m } = useI18n();
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {labels.map((lbl) => {
        if (!lbl.visible) return null;
        const bookCurId =
          layout === 'fan'
            ? hoveredLayer ?? plates[Math.max(0, Math.min(plates.length - 1, bookPageIdx))]?.id
            : null;
        const isFocused = layout === 'fan' ? bookCurId === lbl.id : focusedLayer === lbl.id;
        const isOtherDimmed = layout !== 'fan' && Boolean(focusedLayer) && !isFocused;
        return (
          <button
            key={lbl.id}
            type="button"
            data-layer-pill={lbl.id}
            onMouseEnter={() => onEnterPill(lbl.id)}
            onMouseLeave={onLeavePill}
            onClick={() => onClickPill(lbl.id)}
            style={{
              transform: `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y - 11)}px, 0) scale(${isFocused ? 1.07 : 1})`,
            }}
            className={`pointer-events-auto absolute left-0 top-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-all duration-200 ${
              isFocused
                ? isDarkUi
                  ? 'bg-white text-neutral-950 shadow-lg ring-2 ring-white/40'
                  : 'bg-neutral-950 text-white shadow-lg ring-2 ring-black/15'
                : isDarkUi
                  ? `border border-white/15 bg-[#121720]/75 text-white/90 backdrop-blur-md hover:bg-black/90 ${isOtherDimmed ? (layout === 'cascade' ? 'opacity-20 hover:opacity-100' : 'opacity-40 hover:opacity-100') : ''}`
                  : `border border-black/8 bg-white/88 text-neutral-800 shadow-xs backdrop-blur-md hover:bg-white ${isOtherDimmed ? (layout === 'cascade' ? 'opacity-20 hover:opacity-100' : 'opacity-40 hover:opacity-100') : ''}`
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: lbl.dotColor }}
            />
            <span className="font-mono text-[9px] opacity-55">{lbl.index}</span>
            <span>
              {layout === 'cascade' ? m.strata[lbl.id].name : m.strata[lbl.id].shortName}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function DeconstructUnfoldGallery({
  plates,
  visibleLayers,
  unfoldGrid,
  citySlug,
  cityName,
  themeId,
  cardBgHex,
  mask,
  isDarkUi,
  exportStep,
  unfoldZoom,
  unfoldPan,
  onSetUnfoldPan,
  onSetUnfoldZoom,
  onInspectPlate,
}: {
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  unfoldGrid: SectionGrid;
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  cardBgHex: string;
  mask: PlateMaskShape;
  isDarkUi: boolean;
  exportStep: 0 | 1 | 2;
  unfoldZoom: number;
  unfoldPan: { x: number; y: number };
  onSetUnfoldPan: (updater: (prev: { x: number; y: number }) => { x: number; y: number }) => void;
  onSetUnfoldZoom: (updater: (prev: number) => number) => void;
  onInspectPlate: (plate: DeconstructPlate) => void;
}) {
  const { m } = useI18n();
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });

  return (
    <div
      key="stage-unfold"
      onPointerDown={(e) => {
        if (exportStep !== 1) return;
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        onSetUnfoldPan((prev) => ({
          x: Math.max(-360, Math.min(360, prev.x + dx)),
          y: Math.max(-280, Math.min(280, prev.y + dy)),
        }));
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      onWheel={(e) => {
        if (exportStep !== 1) return;
        onSetUnfoldZoom((z) =>
          Math.max(0.55, Math.min(1.85, Number((z - e.deltaY * 0.0008).toFixed(2))))
        );
      }}
      className={`flex flex-1 items-center justify-center overflow-hidden px-6 pb-24 pt-2 sm:px-12 ${
        exportStep === 1 ? 'cursor-grab active:cursor-grabbing' : 'overflow-y-auto'
      }`}
    >
      <div
        style={{
          transform: `translate3d(${unfoldPan.x}px, ${unfoldPan.y}px, 0) scale(${unfoldZoom})`,
          transformOrigin: 'center center',
          ['--unfold-cols' as string]: unfoldGrid.cols,
          ['--unfold-max-w' as string]: `${unfoldGrid.cols * 300 + (unfoldGrid.cols - 1) * 20}px`,
        }}
        className="mx-auto grid w-full max-w-[var(--unfold-max-w)] grid-cols-1 gap-5 transition-transform duration-100 sm:grid-cols-2 lg:grid-cols-[repeat(var(--unfold-cols),minmax(0,1fr))]"
      >
        {plates
          .filter((pl) => visibleLayers[pl.id])
          .map((plate) => (
            <div
              key={plate.id}
              onClick={() => {
                if (exportStep === 0) onInspectPlate(plate);
              }}
              style={{
                backgroundColor: cardBgHex,
                ...(mask === 'organic'
                  ? {
                      WebkitMaskImage:
                        'radial-gradient(ellipse 56% 52% at 50% 50%, #000 58%, rgba(0,0,0,0.4) 84%, transparent 100%)',
                      maskImage:
                        'radial-gradient(ellipse 56% 52% at 50% 50%, #000 58%, rgba(0,0,0,0.4) 84%, transparent 100%)',
                    }
                  : {}),
              }}
              className={`group relative overflow-hidden transition-all duration-300 ${
                exportStep === 0 ? 'cursor-pointer hover:-translate-y-1' : ''
              } ${
                mask === 'circle'
                  ? 'mx-auto aspect-square w-[78%] rounded-full'
                  : 'aspect-[4/3] rounded-xl'
              } ${
                isDarkUi
                  ? 'shadow-[0_18px_46px_rgba(0,0,0,0.48)] ring-1 ring-white/12 hover:shadow-[0_24px_56px_rgba(0,0,0,0.65)]'
                  : 'shadow-[0_14px_38px_rgba(15,23,42,0.10)] ring-1 ring-black/6 hover:shadow-[0_22px_52px_rgba(15,23,42,0.16)]'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={plate.dataUrl}
                alt={`${cityName} ${m.strata[plate.id].name}`}
                draggable={false}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />

              <div
                className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md ${
                  mask === 'circle' ? 'bottom-3 left-1/2 -translate-x-1/2' : ''
                } ${
                  isDarkUi
                    ? 'border border-white/15 bg-[#10151e]/80 text-white'
                    : 'border border-black/8 bg-white/88 text-neutral-900 shadow-xs'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: plate.dotColor }}
                />
                <span className="font-mono text-[9px] opacity-55">{plate.index}</span>
                <span>{m.strata[plate.id].name}</span>
              </div>

              {plate.sparse && (
                <div
                  className={`pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-[11px] font-medium ${
                    isDarkUi ? 'text-white/70' : 'text-neutral-600'
                  }`}
                >
                  {m.deconstruct.sparseHint}
                </div>
              )}

              {exportStep === 0 && (
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectPlate(plate);
                    }}
                    title={m.deconstruct.inspectFullScreen}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950/78 text-white backdrop-blur-md hover:bg-neutral-950"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerDataUrlDownload(
                        plate.dataUrl,
                        `everycitymap-${citySlug}-${themeId}-${plate.index}-${plate.id}.png`
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-neutral-950/82 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md hover:bg-neutral-950"
                  >
                    <Download className="h-3 w-3" />
                    PNG
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

export function LayerLightboxModal({
  plate,
  citySlug,
  themeId,
  isDarkUi,
  onClose,
}: {
  plate: DeconstructPlate;
  citySlug: string;
  themeId: ThemeId;
  isDarkUi: boolean;
  onClose: () => void;
}) {
  const { m } = useI18n();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl overflow-hidden rounded-2xl border shadow-2xl ${
          isDarkUi
            ? 'border-white/15 bg-[#121720] text-white'
            : 'border-black/10 bg-white text-neutral-950'
        }`}
      >
        <div className="flex items-center justify-between border-b border-current/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: plate.dotColor }}
            />
            <span className="font-mono text-xs opacity-55">{plate.index}</span>
            <span>{m.strata[plate.id].name}</span>
            <span className="text-xs font-normal opacity-60">
              · {m.strata[plate.id].description}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                triggerDataUrlDownload(
                  plate.dataUrl,
                  `everycitymap-${citySlug}-${themeId}-${plate.index}-${plate.id}.png`
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                isDarkUi ? 'bg-white text-neutral-950' : 'bg-neutral-950 text-white'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {plate.opaque
                  ? m.deconstruct.downloadBasePng
                  : m.deconstruct.downloadTransparentPng}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 opacity-60 hover:bg-current/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div
          className="relative flex aspect-[4/3] w-full items-center justify-center p-4"
          style={{
            backgroundColor: isDarkUi ? '#0a0e14' : '#f8f9fb',
            backgroundImage: !plate.opaque
              ? isDarkUi
                ? 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 0)'
                : 'radial-gradient(rgba(0,0,0,0.10) 1px, transparent 0)'
              : undefined,
            backgroundSize: '16px 16px',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={plate.dataUrl}
            alt={m.strata[plate.id].name}
            className="h-full w-full rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  );
}
