/**
 * [INPUT]: 依赖 lucide-react、@/lib/exportPackaging 的 formatCoordinates、@/lib/themes 的 DECONSTRUCT_LAYERS、@/lib/thematic 的 THEMATIC_IDS、../ThematicPanel 的 THEMATIC_ICONS、@/lib/reverseGeocode 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioCityPill、StudioPinnedCard、StudioCameraDock 与 StudioBottomStrip 四个 Studio HUD 控件
 * [POS]: components/studio 的画布四周悬浮 HUD 控件集，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  Bookmark,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCoordinates } from '@/lib/exportPackaging';
import type { ResolvedLocationInfo } from '@/lib/reverseGeocode';
import { THEMATIC_IDS, type ThematicState } from '@/lib/thematic';
import { DECONSTRUCT_LAYERS } from '@/lib/themes';
import type { LayerGroupId } from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { THEMATIC_ICONS } from '../ThematicPanel';

export function StudioCityPill({
  cityName,
  country,
  lat,
  lng,
  dockClass,
  onOpenSearch,
}: {
  cityName: string;
  country: string;
  lat: number;
  lng: number;
  dockClass: string;
  onOpenSearch: () => void;
}) {
  const { m } = useI18n();
  return (
    <button
      type="button"
      onClick={onOpenSearch}
      title={m.studio.cityPillTooltip}
      className={`fixed left-1/2 top-4 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition hover:scale-[1.01] ${dockClass}`}
    >
      <MapPin className="h-3.5 w-3.5 shrink-0 opacity-75" />
      <span className="font-semibold">{cityName}</span>
      {country && (
        <>
          <span className="opacity-35">·</span>
          <span className="opacity-70">{country}</span>
        </>
      )}
      <span className="hidden opacity-35 sm:inline">·</span>
      <span className="hidden font-mono text-[10px] opacity-60 sm:inline">
        {formatCoordinates(lat, lng)}
      </span>
    </button>
  );
}

export function StudioPinnedCard({
  pinnedLocation,
  pinnedInfo,
  pinLoading,
  cityName,
  country,
  hasActivePanel,
  panelClass,
  isDarkUi,
  onClearPin,
  onSaveCurrentMap,
}: {
  pinnedLocation: { lat: number; lng: number };
  pinnedInfo: ResolvedLocationInfo | null;
  pinLoading: boolean;
  cityName: string;
  country: string;
  hasActivePanel: boolean;
  panelClass: string;
  isDarkUi: boolean;
  onClearPin: () => void;
  onSaveCurrentMap: () => void;
}) {
  const { m } = useI18n();
  return (
    <div
      role="region"
      aria-label={m.studio.selectedLocationAria}
      className={`fixed top-4 z-20 w-[288px] rounded-2xl p-4 transition-all ${panelClass} ${
        hasActivePanel ? 'left-[358px]' : 'left-[68px]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isDarkUi ? 'bg-white/12 text-white' : 'bg-neutral-100 text-neutral-900'
            }`}
          >
            <MapPin className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold leading-tight">
              {pinLoading ? m.studio.selectedPoint : pinnedInfo?.cityName ?? cityName}
            </h3>
            <p className="mt-0.5 truncate text-[11px] opacity-65">
              {pinLoading
                ? m.studio.selectedLocation
                : [
                    pinnedInfo?.nativeName,
                    pinnedInfo?.district,
                    pinnedInfo?.region,
                    pinnedInfo?.country ?? country,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClearPin}
          aria-label={m.studio.clearPinAria}
          className="rounded-lg p-1 opacity-60 transition hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 border-t border-current/10 pt-3">
        {pinLoading ? (
          <div className="flex items-center gap-2 text-xs opacity-70">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{m.studio.findingLocation}</span>
          </div>
        ) : (
          <div className="space-y-2">
            {pinnedInfo?.tagline && (
              <div className="inline-flex items-center gap-1 rounded-full bg-current/8 px-2 py-0.5 text-[10px] font-semibold">
                <Sparkles className="h-2.5 w-2.5" />
                <span>{pinnedInfo.tagline}</span>
              </div>
            )}
            <p className="m-0 text-xs leading-relaxed opacity-85">{pinnedInfo?.summary}</p>
          </div>
        )}

        <div className="mt-2.5 font-mono text-[11px] font-medium opacity-80">
          {formatCoordinates(pinnedLocation.lat, pinnedLocation.lng)}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-current/8 pt-2.5">
          <span className="text-[10px] opacity-55">OpenStreetMap</span>
          <button
            type="button"
            onClick={onSaveCurrentMap}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              isDarkUi
                ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            <Bookmark className="h-3 w-3" />
            <span>{m.studio.addToSaved}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function StudioCameraDock({
  dockClass,
  dockBtn,
  isDarkUi,
  mode,
  displayPitch,
  cityName,
  splitting,
  hasDeconstructPlates,
  onToggle3D,
  onStartDeconstruct,
  onCyclePitch,
  onReturnToCity,
  onRotateLeft,
  onRotateRight,
  onZoomIn,
  onZoomOut,
}: {
  dockClass: string;
  dockBtn: (active?: boolean) => string;
  isDarkUi: boolean;
  mode: '2d' | '3d';
  displayPitch: number;
  cityName: string;
  splitting: boolean;
  hasDeconstructPlates: boolean;
  onToggle3D: () => void;
  onStartDeconstruct: () => void;
  onCyclePitch: () => void;
  onReturnToCity: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const { m, fmt } = useI18n();
  return (
    <aside
      className={`fixed right-4 top-4 z-20 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 ${dockClass}`}
      aria-label={m.studio.cameraControlsAria}
    >
      <button
        type="button"
        onClick={onToggle3D}
        aria-pressed={mode === '3d'}
        title={mode === '3d' ? m.studio.switchTo2d : m.studio.switchTo3d}
        className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold transition ${
          mode === '3d'
            ? isDarkUi
              ? 'bg-white/20 text-white'
              : 'bg-black/10 text-neutral-950'
            : 'opacity-65 hover:bg-current/8 hover:opacity-100'
        }`}
      >
        {mode === '3d' ? '3D' : '2D'}
      </button>

      <button
        type="button"
        onClick={onStartDeconstruct}
        disabled={splitting}
        title={m.studio.explodedStackTooltip}
        aria-label={m.studio.explodedStackTooltip}
        className={dockBtn(hasDeconstructPlates)}
      >
        {splitting ? (
          <Loader2 className="h-[17px] w-[17px] animate-spin" />
        ) : (
          <Layers className="h-[17px] w-[17px]" strokeWidth={1.8} />
        )}
      </button>

      <button
        type="button"
        onClick={onCyclePitch}
        title={m.studio.changeAngleTooltip}
        aria-label={m.studio.changeAngleTooltip}
        className="flex h-9 w-9 items-center justify-center rounded-xl font-mono text-[11px] font-semibold opacity-80 transition hover:bg-current/8 hover:opacity-100"
      >
        {displayPitch}°
      </button>

      <button
        type="button"
        onClick={onReturnToCity}
        title={fmt(m.studio.returnToCityTooltip, { city: cityName })}
        aria-label={fmt(m.studio.returnToCityTooltip, { city: cityName })}
        className={dockBtn(false)}
      >
        <Crosshair className="h-[17px] w-[17px]" strokeWidth={1.8} />
      </button>

      <div className="my-1 h-px w-6 bg-current opacity-12" />

      <button
        type="button"
        onClick={onRotateLeft}
        title={m.studio.rotateLeft}
        aria-label={m.studio.rotateLeft}
        className={dockBtn(false)}
      >
        <RotateCcw className="h-[16px] w-[16px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={onRotateRight}
        title={m.studio.rotateRight}
        aria-label={m.studio.rotateRight}
        className={dockBtn(false)}
      >
        <RotateCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
      </button>

      <div className="my-1 h-px w-6 bg-current opacity-12" />

      <button
        type="button"
        onClick={onZoomIn}
        title={m.studio.zoomIn}
        aria-label={m.studio.zoomIn}
        className={dockBtn(false)}
      >
        <Plus className="h-[17px] w-[17px]" strokeWidth={2} />
      </button>

      <button
        type="button"
        onClick={onZoomOut}
        title={m.studio.zoomOut}
        aria-label={m.studio.zoomOut}
        className={dockBtn(false)}
      >
        <Minus className="h-[17px] w-[17px]" strokeWidth={2} />
      </button>
    </aside>
  );
}

export function StudioBottomStrip({
  dockClass,
  isDarkUi,
  isolatedLayer,
  thematic,
  splitting,
  splitProgressText,
  onSelectAll,
  onToggleIsolatedLayer,
  onToggleThematic,
  onStartDeconstruct,
}: {
  dockClass: string;
  isDarkUi: boolean;
  isolatedLayer: LayerGroupId;
  thematic: ThematicState;
  splitting: boolean;
  splitProgressText: string;
  onSelectAll: () => void;
  onToggleIsolatedLayer: (id: Exclude<LayerGroupId, 'all'>) => void;
  onToggleThematic: (id: (typeof THEMATIC_IDS)[number], active: boolean) => void;
  onStartDeconstruct: () => void;
}) {
  const { m } = useI18n();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-10 z-20 flex justify-center px-3">
      <div
        className={`pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1.5 text-xs ${dockClass}`}
      >
        <button
          type="button"
          onClick={onSelectAll}
          className={`shrink-0 rounded-full px-3 py-1.5 font-medium transition ${
            isolatedLayer === 'all' && thematic.id === 'none'
              ? isDarkUi
                ? 'bg-white/20 text-white'
                : 'bg-black/10 text-neutral-950'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          {m.common.all}
        </button>

        {DECONSTRUCT_LAYERS.map((layer) => {
          const active = isolatedLayer === layer.id;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => onToggleIsolatedLayer(layer.id)}
              title={`${layer.index} · ${m.strata[layer.id].name}`}
              aria-label={m.strata[layer.id].name}
              aria-pressed={active}
              data-layer-tab={layer.id}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full py-1.5 font-medium transition ${
                active ? 'px-2.5' : 'px-2 2xl:px-2.5'
              } ${
                active
                  ? isDarkUi
                    ? 'bg-white/20 text-white'
                    : 'bg-black/10 text-neutral-950'
                  : 'opacity-75 hover:bg-current/6 hover:opacity-100'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: layer.dotColor }} />
              <span className={active ? 'inline' : 'hidden 2xl:inline'}>
                {m.strata[layer.id].shortName}
              </span>
            </button>
          );
        })}

        <span className="mx-1 h-4 w-px shrink-0 bg-current opacity-15" aria-hidden="true" />
        {THEMATIC_IDS.map((id) => {
          const Icon = THEMATIC_ICONS[id];
          const active = thematic.id === id;
          const label =
            id === 'food'
              ? m.thematic.foodName
              : id === 'publicLife'
                ? m.thematic.publicLifeName
                : id === 'cityMemory'
                  ? m.thematic.cityMemoryName
                  : id === 'natureShape'
                    ? m.thematic.natureShapeName
                    : id === 'cityGrowth'
                      ? m.thematic.cityGrowthName
                      : id === 'cityMovement'
                        ? m.thematic.cityMovementName
                        : id === 'cityFunction'
                          ? m.thematic.cityFunctionName
                          : id === 'dayNight'
                            ? m.thematic.dayNightName
                            : id === 'compass'
                              ? m.thematic.compassName
                              : m.thematic.terrainName;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              data-thematic-tab={id}
              onClick={() => onToggleThematic(id, active)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition ${
                active
                  ? isDarkUi
                    ? 'bg-white/20 text-white'
                    : 'bg-black/10 text-neutral-950'
                  : 'opacity-75 hover:bg-current/6 hover:opacity-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={splitting}
          onClick={onStartDeconstruct}
          className={`ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
            isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          {splitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{splitProgressText}</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>{m.studio.deconstructBtn}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
