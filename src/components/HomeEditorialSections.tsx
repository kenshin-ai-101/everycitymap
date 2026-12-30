/**
 * [INPUT]: 依赖 @/lib/cities 的精选城市与策展视图、@/lib/themes 的主题与拆解层级、@/lib/artworkz、./I18nProvider 与 lucide-react
 * [OUTPUT]: 对外提供 HomeEditorialSections 组件（首页精选地图画廊、使用步骤与 8 层城市剖面展示）
 * [POS]: components 的首页编辑展示区段，被 HomeExperience 在城市云下方渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Download,
  Earth,
  Layers,
  MapPin,
  Palette,
  Search,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { useI18n } from './I18nProvider';
import { CURATED_VIEWS, getCityBySlug } from '@/lib/cities';
import { DECONSTRUCT_LAYERS, getTheme } from '@/lib/themes';
import { encodeArtworkz } from '@/lib/artworkz';
import type { CuratedView } from '@/lib/types';

function buildCuratedViewHref(v: CuratedView): string {
  const hash = encodeArtworkz({
    citySlug: v.citySlug,
    cityName: v.cityName,
    country: v.country,
    timezone: getCityBySlug(v.citySlug)?.timezone ?? 'UTC',
    theme: v.theme,
    mode: v.mode,
    camera: v.camera,
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 720, month: 5, weather: 'clear' },
  });
  return `/studio/${v.citySlug}#artworkz=${hash}`;
}

/** Stylized artistic map card illustration for Selected Maps section */
function CuratedViewPreviewArt({ view }: { view: CuratedView }) {
  const theme = getTheme(view.theme);
  const { m } = useI18n();
  const p = theme.palette;
  const seed = view.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const flip = seed % 2 === 0 ? 1 : -1;

  return (
    <div
      className="relative aspect-[3/2] w-full overflow-hidden"
      style={{ backgroundColor: p.background }}
    >
      <svg
        viewBox="0 0 600 400"
        className="h-full w-full transition-transform duration-700 group-hover:scale-[1.05]"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="600" height="400" fill={p.background} />
        {/* Parks & landcover */}
        <path
          d={
            flip > 0
              ? 'M-20,30 L210,15 L175,165 L-10,145 Z'
              : 'M370,10 L620,25 L610,175 L415,155 Z'
          }
          fill={p.park}
          opacity="0.88"
        />
        <path
          d={
            flip > 0
              ? 'M390,235 L620,210 L620,410 L355,410 Z'
              : 'M-10,235 L215,255 L195,410 L-10,410 Z'
          }
          fill={p.wood}
          opacity="0.76"
        />
        {/* Institutional / urban zones */}
        <rect
          x={flip > 0 ? 255 : 195}
          y={110}
          width={140}
          height={90}
          rx={10}
          fill={p.zoneInstitutional}
          opacity="0.72"
        />
        {/* Signature river / bay */}
        <path
          d={
            view.collection === 'water'
              ? 'M-30,335 C120,270 190,155 315,195 C430,235 495,120 630,55'
              : 'M-30,370 C150,330 240,260 360,210 C475,165 535,105 630,30'
          }
          fill="none"
          stroke={p.water}
          strokeWidth={view.collection === 'water' ? 68 : 42}
          strokeLinecap="round"
        />
        <path
          d={
            view.collection === 'water'
              ? 'M-30,335 C120,270 190,155 315,195 C430,235 495,120 630,55'
              : 'M-30,370 C150,330 240,260 360,210 C475,165 535,105 630,30'
          }
          fill="none"
          stroke={p.waterStroke}
          strokeWidth="2"
          opacity="0.45"
        />
        {/* Fine city grid */}
        <g
          stroke={p.roadMinor}
          strokeWidth="1.2"
          opacity="0.75"
          transform={
            view.mode === '3d'
              ? 'skewX(-14) scale(1.06, 0.92) translate(25, 18)'
              : undefined
          }
        >
          {Array.from({ length: 16 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 42}
              y1={0}
              x2={i * 42 + 45 * flip}
              y2={400}
            />
          ))}
          {Array.from({ length: 11 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1={0}
              y1={i * 40}
              x2={600}
              y2={i * 40 - 22 * flip}
            />
          ))}
        </g>
        {/* 3D Isometric extruded building blocks for 3D cards */}
        {view.mode === '3d' && (
          <g opacity="0.88">
            {[
              [220, 145, 38, 22, 26],
              [268, 128, 32, 26, 44],
              [312, 152, 44, 24, 34],
              [175, 180, 34, 20, 22],
              [362, 125, 36, 22, 52],
              [286, 178, 40, 22, 30],
            ].map(([bx, by, bw, bh, tall], idx) => (
              <g key={idx}>
                <polygon
                  points={`${bx},${by} ${bx + bw},${by - 10} ${bx + bw},${by - 10 - tall} ${bx},${by - tall}`}
                  fill={p.buildingMid}
                  stroke={p.buildingStroke}
                  strokeWidth="0.9"
                />
                <polygon
                  points={`${bx},${by - tall} ${bx + bw},${by - 10 - tall} ${bx + bw - bh},${by - 20 - tall} ${bx - bh},${by - 10 - tall}`}
                  fill={p.buildingTall}
                  stroke={p.buildingStroke}
                  strokeWidth="0.9"
                />
              </g>
            ))}
          </g>
        )}
        {/* Secondary & Primary arteries */}
        <g stroke={p.roadPrimary} strokeWidth="2.4" opacity="0.92">
          <path d="M0,125 L600,82" fill="none" />
          <path d="M125,0 L240,400" fill="none" />
          <path d="M360,0 L435,400" fill="none" />
        </g>
        {/* Motorways / Signature Metro Arteries */}
        <g stroke={p.roadMotorway} strokeWidth="3.6">
          <path d="M0,248 Q285,205 600,262" fill="none" />
          <path d="M235,0 Q295,180 265,400" fill="none" />
        </g>
      </svg>

      {/* Theme pill badge */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-md">
        <span>{m.themes[view.theme].name}</span>
        <span className="opacity-50">·</span>
        <span>{view.mode.toUpperCase()}</span>
      </div>
    </div>
  );
}

interface HomeEditorialSectionsProps {
  onOpenSearch: () => void;
}

export function HomeEditorialSections({ onOpenSearch }: HomeEditorialSectionsProps) {
  const { m } = useI18n();

  return (
    <>
      {/* ================================================================
          SECTION 3: SELECTED MAPS SHOWCASE
         ================================================================ */}
      <section
        id="selected-maps"
        className="border-t border-white/8 bg-[#101217] px-6 py-24 text-white sm:px-10"
      >
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">
                {m.home.nextPerspectiveTitle}
              </h2>
              <p className="mt-2 text-sm text-white/60">
                {m.home.nextPerspectiveSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white transition hover:border-white/45 hover:bg-white/10"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{m.common.searchWorldwide}</span>
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {CURATED_VIEWS.slice(0, 6).map((view) => {
              const href = buildCuratedViewHref(view);
              return (
                <article
                  key={view.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#161921] transition hover:border-white/25"
                >
                  <Link href={href} className="block overflow-hidden">
                    <CuratedViewPreviewArt view={view} />
                  </Link>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-medium text-white/50">
                        <span>{view.cityName}</span>
                        <span>
                          {m.themes[view.theme].name} · {view.mode.toUpperCase()}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-serif text-lg font-bold tracking-tight">
                        <Link href={href} className="hover:underline">
                          {view.title}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/65">
                        {view.description}
                      </p>
                    </div>
                    <Link
                      href={href}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 transition group-hover:text-white"
                    >
                      <span>{m.home.openThisView}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-10">
            <Link
              href="/cities"
              className="inline-flex items-center gap-2 text-sm font-medium text-white/85 transition hover:text-white"
            >
              <span>{m.home.exploreAllCollections}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 4: HOW IT WORKS + CITY SECTION STRATA
         ================================================================ */}
      <section
        id="how-it-works"
        className="bg-[#f8f8f6] px-6 py-24 text-neutral-950 sm:px-10"
      >
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.18em] text-neutral-500 uppercase">
              {m.home.howItWorksKicker}
            </p>
            <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              {m.home.howItWorksTitle}
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              {m.home.howItWorksSubtitle}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            <article className="flex flex-col gap-4 rounded-2xl border border-black/8 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
                <MapPin className="h-4 w-4 text-neutral-900" />
                <span>{m.home.step1Kicker}</span>
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold">
                  {m.home.step1Title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                  {m.home.step1Desc}
                </p>
              </div>
              <ul className="mt-auto space-y-2 border-t border-black/6 pt-4 text-xs text-neutral-700">
                <li className="flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step1Bullet1}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Earth className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step1Bullet2}</span>
                </li>
              </ul>
            </article>

            <article className="flex flex-col gap-4 rounded-2xl border border-black/8 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
                <Palette className="h-4 w-4 text-neutral-900" />
                <span>{m.home.step2Kicker}</span>
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold">
                  {m.home.step2Title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                  {m.home.step2Desc}
                </p>
              </div>
              <ul className="mt-auto space-y-2 border-t border-black/6 pt-4 text-xs text-neutral-700">
                <li className="flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step2Bullet1}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step2Bullet2}</span>
                </li>
              </ul>
            </article>

            <article className="flex flex-col gap-4 rounded-2xl border border-black/8 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
                <Send className="h-4 w-4 text-neutral-900" />
                <span>{m.home.step3Kicker}</span>
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold">
                  {m.home.step3Title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                  {m.home.step3Desc}
                </p>
              </div>
              <ul className="mt-auto space-y-2 border-t border-black/6 pt-4 text-xs text-neutral-700">
                <li className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step3Bullet1}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-neutral-500" />
                  <span>{m.home.step3Bullet2}</span>
                </li>
              </ul>
            </article>
          </div>

          {/* City section strata strip */}
          <div className="mt-14 rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-neutral-500 uppercase">
                  {m.home.anatomyKicker}
                </p>
                <h3 className="mt-1 font-serif text-2xl font-bold">
                  {m.home.anatomyTitle}
                </h3>
              </div>
              <Link
                href="/studio/shanghai?deconstruct=1"
                className="inline-flex w-fit items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{m.home.tryDeconstructShanghai}</span>
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DECONSTRUCT_LAYERS.map((layer) => {
                const lm = m.strata[layer.id];
                return (
                  <div
                    key={layer.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-black/8 bg-[#fafaf8] p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: layer.dotColor }}
                        />
                        <span className="font-mono text-xs text-neutral-400">
                          {layer.index}
                        </span>
                        <span>{lm.name}</span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">
                        {lm.description}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-black/10 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-500">
                      {layer.opaque ? m.home.baseBadge : 'PNG α'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span>{m.home.jumpInto3dStack}</span>
              {(['tokyo', 'shanghai', 'newyork', 'london', 'sanfrancisco', 'paris'] as const).map(
                (slug) => {
                  const c = getCityBySlug(slug)!;
                  return (
                    <Link
                      key={slug}
                      href={`/studio/${slug}?deconstruct=1`}
                      className="rounded-full border border-black/12 bg-white px-3 py-1 font-medium text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white"
                    >
                      {c.name} →
                    </Link>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
