/**
 * [INPUT]: 依赖 next/link、next/navigation、lucide-react、./SiteHeader、./CitySearchModal、./I18nProvider 与 @/lib 的 cities / themes / artworkz / types
 * [OUTPUT]: 对外提供 CitiesExploreClient，按大洲与主题策展视图浏览与筛选 65 座城市目录并直达 Studio
 * [POS]: components 的城市目录交互客户端视图，由服务端 app/cities/page.tsx 装配以保留零客户端增量的 JSON-LD 与路由元数据
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Compass, Layers, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { CitySearchModal } from '@/components/CitySearchModal';
import { useI18n } from '@/components/I18nProvider';
import { CURATED_CITIES, CURATED_VIEWS, getCityBySlug } from '@/lib/cities';
import { getTheme } from '@/lib/themes';
import { encodeArtworkz } from '@/lib/artworkz';
import type { Continent, CuratedView, GeocoderResult } from '@/lib/types';

const CONTINENTS: ('All' | Continent)[] = [
  'All',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
];

const COLLECTIONS = [
  { id: 'all', label: 'All perspectives' },
  { id: 'water', label: 'Water & rivers' },
  { id: 'grid', label: 'Street grids' },
  { id: 'perspectives', label: '3D perspectives' },
] as const;

export function CitiesExploreClient() {
  const { m, fmt } = useI18n();
  const router = useRouter();
  const [collection, setCollection] = useState<'all' | 'water' | 'grid' | 'perspectives'>('all');
  const [continent, setContinent] = useState<'All' | Continent>('All');
  const [filterText, setFilterText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const filteredViews = useMemo(
    () =>
      collection === 'all'
        ? CURATED_VIEWS
        : CURATED_VIEWS.filter((v) => v.collection === collection),
    [collection]
  );

  const filteredCities = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return CURATED_CITIES.filter((c) => {
      if (continent !== 'All' && c.continent !== continent) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.nativeName.toLowerCase().includes(q) &&
        !c.country.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [continent, filterText]);

  const viewHref = (v: CuratedView) => {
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
  };

  const handleSelectWorldwide = (place: GeocoderResult) => {
    if (place.slug) {
      router.push(`/studio/${encodeURIComponent(place.slug)}`);
    } else {
      const slug = place.name.toLowerCase().replace(/\s+/g, '-');
      const params = new URLSearchParams({
        lat: String(place.lat),
        lng: String(place.lng),
        name: place.name,
        country: place.country,
      });
      router.push(`/studio/${encodeURIComponent(slug)}?${params.toString()}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-neutral-950">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-6 py-14 sm:px-10">
        {/* Hero Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-black/8 pb-10 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-neutral-500 uppercase">
              <Compass className="h-3.5 w-3.5" />
              <span>{m.citiesPage.kicker}</span>
            </div>
            <h1 className="mt-2 font-serif text-4xl font-black tracking-tight sm:text-5xl">
              {m.citiesPage.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-600">
              {m.citiesPage.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex w-fit items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{m.common.searchWorldwide}</span>
          </button>
        </div>

        {/* Selected Maps & Collections */}
        <section id="selected-title" className="py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-serif text-2xl font-bold">{m.citiesPage.selectedPerspectives}</h2>
            <div className="flex flex-wrap gap-1.5">
              {COLLECTIONS.map((col) => {
                const colLabel =
                  col.id === 'all'
                    ? m.citiesPage.colAll
                    : col.id === 'water'
                      ? m.citiesPage.colWater
                      : col.id === 'grid'
                        ? m.citiesPage.colGrid
                        : m.citiesPage.colPerspectives;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setCollection(col.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      collection === col.id
                        ? 'bg-neutral-950 text-white'
                        : 'border border-black/12 bg-white text-neutral-700 hover:border-black/35'
                    }`}
                  >
                    {colLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-3">
            {filteredViews.map((v) => {
              const t = getTheme(v.theme);
              return (
                <article
                  key={v.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-black/10 bg-white shadow-xs transition hover:shadow-lg"
                >
                  <Link
                    href={viewHref(v)}
                    className="relative block aspect-[16/10] overflow-hidden p-5"
                    style={{ backgroundColor: t.palette.background }}
                  >
                    <svg
                      viewBox="0 0 400 250"
                      className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-105"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <rect width="400" height="250" fill={t.palette.background} />
                      <path d="M0,18 L145,8 L120,115 L0,100 Z" fill={t.palette.park} opacity="0.85" />
                      <path
                        d="M-20,210 C80,165 140,95 225,125 C305,152 340,75 420,35"
                        fill="none"
                        stroke={t.palette.water}
                        strokeWidth="44"
                        strokeLinecap="round"
                      />
                      <g stroke={t.palette.roadMinor} strokeWidth="1" opacity="0.7">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <line key={i} x1={i * 36} y1={0} x2={i * 36 + 32} y2={250} />
                        ))}
                        {Array.from({ length: 8 }).map((_, i) => (
                          <line key={i} x1={0} y1={i * 34} x2={400} y2={i * 34 - 14} />
                        ))}
                      </g>
                      <path d="M0,152 Q195,126 400,164" fill="none" stroke={t.palette.roadMotorway} strokeWidth="3" />
                      <path d="M168,0 Q206,120 185,250" fill="none" stroke={t.palette.roadPrimary} strokeWidth="2.2" />
                    </svg>
                    <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-md">
                      {m.themes[v.theme].name} · {v.mode.toUpperCase()}
                    </span>
                  </Link>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="text-[11px] font-medium text-neutral-500">
                        {v.cityName} · {v.country}
                      </div>
                      <h3 className="mt-1 font-serif text-lg font-bold">
                        <Link href={viewHref(v)} className="hover:underline">
                          {v.title}
                        </Link>
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                        {v.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between pt-2 text-xs">
                      <Link
                        href={viewHref(v)}
                        className="inline-flex items-center gap-1 font-semibold text-neutral-950 hover:underline"
                      >
                        {m.common.openInStudio} <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        href={`/studio/${v.citySlug}?theme=${v.theme}&deconstruct=1`}
                        className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-950"
                      >
                        <Layers className="h-3.5 w-3.5" /> {m.common.cityLayers}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Global Curated City Directory */}
        <section className="border-t border-black/8 py-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-2xl font-bold">
                {fmt(m.citiesPage.directoryTitle, { count: filteredCities.length })}
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {m.citiesPage.directorySubtitle}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-black/14 bg-white px-3.5 py-2">
              <Search className="h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={m.citiesPage.filterPlaceholder}
                className="w-44 bg-transparent text-xs outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {CONTINENTS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setContinent(c)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  continent === c
                    ? 'bg-neutral-950 text-white'
                    : 'border border-black/10 bg-white text-neutral-700 hover:border-black/30'
                }`}
              >
                {c === 'All' ? m.common.all : m.continents[c]}
              </button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCities.map((city) => {
              const recTheme = getTheme(city.recommendedTheme);
              return (
                <div
                  key={city.slug}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-black/8 bg-white p-4 transition hover:border-black/25 hover:shadow-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/city/${city.slug}`}
                      className="flex items-baseline gap-2 hover:underline"
                    >
                      <span className="truncate font-serif text-base font-bold">
                        {city.name}
                      </span>
                      {city.nativeName !== city.name && (
                        <span className="truncate text-xs text-neutral-400">
                          {city.nativeName}
                        </span>
                      )}
                    </Link>
                    <div className="mt-0.5 text-xs text-neutral-500">
                      {city.country} · <span className="italic">{city.tagline}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/studio/${city.slug}?theme=${city.recommendedTheme}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/12 px-3 py-1.5 text-[11px] font-semibold transition hover:bg-neutral-950 hover:text-white"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: recTheme.palette.water }}
                      />
                      {m.common.studio}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <CitySearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSelectWorldwide}
      />
    </div>
  );
}
