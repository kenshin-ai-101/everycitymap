/**
 * [INPUT]: 依赖 lucide-react、@/lib/atmosphere、@/lib/types 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioLayersPanel（标注与建筑开关面板）与 StudioAtmospherePanel（当地天文时钟、季节月份与天气面板）
 * [POS]: components/studio 的图层与氛围控制侧边面板，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  CloudFog,
  CloudRain,
  CloudSnow,
  Flower2,
  Leaf,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trees,
  X,
} from 'lucide-react';
import {
  formatCityDate,
  formatMinutesHHMM,
  type SolarInfo,
} from '@/lib/atmosphere';
import { isNeonGlowActive } from '@/lib/mapStyle';
import type {
  AtmosphereState,
  MapLayerVisibility,
  RoadWeightStyle,
  ThemeId,
  WeatherType,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';

type BooleanLayerKey =
  | 'hideAllLabels'
  | 'showPoi'
  | 'showPlaceLabels'
  | 'showRoadLabels'
  | 'showBuildings';

export function StudioLayersPanel({
  themeId,
  layers,
  isDarkUi,
  onToggleLayer,
  onChangeRoadWeight,
  onToggleNeonGlow,
  onClose,
}: {
  themeId: ThemeId;
  layers: MapLayerVisibility;
  isDarkUi: boolean;
  onToggleLayer: (key: BooleanLayerKey) => void;
  onChangeRoadWeight: (weight: RoadWeightStyle) => void;
  onToggleNeonGlow: (next: boolean) => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const activeWeight: RoadWeightStyle = layers.roadWeight ?? 'balanced';
  const neonEnabled = isNeonGlowActive(themeId, isDarkUi, layers.neonGlow);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{m.studio.layersTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2.5 text-xs">
        {(
          [
            ['hideAllLabels', m.studio.hideAllLabels],
            ['showPoi', m.studio.pointsOfInterest],
            ['showPlaceLabels', m.studio.placeNames],
            ['showRoadLabels', m.studio.roadNames],
            ['showBuildings', m.studio.buildings3d],
          ] as const
        ).map(([key, label]) => {
          const checked = layers[key];
          const disabled =
            key !== 'hideAllLabels' && key !== 'showBuildings' && layers.hideAllLabels;
          return (
            <label
              key={key}
              className={`flex cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 transition hover:bg-current/5 ${
                disabled ? 'opacity-40' : ''
              }`}
            >
              <span className="font-medium">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                disabled={disabled}
                onClick={() => onToggleLayer(key)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  checked
                    ? isDarkUi
                      ? 'bg-white'
                      : 'bg-neutral-950'
                    : isDarkUi
                      ? 'bg-white/20'
                      : 'bg-black/15'
                }`}
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full shadow-xs transition-transform ${
                    checked
                      ? isDarkUi
                        ? 'translate-x-4 bg-neutral-950'
                        : 'translate-x-4 bg-white'
                      : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </label>
          );
        })}

        <div className="mt-2 space-y-2 border-t border-current/10 pt-3">
          <div className="px-2">
            <div className="mb-1.5 text-[11px] font-medium opacity-70">
              {m.studio.roadWeightLabel}
            </div>
            <div
              className={`grid grid-cols-3 gap-1 rounded-xl p-0.5 ${
                isDarkUi ? 'bg-white/10' : 'bg-black/6'
              }`}
            >
              {(
                [
                  ['delicate', m.studio.roadWeightDelicate],
                  ['balanced', m.studio.roadWeightBalanced],
                  ['bold', m.studio.roadWeightBold],
                ] as const
              ).map(([wId, wLabel]) => (
                <button
                  key={wId}
                  type="button"
                  data-testid={`road-weight-${wId}`}
                  onClick={() => onChangeRoadWeight(wId)}
                  className={`rounded-lg py-1 text-[11px] font-medium transition ${
                    activeWeight === wId
                      ? isDarkUi
                        ? 'bg-white text-neutral-950 shadow-2xs'
                        : 'bg-neutral-950 text-white shadow-2xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {wLabel}
                </button>
              ))}
            </div>
          </div>

          {isDarkUi && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 transition hover:bg-current/5">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span>{m.studio.neonGlowLabel}</span>
              </span>
              <button
                type="button"
                role="switch"
                data-testid="neon-glow-toggle"
                aria-checked={neonEnabled}
                onClick={() => onToggleNeonGlow(!neonEnabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  neonEnabled ? 'bg-cyan-400' : 'bg-white/20'
                }`}
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full shadow-xs transition-transform ${
                    neonEnabled ? 'translate-x-4 bg-neutral-950' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

export function StudioAtmospherePanel({
  atmosphere,
  timezone,
  solar,
  liveClock,
  onChangeAtmosphere,
  onClose,
}: {
  atmosphere: AtmosphereState;
  timezone: string;
  solar: SolarInfo;
  liveClock: { dateText: string; minutes: number; month: number };
  onChangeAtmosphere: (
    updater: AtmosphereState | ((prev: AtmosphereState) => AtmosphereState)
  ) => void;
  onClose: () => void;
}) {
  const { m, fmt, localeOption } = useI18n();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{m.studio.atmosphereTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5">
          <span className="opacity-75">
            {formatCityDate(timezone, localeOption.htmlLang) ?? liveClock.dateText}
          </span>
          <button
            type="button"
            onClick={() =>
              onChangeAtmosphere((prev) => ({
                ...prev,
                live: true,
                minutes: liveClock.minutes,
                month: liveClock.month,
              }))
            }
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              atmosphere.live
                ? 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-400'
                : 'border border-current/15 opacity-60 hover:opacity-100'
            }`}
          >
            {m.common.live}
          </button>
        </div>
        <span className="font-mono text-sm font-semibold">
          {formatMinutesHHMM(atmosphere.minutes)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
        <button
          type="button"
          onClick={() =>
            onChangeAtmosphere((p) => ({
              ...p,
              live: false,
              minutes: Math.round(solar.sunriseMinutes),
            }))
          }
          className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
        >
          <Sunrise className="h-4 w-4 text-amber-500" />
          <span className="font-mono opacity-75">{solar.sunriseText}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeAtmosphere((p) => ({
              ...p,
              live: false,
              minutes: Math.round(solar.noonMinutes),
            }))
          }
          className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
        >
          <Sun className="h-4 w-4 text-amber-400" />
          <span className="font-mono opacity-75">{solar.noonText}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeAtmosphere((p) => ({
              ...p,
              live: false,
              minutes: Math.round(solar.sunsetMinutes),
            }))
          }
          className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
        >
          <Sunset className="h-4 w-4 text-orange-500" />
          <span className="font-mono opacity-75">{solar.sunsetText}</span>
        </button>
      </div>

      <div>
        <input
          type="range"
          min={0}
          max={1439}
          value={Math.round(atmosphere.minutes)}
          onChange={(e) =>
            onChangeAtmosphere((p) => ({
              ...p,
              live: false,
              minutes: Number(e.target.value),
            }))
          }
          className="w-full accent-neutral-900 dark:accent-white"
        />
      </div>

      <div className="space-y-2 border-t border-current/10 pt-3">
        <div className="flex items-center justify-between text-xs">
          <span className="opacity-70">{m.studio.seasonMonth}</span>
          <span className="font-semibold">{m.months[atmosphere.month]}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              [3, Flower2, 'text-pink-500', m.seasons.spring],
              [6, Trees, 'text-emerald-500', m.seasons.summer],
              [9, Leaf, 'text-amber-600', m.seasons.autumn],
              [11, Snowflake, 'text-sky-500', m.seasons.winter],
            ] as const
          ).map(([mIdx, Icon, colorCls, lbl]) => (
            <button
              key={mIdx}
              type="button"
              title={lbl}
              onClick={() => onChangeAtmosphere((p) => ({ ...p, live: false, month: mIdx }))}
              className={`flex items-center justify-center rounded-xl border py-1.5 transition ${
                Math.abs(atmosphere.month - mIdx) <= 1
                  ? 'border-current/35 bg-current/8'
                  : 'border-current/10 hover:bg-current/5'
              }`}
            >
              <Icon className={`h-4 w-4 ${colorCls}`} />
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={11}
          value={atmosphere.month}
          onChange={(e) =>
            onChangeAtmosphere((p) => ({ ...p, live: false, month: Number(e.target.value) }))
          }
          className="w-full accent-neutral-900 dark:accent-white"
        />
      </div>

      <div className="space-y-2 border-t border-current/10 pt-3">
        <div className="text-xs opacity-70">{m.studio.weather}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['clear', Sun, m.weather.clear],
              ['rain', CloudRain, m.weather.rain],
              ['fog', CloudFog, m.weather.fog],
              ['snow', CloudSnow, m.weather.snow],
            ] as const
          ).map(([wId, Icon, wLabel]) => (
            <button
              key={wId}
              type="button"
              title={wLabel}
              onClick={() =>
                onChangeAtmosphere((p) => ({ ...p, weather: wId as WeatherType }))
              }
              className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition ${
                atmosphere.weather === wId
                  ? 'border-current/45 bg-current/10'
                  : 'border-current/10 opacity-70 hover:opacity-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{wLabel}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-current/10 pt-2.5 text-xs opacity-75">
        <span className="font-mono">{fmt(m.studio.daylight, { text: solar.daylightText })}</span>
        <button
          type="button"
          onClick={() =>
            onChangeAtmosphere({
              live: true,
              minutes: liveClock.minutes,
              month: liveClock.month,
              weather: 'clear',
            })
          }
          className="rounded-lg p-1 hover:bg-current/10"
          title={m.studio.resetAtmosphereTooltip}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
