/**
 * [INPUT]: 依赖 @/lib/thematic 的 ThematicState/THEMATIC_IDS，依赖 storyLayers 的 GHSL 年份归一化，
 *          依赖 @/lib/thematic/contours 的 contourInterval，
 *          依赖 ./I18nProvider 的 useI18n，依赖 lucide-react 图标；潮汐专题切换三种代表时段
 * [OUTPUT]: 对外提供 ThematicPanel 组件、THEMATIC_ICONS（专题图标，底部工具条复用）
 * [POS]: components 的“城市故事”选择面板，嵌在 StudioWorkspace 左侧浮层中；
 *        只负责选择与参数（受控组件）；GHSL 年份独立提交，城市功能与人口模式互斥，统计展示交给 ThematicInsightCard
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  ArrowRight,
  Building2,
  ChartNoAxesCombined,
  Compass,
  History,
  Landmark,
  Leaf,
  MoonStar,
  Mountain,
  TreePine,
  TrainFront,
  Utensils,
  X,
} from 'lucide-react';
import { getHistoricalPlace } from '@/lib/historicalPlaces';
import { THEMATIC_IDS, type ThematicId, type ThematicState } from '@/lib/thematic';
import { contourInterval } from '@/lib/thematic/contours';
import { normalizeCityGrowthYear } from '@/lib/thematic/storyLayers';
import { useI18n } from './I18nProvider';

/** 专题图标：面板与底部工具条共用 */
export const THEMATIC_ICONS: Record<Exclude<ThematicId, 'none'>, typeof Compass> = {
  food: Utensils,
  publicLife: TreePine,
  cityMemory: Landmark,
  natureShape: Leaf,
  cityGrowth: ChartNoAxesCombined,
  cityMovement: TrainFront,
  cityFunction: Building2,
  dayNight: MoonStar,
  compass: Compass,
  terrain: Mountain,
};

interface ThematicPanelProps {
  value: ThematicState;
  onChange: (next: ThematicState) => void;
  onCityGrowthYearChange: (year: number) => void;
  onClose: () => void;
  isDark: boolean;
  zoom: number;
  citySlug?: string;
  onOpenHistoricalSlab?: () => void;
}

export function ThematicPanel({
  value,
  onChange,
  onCityGrowthYearChange,
  onClose,
  isDark,
  zoom,
  citySlug,
  onOpenHistoricalSlab,
}: ThematicPanelProps) {
  const { m, fmt } = useI18n();
  const t = m.thematic;
  const historicalPilot = citySlug ? getHistoricalPlace(citySlug) : null;
  const meta: Record<Exclude<ThematicId, 'none'>, { name: string; desc: string }> = {
    food: { name: t.foodName, desc: t.foodDesc },
    publicLife: { name: t.publicLifeName, desc: t.publicLifeDesc },
    cityMemory: { name: t.cityMemoryName, desc: t.cityMemoryDesc },
    natureShape: { name: t.natureShapeName, desc: t.natureShapeDesc },
    cityGrowth: { name: t.cityGrowthName, desc: t.cityGrowthDesc },
    cityMovement: { name: t.cityMovementName, desc: t.cityMovementDesc },
    cityFunction: { name: t.cityFunctionName, desc: t.cityFunctionDesc },
    dayNight: { name: t.dayNightName, desc: t.dayNightDesc },
    compass: { name: t.compassName, desc: t.compassDesc },
    terrain: { name: t.terrainName, desc: t.terrainDesc },
  };

  const select = (id: ThematicId) => onChange({ ...value, id: value.id === id ? 'none' : id });
  const setTerrain = (patch: Partial<ThematicState['terrain']>) =>
    onChange({ ...value, terrain: { ...value.terrain, ...patch } });

  const activeCls = isDark ? 'border-white/45 bg-white/12' : 'border-neutral-950/70 bg-black/[0.045]';

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{t.title}</h2>
          <p className="mt-0.5 text-[11px] opacity-60">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={m.common.close}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {historicalPilot && onOpenHistoricalSlab && (
        <div
          data-testid="historical-pilot-card"
          className={`rounded-xl border p-2.5 ${
            isDark
              ? 'border-amber-300/30 bg-amber-400/10'
              : 'border-amber-700/25 bg-amber-50/90'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase text-amber-600 dark:text-amber-300">
              <History className="h-3 w-3" />
              <span>{m.deconstruct.historicalPilotBadge}</span>
            </span>
            <span className="font-mono text-[10px] opacity-65">
              {historicalPilot.pilotMode === 'usgs-htmc'
                ? 'USGS'
                : historicalPilot.pilotMode === 'ohm-global'
                  ? 'OHM · GHSL'
                  : 'GHSL'}
            </span>
          </div>
          <div className="mt-1 text-xs font-semibold leading-snug">{historicalPilot.title}</div>
          <button
            type="button"
            data-testid="open-historical-slab-btn"
            onClick={onOpenHistoricalSlab}
            className={`mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              isDark
                ? 'bg-amber-300 text-neutral-950 hover:bg-amber-200'
                : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            <span>{m.deconstruct.openHistoricalSlab}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="space-y-1.5" role="radiogroup" aria-label={t.title}>
        {THEMATIC_IDS.map((id) => {
          const Icon = THEMATIC_ICONS[id];
          const active = value.id === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              data-thematic-option={id}
              onClick={() => select(id)}
              className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                active ? activeCls : 'border-current/10 hover:bg-current/5'
              }`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-80" strokeWidth={1.8} />
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{meta[id].name}</span>
                <span className="mt-0.5 block text-[11px] leading-snug opacity-60">{meta[id].desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      {value.id === 'terrain' && (
        <div className="space-y-2.5 border-t border-current/10 pt-3 text-xs">
          {(
            [
              ['tint', t.terrainTint],
              ['contours', t.terrainContours],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center justify-between gap-2">
              <span className="font-medium">{label}</span>
              <input
                type="checkbox"
                checked={value.terrain[key]}
                onChange={(e) => setTerrain({ [key]: e.target.checked })}
                className="h-4 w-4 accent-neutral-900 dark:accent-white"
              />
            </label>
          ))}
          {value.terrain.contours && (
            <div className="text-[11px] opacity-60">
              {fmt(t.terrainInterval, { m: contourInterval(Math.min(12, Math.floor(zoom))) })}
            </div>
          )}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium">{t.terrainSeaLevel}</span>
              <span className="font-mono text-[11px] opacity-75">
                {value.terrain.seaLevel > 0
                  ? fmt(t.terrainSeaLevelValue, { m: value.terrain.seaLevel })
                  : t.none}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={value.terrain.seaLevel}
              aria-label={t.terrainSeaLevel}
              onChange={(e) => setTerrain({ seaLevel: Number(e.target.value) })}
              className="w-full accent-sky-600"
            />
          </div>
          <p className="m-0 text-[10px] leading-snug opacity-50">{t.terrainDsmNote}</p>
        </div>
      )}

      {value.id === 'cityGrowth' && (
        <div className="space-y-2 border-t border-current/10 pt-3 text-xs">
          <div className="flex items-center justify-between">
            <label htmlFor="city-growth-year" className="font-medium">{t.cityGrowthYear}</label>
            <span className="font-mono text-[11px] opacity-75">{value.cityGrowthYear}</span>
          </div>
          <input
            id="city-growth-year"
            type="range"
            min={1975}
            max={2020}
            step={1}
            value={value.cityGrowthYear}
            aria-label={t.cityGrowthYear}
            onChange={(e) => onCityGrowthYearChange(normalizeCityGrowthYear(Number(e.target.value)))}
            className="w-full accent-neutral-900 dark:accent-white"
          />
        </div>
      )}

      {value.id === 'cityMovement' && (
        <div className="space-y-2 border-t border-current/10 pt-3 text-xs">
          <span className="font-medium">{t.cityTidePeriodLabel}</span>
          <div className="grid grid-cols-3 gap-1" role="group" aria-label={t.cityTidePeriodLabel}>
            {([
              ['weekday-am', t.cityTideWeekdayAm],
              ['weekday-pm', t.cityTideWeekdayPm],
              ['weekend', t.cityTideWeekend],
            ] as const).map(([period, label]) => (
              <button
                key={period}
                type="button"
                aria-pressed={value.cityTidePeriod === period}
                onClick={() => onChange({ ...value, cityTidePeriod: period })}
                className={`rounded-lg border px-1.5 py-2 text-[10px] font-medium transition ${
                  value.cityTidePeriod === period ? activeCls : 'border-current/10 hover:bg-current/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="m-0 text-[10px] leading-snug opacity-55">{t.cityTideSource}</p>
        </div>
      )}

      {value.id === 'cityFunction' && (
        <div className="space-y-1.5 border-t border-current/10 pt-3 text-xs">
          <span className="font-medium">{t.cityFunctionViewLabel}</span>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t.cityFunctionViewLabel}>
            {([
              ['landuse', t.cityFunctionLandUse],
              ['population', t.cityFunctionPopulation],
            ] as const).map(([view, label]) => (
              <button
                key={view}
                type="button"
                aria-pressed={value.cityFunctionView === view}
                onClick={() => onChange({ ...value, cityFunctionView: view })}
                className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${
                  value.cityFunctionView === view ? activeCls : 'border-current/10 hover:bg-current/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
