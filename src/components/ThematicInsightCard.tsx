/**
 * [INPUT]: 依赖 @/lib/thematic 的 ThematicState/FoodStats/PublicLifeStats/OrientationStats，
 *          依赖 @/lib/thematic/food 的配色与菜系标签，依赖 @/lib/thematic/compass 的 roseWedges/polar，
 *          依赖 @/lib/thematic/terrain 的 HYPSO_STOPS，依赖 ./I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 ThematicInsightCard 组件
 * [POS]: components 的专题图例与统计卡（Studio 右下角）；纯展示组件，
 *        统计数据由 StudioWorkspace 在地图 idle 时计算后传入
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { Download, Loader2 } from 'lucide-react';
import type { FoodStats, OrientationStats, PublicLifeStats, ThematicState } from '@/lib/thematic';
import {
  CUISINE_GROUP_COLORS,
  FOOD_MIN_ZOOM,
  isLabeledCuisine,
  prettifyCuisine,
} from '@/lib/thematic/food';
import {
  PUBLIC_LIFE_COLORS,
  PUBLIC_LIFE_MIN_ZOOM,
  type PublicLifeGroupId,
} from '@/lib/thematic/publicLife';
import { polar, roseWedges } from '@/lib/thematic/compass';
import { HYPSO_STOPS } from '@/lib/thematic/terrain';
import { useI18n } from './I18nProvider';

interface ThematicInsightCardProps {
  thematic: ThematicState;
  food: FoodStats | null;
  publicLife: PublicLifeStats | null;
  orientation: OrientationStats | null;
  zoom: number;
  panelClass: string;
  accent: string;
  isDark: boolean;
  onDownloadCompass: () => void;
  downloadingCompass: boolean;
  /** 视角过远时，一键飞到饮食版图的街区视角 */
  onZoomToFood: () => void;
  onZoomToPublicLife: () => void;
}

export function ThematicInsightCard(props: ThematicInsightCardProps) {
  const { thematic, panelClass } = props;
  if (thematic.id === 'none') return null;
  return (
    <aside
      data-testid="thematic-insight"
      className={`fixed bottom-28 right-4 z-20 w-[272px] rounded-2xl p-3.5 text-xs ${panelClass}`}
    >
      {thematic.id === 'food' && <FoodInsight {...props} />}
      {thematic.id === 'publicLife' && <PublicLifeInsight {...props} />}
      {['cityMemory', 'natureShape', 'cityMovement', 'cityFunction', 'dayNight'].includes(thematic.id) && (
        <CityStoryInsight thematic={thematic} />
      )}
      {thematic.id === 'compass' && <CompassInsight {...props} />}
      {thematic.id === 'terrain' && <TerrainInsight {...props} />}
    </aside>
  );
}

function CityStoryInsight({ thematic }: { thematic: ThematicState }) {
  const { m } = useI18n();
  const copy = {
    cityMemory: [m.thematic.cityMemoryName, m.thematic.cityMemoryDesc],
    natureShape: [m.thematic.natureShapeName, m.thematic.natureShapeDesc],
    cityMovement: [m.thematic.cityMovementName, m.thematic.cityMovementDesc],
    cityFunction: [m.thematic.cityFunctionName, m.thematic.cityFunctionDesc],
    dayNight: [m.thematic.dayNightName, m.thematic.dayNightDesc],
  } as const;
  if (!(thematic.id in copy)) return null;
  const [title, description] = copy[thematic.id as keyof typeof copy];
  return (
    <>
      <div className="mb-2 text-[13px] font-semibold">{title}</div>
      <p className="m-0 text-[11px] leading-relaxed opacity-70">{description}</p>
      <p className="m-0 mt-2.5 text-[10px] leading-snug opacity-45">© OpenStreetMap contributors · VersaTiles</p>
    </>
  );
}

function PublicLifeInsight({ publicLife, zoom, isDark, onZoomToPublicLife }: ThematicInsightCardProps) {
  const { m, fmt } = useI18n();
  const t = m.thematic;
  const header = <div className="mb-2 text-[13px] font-semibold">{t.publicLifeName}</div>;
  if (zoom < PUBLIC_LIFE_MIN_ZOOM) {
    return (
      <>
        {header}
        <p className="m-0 opacity-70">{t.publicLifeZoomHint}</p>
        <button
          type="button"
          onClick={onZoomToPublicLife}
          data-testid="public-life-zoom-button"
          className={`mt-2.5 flex w-full items-center justify-center rounded-xl py-2 text-xs font-semibold transition ${
            isDark ? 'bg-white text-neutral-950 hover:bg-neutral-200' : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          {t.publicLifeZoomButton}
        </button>
      </>
    );
  }
  if (!publicLife) {
    return (
      <>
        {header}
        <div className="flex items-center gap-2 opacity-70">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{t.publicLifeLoading}</span>
        </div>
      </>
    );
  }

  const labels: Record<PublicLifeGroupId, string> = {
    parks: t.publicLifeParks,
    sports: t.publicLifeSports,
    culture: t.publicLifeCulture,
  };
  const max = Math.max(...publicLife.groups.map((group) => group.count), 1);
  return (
    <>
      {header}
      <div className="mb-2.5 text-[11px] opacity-65">
        {fmt(t.publicLifeCount, { count: publicLife.total })}
      </div>
      <ul className="m-0 list-none space-y-1 p-0">
        {publicLife.groups.map((group) => (
          <li key={group.id} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PUBLIC_LIFE_COLORS[group.id] }} />
            <span className="w-[104px] shrink-0 truncate">{labels[group.id]}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-current/10">
              <span className="block h-full" style={{ width: `${(group.count / max) * 100}%`, backgroundColor: PUBLIC_LIFE_COLORS[group.id] }} />
            </span>
            <span className="w-7 shrink-0 text-right font-mono text-[10px] opacity-60">{group.count}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-2.5 text-[10px] leading-snug opacity-45">{t.publicLifeSource}</p>
    </>
  );
}

/* ========================================================================
 * 饮食版图：大类图例（按视口内数量排序）+ 招牌菜系
 * ======================================================================== */
function FoodInsight({ food, zoom, isDark, onZoomToFood }: ThematicInsightCardProps) {
  const { m, fmt } = useI18n();
  const t = m.thematic;
  const header = <div className="mb-2 text-[13px] font-semibold">{t.foodName}</div>;

  if (zoom < FOOD_MIN_ZOOM) {
    return (
      <>
        {header}
        <p className="m-0 opacity-70">{t.foodZoomHint}</p>
        <button
          type="button"
          onClick={onZoomToFood}
          data-testid="food-zoom-button"
          className={`mt-2.5 flex w-full items-center justify-center rounded-xl py-2 text-xs font-semibold transition ${
            isDark ? 'bg-white text-neutral-950 hover:bg-neutral-200' : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          {t.foodZoomButton}
        </button>
      </>
    );
  }
  if (!food || food.venues === 0) {
    return (
      <>
        {header}
        <div className="flex items-center gap-2 opacity-70">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{t.foodLoading}</span>
        </div>
      </>
    );
  }

  const max = Math.max(...food.groups.map((g) => g.count), 1);
  const cuisineLabel = (c: string) => (isLabeledCuisine(c) ? m.cuisines[c] : prettifyCuisine(c));

  return (
    <>
      {header}
      <div className="mb-2.5 text-[11px] opacity-65">
        {fmt(t.foodVenues, { venues: food.venues, tagged: food.total })}
      </div>
      <ul className="m-0 list-none space-y-1 p-0">
        {food.groups.slice(0, 8).map((g) => (
          <li key={g.id} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: CUISINE_GROUP_COLORS[g.id] }}
            />
            <span className="w-[104px] shrink-0 truncate">{m.cuisineGroups[g.id]}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-current/10">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${(g.count / max) * 100}%`,
                  backgroundColor: CUISINE_GROUP_COLORS[g.id],
                }}
              />
            </span>
            <span className="w-7 shrink-0 text-right font-mono text-[10px] opacity-60">{g.count}</span>
          </li>
        ))}
      </ul>
      {food.topCuisines.length > 0 && (
        <div className="mt-3 border-t border-current/10 pt-2.5">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-55">
            {t.foodSignature}
          </div>
          <div className="flex flex-wrap gap-1">
            {food.topCuisines.map((c) => (
              <span
                key={c.cuisine}
                className="inline-flex items-center gap-1 rounded-full border border-current/12 px-2 py-0.5 text-[11px]"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: CUISINE_GROUP_COLORS[c.group] }}
                />
                {cuisineLabel(c.cuisine)}
                <span className="font-mono text-[10px] opacity-55">{c.count}</span>
              </span>
            ))}
          </div>
        </div>
      )}
      <p className="m-0 mt-2.5 text-[10px] leading-snug opacity-45">{t.foodSource}</p>
    </>
  );
}

/* ========================================================================
 * 街道罗盘
 * ======================================================================== */
function CompassRose({ stats, accent, size = 176 }: { stats: OrientationStats; accent: string; size?: number }) {
  const c = size / 2;
  const R = size / 2 - 16;
  const wedgePath = (startDeg: number, endDeg: number, r: number) => {
    const [x1, y1] = polar(c, c, R * r, startDeg);
    const [x2, y2] = polar(c, c, R * r, endDeg);
    return `M${c},${c} L${x1.toFixed(2)},${y1.toFixed(2)} A${R * r},${R * r} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-hidden="true">
      {[0.5, 1].map((f) => (
        <circle key={f} cx={c} cy={c} r={R * f} fill="none" stroke="currentColor" strokeOpacity={0.15} />
      ))}
      {roseWedges(stats.bins).map((w, i) =>
        w.r > 0 ? <path key={i} d={wedgePath(w.startDeg, w.endDeg, w.r)} fill={accent} fillOpacity={0.9} /> : null
      )}
      {(
        [
          ['N', 0],
          ['E', 90],
          ['S', 180],
          ['W', 270],
        ] as const
      ).map(([label, deg]) => {
        const [x, y] = polar(c, c, R + 9, deg);
        return (
          <text
            key={label}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={9}
            fontWeight={600}
            fill="currentColor"
            opacity={0.6}
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
}

function CompassInsight({ orientation, zoom, accent, onDownloadCompass, downloadingCompass, isDark }: ThematicInsightCardProps) {
  const { m, fmt } = useI18n();
  const t = m.thematic;
  const header = <div className="mb-1 text-[13px] font-semibold">{t.compassName}</div>;

  if (!orientation || orientation.segmentCount === 0) {
    return (
      <>
        {header}
        <p className="m-0 opacity-70">{t.compassEmpty}</p>
      </>
    );
  }

  const verdict =
    orientation.order >= 0.5 ? t.compassGrid : orientation.order >= 0.15 ? t.compassMixed : t.compassOrganic;

  return (
    <>
      {header}
      <div className="flex justify-center">
        <CompassRose stats={orientation} accent={accent} />
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div>
          <div className="text-[10px] tracking-wider opacity-55">{t.compassOrder}</div>
          <div className="font-mono text-xl font-semibold leading-tight">{orientation.order.toFixed(2)}</div>
        </div>
        <div className="text-right">
          <div className="text-[12px] font-semibold">{verdict}</div>
          <div className="text-[11px] opacity-65">
            {fmt(t.compassDominant, { deg: Math.round(orientation.dominantBearing) })}
          </div>
        </div>
      </div>
      <div className="mt-1.5 text-[10px] opacity-55">
        {fmt(t.compassStats, {
          segments: orientation.segmentCount.toLocaleString(),
          km: orientation.totalKm.toFixed(0),
        })}
      </div>
      {zoom < 12 && <div className="mt-1 text-[10px] opacity-55">{t.compassMajorOnly}</div>}
      <button
        type="button"
        onClick={onDownloadCompass}
        disabled={downloadingCompass}
        className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition disabled:opacity-60 ${
          isDark ? 'bg-white text-neutral-950 hover:bg-neutral-200' : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`}
      >
        {downloadingCompass ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        <span>{t.compassDownload}</span>
      </button>
    </>
  );
}

/* ========================================================================
 * 地形：分层设色图例 + 当前淹没水位
 * ======================================================================== */
function TerrainInsight({ thematic, isDark }: ThematicInsightCardProps) {
  const { m, fmt } = useI18n();
  const t = m.thematic;
  const gradient = `linear-gradient(to right, ${HYPSO_STOPS.map(([, c]) => c).join(', ')})`;
  return (
    <>
      <div className="mb-2 text-[13px] font-semibold">{t.terrainName}</div>
      {thematic.terrain.tint && (
        <div className="mb-2">
          <div className="h-2 rounded-full" style={{ background: gradient, opacity: isDark ? 0.75 : 0.9 }} />
          <div className="mt-1 flex justify-between font-mono text-[10px] opacity-60">
            {HYPSO_STOPS.filter((_, i) => i % 2 === 0).map(([ele]) => (
              <span key={ele}>{ele} m</span>
            ))}
          </div>
        </div>
      )}
      {thematic.terrain.seaLevel > 0 && (
        <div className="mb-1.5 flex items-center justify-between">
          <span>{t.terrainSeaLevel}</span>
          <span className="font-mono font-semibold text-sky-600">
            {fmt(t.terrainSeaLevelValue, { m: thematic.terrain.seaLevel })}
          </span>
        </div>
      )}
      {thematic.terrain.seaLevel > 0 && (
        <p className="m-0 mb-1.5 text-[10px] leading-snug opacity-60">{t.terrainFloodNote}</p>
      )}
      <p className="m-0 text-[10px] leading-snug opacity-50">{t.terrainSource}</p>
    </>
  );
}
