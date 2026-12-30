/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、@/lib/deconstructEffects、@/lib/demHeightmap、@/lib/growthFilm 与同目录 DeconstructPopovers
 * [OUTPUT]: 对外提供 DeconstructControlDock，承载 3D 剖面视图底部悬浮控制栏及特效/录屏/分层浮层触发器
 * [POS]: components/deconstruct 的底栏主控坞，由 DeconstructView 在非导出态挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  ChevronDown,
  Crop,
  Download,
  Film,
  Layers,
  Loader2,
  Pause,
  RotateCcw,
  RotateCw,
  Share2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { isAdvancedEffect } from '@/lib/deconstructEffects';
import type { DemHeightmapData, TerrainKind } from '@/lib/demHeightmap';
import type { GrowthFilm } from '@/lib/growthFilm';
import type {
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  ReelChoreography,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import {
  EffectsPopover,
  LayersPopover,
  ReelPopover,
  getEffectMetaMap,
} from './DeconstructPopovers';

export interface DeconstructControlDockProps {
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  activeLayerCount: number;
  layout: DeconstructLayout;
  cutawayStyle: CutawayStyle;
  mask: PlateMaskShape;
  spinning: boolean;
  spread: number;
  isDarkUi: boolean;
  glassPill: string;
  reloading: boolean;
  downloadingZip: boolean;
  demLoading: boolean;
  demData: DemHeightmapData | null;
  getTerrainKindLabel: (kind: TerrainKind) => string;
  growthFilm: GrowthFilm | null;
  filmOn: boolean;
  growthPlaying: boolean;
  reelChoreography: ReelChoreography;
  recordingKind: null | 'video' | 'gif' | 'hd';
  recordingProgress: number;
  effectsMenuOpen: boolean;
  reelMenuOpen: boolean;
  layersMenuOpen: boolean;
  onSelectLayout: (next: DeconstructLayout) => void;
  onSelectCutawayStyle: (style: CutawayStyle) => void;
  onChangeMask: (mask: PlateMaskShape) => void;
  onToggleSpin: () => void;
  onChangeSpread: (v: number) => void;
  onToggleFilm: () => void;
  onToggleEffectsMenu: () => void;
  onToggleReelMenu: () => void;
  onToggleLayersMenu: () => void;
  onToggleGrowth: () => void;
  onSelectChoreography: (c: ReelChoreography) => void;
  onExportHdVideo: () => void;
  onRecordReel: (kind: 'video' | 'gif') => void;
  onZoom: (delta: number) => void;
  onResetOrbit: () => void;
  onToggleLayer: (id: DeconstructLayerId) => void;
  onOpenAreaPicker?: () => void;
  onOpenShare: () => void;
  onOpenDownload: () => void;
}

export function DeconstructControlDock(props: DeconstructControlDockProps) {
  const {
    plates,
    visibleLayers,
    activeLayerCount,
    layout,
    cutawayStyle,
    mask,
    spinning,
    spread,
    isDarkUi,
    glassPill,
    reloading,
    downloadingZip,
    demLoading,
    demData,
    getTerrainKindLabel,
    growthFilm,
    filmOn,
    growthPlaying,
    reelChoreography,
    recordingKind,
    recordingProgress,
    effectsMenuOpen,
    reelMenuOpen,
    layersMenuOpen,
    onSelectLayout,
    onSelectCutawayStyle,
    onChangeMask,
    onToggleSpin,
    onChangeSpread,
    onToggleFilm,
    onToggleEffectsMenu,
    onToggleReelMenu,
    onToggleLayersMenu,
    onToggleGrowth,
    onSelectChoreography,
    onExportHdVideo,
    onRecordReel,
    onZoom,
    onResetOrbit,
    onToggleLayer,
    onOpenAreaPicker,
    onOpenShare,
    onOpenDownload,
  } = props;

  const { m, fmt } = useI18n();
  const effectActive = isAdvancedEffect(layout);
  const effectMeta = getEffectMetaMap(m);
  const ActiveEffectIcon = effectActive ? effectMeta[layout].Icon : Wand2;

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1rem)] -translate-x-1/2">
      <div
        className={`pointer-events-auto relative flex flex-nowrap items-center gap-0.5 whitespace-nowrap rounded-full p-1 text-[11px] sm:gap-1 sm:p-1.5 sm:text-xs ${glassPill}`}
      >
        {(
          [
            ['stack', m.deconstruct.layoutStack],
            ['cascade', m.deconstruct.layoutCascade],
            ['unfold', fmt(m.deconstruct.layoutUnfold, { count: plates.length })],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelectLayout(id)}
            className={`rounded-full px-3 py-1.5 font-medium transition ${
              layout === id
                ? isDarkUi
                  ? 'bg-white text-neutral-950'
                  : 'bg-neutral-950 text-white'
                : 'opacity-75 hover:bg-current/8 hover:opacity-100'
            }`}
          >
            {label}
          </button>
        ))}

        <div className="relative">
          <button
            type="button"
            data-testid="effects-menu-trigger"
            onClick={onToggleEffectsMenu}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
              effectActive
                ? isDarkUi
                  ? 'bg-white font-semibold text-neutral-950'
                  : 'bg-neutral-950 font-semibold text-white'
                : 'opacity-85 hover:bg-current/8 hover:opacity-100'
            }`}
          >
            <ActiveEffectIcon className="h-3.5 w-3.5" />
            <span>{effectActive ? effectMeta[layout].name : m.deconstruct.effectsBtn}</span>
            <ChevronDown
              className={`h-3 w-3 opacity-60 transition-transform ${
                effectsMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {effectsMenuOpen && (
            <EffectsPopover
              layout={layout}
              isDarkUi={isDarkUi}
              demLoading={demLoading}
              demData={demData}
              getTerrainKindLabel={getTerrainKindLabel}
              cutawayStyle={cutawayStyle}
              spread={spread}
              growthFilm={growthFilm}
              filmOn={filmOn}
              onSelectLayout={onSelectLayout}
              onSelectCutawayStyle={onSelectCutawayStyle}
              onChangeSpread={onChangeSpread}
              onToggleFilm={onToggleFilm}
            />
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

        <button
          type="button"
          onClick={onToggleSpin}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
            spinning && layout !== 'unfold'
              ? isDarkUi
                ? 'bg-white/20 text-white'
                : 'bg-black/10 text-neutral-950'
              : 'opacity-75 hover:opacity-100'
          }`}
          title={m.deconstruct.autoSpin360}
        >
          <RotateCw
            className={`h-3.5 w-3.5 ${spinning && layout !== 'unfold' ? 'animate-spin' : ''}`}
          />
          <span className="hidden sm:inline">{m.deconstruct.spin}</span>
        </button>

        <div className="relative">
          <button
            type="button"
            data-testid="reel-menu-trigger"
            onClick={onToggleReelMenu}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
              growthPlaying || recordingKind
                ? isDarkUi
                  ? 'bg-emerald-400 font-semibold text-neutral-950'
                  : 'bg-emerald-600 font-semibold text-white'
                : reelMenuOpen
                  ? isDarkUi
                    ? 'bg-white/20 text-white'
                    : 'bg-black/10 text-neutral-950'
                  : 'opacity-80 hover:bg-current/8 hover:opacity-100'
            }`}
            title={m.deconstruct.reelTitle}
          >
            {recordingKind ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : growthPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            <span className="hidden lg:inline">
              {recordingKind
                ? fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })
                : m.deconstruct.reelBtn}
            </span>
          </button>

          {reelMenuOpen && (
            <ReelPopover
              isDarkUi={isDarkUi}
              growthPlaying={growthPlaying}
              reelChoreography={reelChoreography}
              recordingKind={recordingKind}
              recordingProgress={recordingProgress}
              onToggleGrowth={onToggleGrowth}
              onSelectChoreography={onSelectChoreography}
              onExportHdVideo={onExportHdVideo}
              onRecordReel={onRecordReel}
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => onZoom(-0.9)}
          className="rounded-full p-1.5 opacity-75 hover:opacity-100"
          title={m.studio.zoomIn}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoom(0.9)}
          className="rounded-full p-1.5 opacity-75 hover:opacity-100"
          title={m.studio.zoomOut}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetOrbit}
          className="rounded-full p-1.5 opacity-75 hover:opacity-100"
          title={m.deconstruct.resetAngle}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

        {onOpenAreaPicker && (
          <button
            type="button"
            disabled={reloading}
            onClick={onOpenAreaPicker}
            title={m.deconstruct.areaTooltip}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium opacity-80 hover:bg-current/8 hover:opacity-100"
          >
            {reloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crop className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{m.deconstruct.area}</span>
          </button>
        )}

        <div className="flex items-center gap-0.5 rounded-full bg-current/6 p-0.5">
          {(
            [
              ['plate', m.deconstruct.maskPlate],
              ['organic', m.deconstruct.maskOrganic],
              ['circle', m.deconstruct.maskCircle],
            ] as const
          ).map(([mId, mLabel]) => (
            <button
              key={mId}
              type="button"
              onClick={() => onChangeMask(mId)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                mask === mId
                  ? isDarkUi
                    ? 'bg-white/22 text-white'
                    : 'bg-white text-neutral-950 shadow-xs'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              {mLabel}
            </button>
          ))}
        </div>

        <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

        <div className="relative">
          <button
            type="button"
            onClick={onToggleLayersMenu}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium opacity-85 hover:opacity-100"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{fmt(m.deconstruct.layersCount, { count: activeLayerCount })}</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {layersMenuOpen && (
            <LayersPopover
              plates={plates}
              visibleLayers={visibleLayers}
              activeLayerCount={activeLayerCount}
              layout={layout}
              spinning={spinning}
              spread={spread}
              isDarkUi={isDarkUi}
              glassPill={glassPill}
              onToggleSpin={onToggleSpin}
              onResetOrbit={onResetOrbit}
              onChangeSpread={onChangeSpread}
              onToggleLayer={onToggleLayer}
            />
          )}
        </div>

        <button
          type="button"
          disabled={reloading}
          onClick={onOpenShare}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium opacity-85 transition hover:bg-current/8 hover:opacity-100"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>{m.common.share}</span>
        </button>

        <button
          type="button"
          disabled={downloadingZip || reloading}
          onClick={onOpenDownload}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
            isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{m.common.download}</span>
        </button>
      </div>
    </div>
  );
}
