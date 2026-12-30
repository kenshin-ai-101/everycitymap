/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、@/lib/deconstructEffects、@/lib/demHeightmap、@/lib/growthFilm 与 @/lib/types
 * [OUTPUT]: 对外提供 EffectsPopover（9 种 3D 特效与生长膜开关）、ReelPopover（城市生长与 1080p MP4/视频/GIF 录制）与 LayersPopover（剖面分层与间距控制）
 * [POS]: components/deconstruct 的底栏三大功能浮层，由 DeconstructControlDock 装配
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  BookOpen,
  Box,
  Check,
  Compass,
  Film,
  Globe,
  Lamp,
  Landmark,
  Layers,
  Loader2,
  Monitor,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Video,
  Wand2,
} from 'lucide-react';
import {
  ADVANCED_EFFECT_IDS,
  type AdvancedEffectId,
} from '@/lib/deconstructEffects';
import type { DemHeightmapData, TerrainKind } from '@/lib/demHeightmap';
import type { GrowthFilm } from '@/lib/growthFilm';
import type {
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  ReelChoreography,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';

export function getEffectMetaMap(m: ReturnType<typeof useI18n>['m']): Record<
  AdvancedEffectId,
  { name: string; desc: string; Icon: typeof Sparkles }
> {
  return {
    cutaway: { name: m.deconstruct.effectCutawayName, desc: m.deconstruct.effectCutawayDesc, Icon: Scissors },
    crystal: { name: m.deconstruct.effectCrystalName, desc: m.deconstruct.effectCrystalDesc, Icon: Box },
    fan: { name: m.deconstruct.effectFanName, desc: m.deconstruct.effectFanDesc, Icon: BookOpen },
    helix: { name: m.deconstruct.effectHelixName, desc: m.deconstruct.effectHelixDesc, Icon: Sparkles },
    blueprint: { name: m.deconstruct.effectBlueprintName, desc: m.deconstruct.effectBlueprintDesc, Icon: Compass },
    diorama: { name: m.deconstruct.effectDioramaName, desc: m.deconstruct.effectDioramaDesc, Icon: Mountain },
    slab: { name: m.deconstruct.effectSlabName, desc: m.deconstruct.effectSlabDesc, Icon: Landmark },
    lightbox: { name: m.deconstruct.effectLightboxName, desc: m.deconstruct.effectLightboxDesc, Icon: Lamp },
    dome: { name: m.deconstruct.effectDomeName, desc: m.deconstruct.effectDomeDesc, Icon: Globe },
  };
}

export function EffectsPopover({
  layout,
  isDarkUi,
  demLoading,
  demData,
  getTerrainKindLabel,
  cutawayStyle,
  spread,
  growthFilm,
  filmOn,
  onSelectLayout,
  onSelectCutawayStyle,
  onChangeSpread,
  onToggleFilm,
}: {
  layout: DeconstructLayout;
  isDarkUi: boolean;
  demLoading: boolean;
  demData: DemHeightmapData | null;
  getTerrainKindLabel: (kind: TerrainKind) => string;
  cutawayStyle: CutawayStyle;
  spread: number;
  growthFilm: GrowthFilm | null;
  filmOn: boolean;
  onSelectLayout: (next: DeconstructLayout) => void;
  onSelectCutawayStyle: (style: CutawayStyle) => void;
  onChangeSpread: (v: number) => void;
  onToggleFilm: () => void;
}) {
  const { m, fmt } = useI18n();
  const effectMeta = getEffectMetaMap(m);

  return (
    <div
      data-testid="effects-menu-popover"
      className={`absolute bottom-12 left-0 w-[336px] max-w-[calc(100vw-2rem)] whitespace-normal rounded-2xl border p-3 shadow-2xl ${
        isDarkUi
          ? 'border-white/15 bg-[#12161f] text-white'
          : 'border-black/10 bg-white text-neutral-900'
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Wand2 className="h-3.5 w-3.5 opacity-75" />
          <span>{m.deconstruct.effectsTitle}</span>
        </span>
        {(layout === 'diorama' || layout === 'slab') && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            {demLoading
              ? m.deconstruct.dioramaLoadingDem
              : demData
                ? fmt(m.deconstruct.dioramaTerrainBadge, {
                    kind: getTerrainKindLabel(demData.terrainKind),
                    min: demData.minMeters,
                    max: demData.maxMeters,
                  })
                : ''}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {ADVANCED_EFFECT_IDS.map((efId) => {
          const meta = effectMeta[efId];
          const Icon = meta.Icon;
          const selected = layout === efId;
          return (
            <button
              key={efId}
              type="button"
              data-effect-option={efId}
              onClick={() => onSelectLayout(efId)}
              className={`flex items-start gap-2 rounded-xl border p-2 text-left transition ${
                selected
                  ? isDarkUi
                    ? 'border-white bg-white text-neutral-950 shadow-sm'
                    : 'border-neutral-950 bg-neutral-950 text-white shadow-sm'
                  : isDarkUi
                    ? 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                    : 'border-black/8 bg-black/[0.025] hover:bg-black/[0.06]'
              }`}
            >
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-85" />
              <div className="min-w-0">
                <div className="truncate text-[11px] font-semibold leading-tight">{meta.name}</div>
                <div
                  className={`mt-0.5 truncate text-[10px] leading-tight ${
                    selected ? 'opacity-75' : 'opacity-55'
                  }`}
                >
                  {meta.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {layout === 'cutaway' && (
        <div className="mt-2.5 flex items-center gap-1 rounded-xl bg-current/6 p-1">
          {(
            [
              ['diagonal', m.deconstruct.cutawayDiagonal],
              ['radial', m.deconstruct.cutawayRadial],
              ['step', m.deconstruct.cutawayStep],
            ] as const
          ).map(([cId, cLbl]) => (
            <button
              key={cId}
              type="button"
              data-cutaway-style={cId}
              onClick={() => onSelectCutawayStyle(cId)}
              className={`flex-1 rounded-lg py-1 text-[11px] font-medium transition ${
                cutawayStyle === cId
                  ? isDarkUi
                    ? 'bg-white font-semibold text-neutral-950'
                    : 'bg-white font-semibold text-neutral-950 shadow-2xs'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {cLbl}
            </button>
          ))}
        </div>
      )}

      {layout !== 'unfold' && (
        <div className="mt-2.5 flex items-center gap-2 border-t border-current/10 pt-2.5">
          <span className="text-[11px] font-medium opacity-75">{m.deconstruct.spread}</span>
          <input
            type="range"
            data-testid="effects-spread-slider"
            min={0}
            max={100}
            step={1}
            value={spread}
            onChange={(e) => onChangeSpread(Number(e.target.value))}
            className={`h-1.5 flex-1 cursor-pointer appearance-none rounded-full ${
              isDarkUi ? 'bg-white/20 accent-white' : 'bg-black/15 accent-neutral-950'
            }`}
          />
          <span className="w-8 text-right font-mono text-[11px] font-semibold opacity-80">
            {spread}%
          </span>
        </div>
      )}

      {growthFilm && (layout === 'slab' || layout === 'diorama') && (
        <div className="mt-2.5 flex items-center gap-2 border-t border-current/10 pt-2.5">
          <div className="min-w-0">
            <div className="text-[11px] font-medium leading-tight">
              {m.deconstruct.growthFilmToggle}
            </div>
            <div className="truncate text-[10px] leading-tight opacity-60">
              {m.deconstruct.growthFilmHint}
            </div>
          </div>
          <button
            type="button"
            data-testid="growth-film-toggle"
            aria-pressed={filmOn}
            aria-label={m.deconstruct.growthFilmToggle}
            onClick={onToggleFilm}
            className={`ml-auto h-4 w-7 shrink-0 rounded-full p-0.5 transition ${
              filmOn
                ? isDarkUi
                  ? 'bg-white/30'
                  : 'bg-neutral-950/25'
                : 'bg-current/12'
            }`}
          >
            <span
              className={`block h-3 w-3 rounded-full transition-transform ${
                filmOn ? 'translate-x-3 bg-emerald-500' : 'translate-x-0 bg-current opacity-40'
              }`}
            />
          </button>
        </div>
      )}
    </div>
  );
}

export function ReelPopover({
  isDarkUi,
  growthPlaying,
  reelChoreography,
  recordingKind,
  recordingProgress,
  onToggleGrowth,
  onSelectChoreography,
  onExportHdVideo,
  onRecordReel,
}: {
  isDarkUi: boolean;
  growthPlaying: boolean;
  reelChoreography: ReelChoreography;
  recordingKind: null | 'video' | 'gif' | 'hd';
  recordingProgress: number;
  onToggleGrowth: () => void;
  onSelectChoreography: (c: ReelChoreography) => void;
  onExportHdVideo: () => void;
  onRecordReel: (kind: 'video' | 'gif') => void;
}) {
  const { m, fmt } = useI18n();
  return (
    <div
      data-testid="reel-menu-popover"
      className={`absolute bottom-12 left-1/2 w-[276px] -translate-x-1/2 whitespace-normal rounded-2xl border p-3.5 shadow-2xl ${
        isDarkUi
          ? 'border-white/15 bg-[#12161f] text-white'
          : 'border-black/10 bg-white text-neutral-900'
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Film className="h-3.5 w-3.5 opacity-75" />
          <span>{m.deconstruct.reelTitle}</span>
        </span>
      </div>

      <button
        type="button"
        data-testid="toggle-growth-btn"
        disabled={Boolean(recordingKind)}
        onClick={onToggleGrowth}
        className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition disabled:opacity-50 ${
          growthPlaying
            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
            : isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`}
      >
        {growthPlaying ? (
          <>
            <Pause className="h-3.5 w-3.5" />
            <span>{m.deconstruct.stopGrowth}</span>
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5" />
            <span>{m.deconstruct.playGrowth}</span>
          </>
        )}
      </button>

      <div className="mt-2.5 space-y-1">
        {(
          [
            ['growth', m.deconstruct.choreoGrowth],
            ['turntable', m.deconstruct.choreoTurntable],
            ['breathe', m.deconstruct.choreoBreathe],
            ['flight', m.deconstruct.choreoFlight],
          ] as const
        ).map(([cId, cLbl]) => (
          <button
            key={cId}
            type="button"
            disabled={Boolean(recordingKind)}
            onClick={() => onSelectChoreography(cId)}
            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
              reelChoreography === cId
                ? isDarkUi
                  ? 'bg-white/16 font-semibold text-white'
                  : 'bg-black/8 font-semibold text-neutral-950'
                : 'opacity-70 hover:bg-current/5 hover:opacity-100'
            }`}
          >
            <span>{cLbl}</span>
            {reelChoreography === cId && <Check className="h-3 w-3" />}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-1.5 border-t border-current/10 pt-2.5">
        <button
          type="button"
          data-testid="export-hd-video-btn"
          disabled={Boolean(recordingKind)}
          onClick={onExportHdVideo}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
            isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          {recordingKind === 'hd' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}</span>
            </>
          ) : (
            <>
              <Monitor className="h-3.5 w-3.5" />
              <span>{m.deconstruct.exportHdVideoBtn}</span>
            </>
          )}
        </button>
        <button
          type="button"
          data-testid="record-video-btn"
          disabled={Boolean(recordingKind)}
          onClick={() => onRecordReel('video')}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
            isDarkUi
              ? 'border-white/18 bg-white/8 hover:bg-white/15'
              : 'border-black/12 bg-white hover:bg-neutral-50'
          }`}
        >
          {recordingKind === 'video' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}</span>
            </>
          ) : (
            <>
              <Video className="h-3.5 w-3.5" />
              <span>{m.deconstruct.exportVideoBtn}</span>
            </>
          )}
        </button>
        <button
          type="button"
          data-testid="record-gif-btn"
          disabled={Boolean(recordingKind)}
          onClick={() => onRecordReel('gif')}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
            isDarkUi
              ? 'border-white/18 bg-white/8 hover:bg-white/15'
              : 'border-black/12 bg-white hover:bg-neutral-50'
          }`}
        >
          {recordingKind === 'gif' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>{m.deconstruct.exportGifBtn}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function LayersPopover({
  plates,
  visibleLayers,
  activeLayerCount,
  layout,
  spinning,
  spread,
  isDarkUi,
  glassPill,
  onToggleSpin,
  onResetOrbit,
  onChangeSpread,
  onToggleLayer,
}: {
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  activeLayerCount: number;
  layout: DeconstructLayout;
  spinning: boolean;
  spread: number;
  isDarkUi: boolean;
  glassPill: string;
  onToggleSpin: () => void;
  onResetOrbit: () => void;
  onChangeSpread: (v: number) => void;
  onToggleLayer: (id: DeconstructLayerId) => void;
}) {
  const { m, fmt } = useI18n();
  return (
    <div className={`absolute bottom-12 right-0 w-[290px] rounded-2xl p-3.5 shadow-2xl ${glassPill}`}>
      <div className="mb-3 flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Layers className="h-3.5 w-3.5 opacity-70" />
          <span>
            {fmt(m.deconstruct.urbanStrata, { active: activeLayerCount, total: plates.length })}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSpin}
            title={m.deconstruct.autoSpin360}
            aria-label={m.deconstruct.autoSpin360}
            className={`rounded-lg p-1.5 transition ${
              spinning
                ? isDarkUi
                  ? 'bg-white text-neutral-950'
                  : 'bg-neutral-950 text-white'
                : 'opacity-65 hover:bg-current/10 hover:opacity-100'
            }`}
          >
            <RotateCw className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onResetOrbit}
            title={m.deconstruct.reset3dAngle}
            aria-label={m.deconstruct.reset3dAngle}
            className="rounded-lg p-1.5 opacity-65 transition hover:bg-current/10 hover:opacity-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {layout !== 'unfold' && (
        <div className="mb-3 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleSpin}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
              spinning
                ? isDarkUi
                  ? 'border-white bg-white text-neutral-950'
                  : 'border-neutral-950 bg-neutral-950 text-white'
                : isDarkUi
                  ? 'border-white/14 bg-white/[0.04] hover:bg-white/10'
                  : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
            }`}
          >
            <RotateCw className={`h-3 w-3 ${spinning ? 'animate-spin' : ''}`} />
            <span>{m.deconstruct.autoSpin360}</span>
          </button>
          <button
            type="button"
            onClick={onResetOrbit}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
              isDarkUi
                ? 'border-white/14 bg-white/[0.04] hover:bg-white/10'
                : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{m.deconstruct.reset3dAngle}</span>
          </button>
        </div>
      )}

      {layout !== 'unfold' && (
        <div className="mb-3.5 flex items-center gap-2.5">
          <label htmlFor="deconstruct-spread-slider" className="text-[11px] font-medium opacity-70">
            {m.deconstruct.spread}
          </label>
          <input
            id="deconstruct-spread-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={spread}
            onChange={(e) => onChangeSpread(Number(e.target.value))}
            className={`h-1.5 flex-1 cursor-pointer appearance-none rounded-full ${
              isDarkUi ? 'bg-white/20 accent-white' : 'bg-black/15 accent-neutral-950'
            }`}
          />
          <span className="w-8 text-right font-mono text-[11px] font-semibold opacity-80">
            {spread}%
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {[...plates].reverse().map((pl) => {
          const checked = visibleLayers[pl.id];
          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => onToggleLayer(pl.id)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-[11px] transition ${
                checked
                  ? isDarkUi
                    ? 'bg-white/12 font-semibold text-white'
                    : 'bg-black/[0.06] font-semibold text-neutral-900'
                  : 'opacity-40 hover:bg-current/6 hover:opacity-75'
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: pl.dotColor }}
              />
              <span className="font-mono text-[10px] opacity-55">{pl.index}</span>
              <span className="truncate">{m.strata[pl.id].shortName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
