/**
 * [INPUT]: 依赖 @/lib/cities 的精选城市与策展视图，依赖 @/lib/themes、@/lib/atmosphere，依赖 ./I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 HomeExperience 组件
 * [POS]: components 的首页体验，被 app/page 渲染；本地时钟通过定时器客户端更新以保持 SSR 水合一致
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Download,
  Earth,
  Layers,
  MapPin,
  Palette,
  Route,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { MapCanvas, type MapCanvasHandle } from './MapCanvas';
import { SiteHeader } from './SiteHeader';
import { ThemeSwatch } from './ThemeSwatch';
import { CitySearchModal } from './CitySearchModal';
import { ShareModal } from './ShareModal';
import { BrandLockup } from './BrandMark';
import { useI18n } from './I18nProvider';
import {
  CURATED_CITIES,
  CURATED_VIEWS,
  getCityBySlug,
  HERO_FEATURED_CITIES,
} from '@/lib/cities';
import { DECONSTRUCT_LAYERS, getTheme, THEMES } from '@/lib/themes';
import { getCityClock } from '@/lib/atmosphere';
import { encodeArtworkz } from '@/lib/artworkz';
import type {
  AtmosphereState,
  CameraState,
  City,
  Continent,
  CuratedView,
  GeocoderResult,
  ThemeId,
} from '@/lib/types';

const CONTINENT_ACCENT: Record<Continent, string> = {
  Asia: '#d97757',
  Europe: '#6ea4d4',
  'North America': '#6ab587',
  'South America': '#e0a943',
  Africa: '#c46f85',
  Oceania: '#9b7ec8',
};

const WEIGHT_SIZE: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'text-lg sm:text-xl opacity-55',
  2: 'text-xl sm:text-2xl opacity-68',
  3: 'text-2xl sm:text-3xl opacity-80',
  4: 'text-3xl sm:text-[34px] opacity-90',
  5: 'text-4xl sm:text-[44px] opacity-100',
};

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

export function HomeExperience() {
  const { m, fmt } = useI18n();
  const router = useRouter();
  const mapRef = useRef<MapCanvasHandle | null>(null);

  const [activeCity, setActiveCity] = useState<City>(
    () => getCityBySlug('newyork') ?? CURATED_CITIES[0]
  );
  const [themeId, setThemeId] = useState<ThemeId>('atlas');
  const [now, setNow] = useState<Date | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  // Tick real-time city clocks on client only (prevents SSR hydration mismatch)
  useEffect(() => {
    const initialTick = setTimeout(() => setNow(new Date()), 0);
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(id);
    };
  }, []);

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const activeClock = useMemo(
    () =>
      now
        ? getCityClock(activeCity.timezone, activeCity.lng, now)
        : {
            minutes: 720,
            timeText: '--:--',
            dateText: '',
            utcOffsetText: 'UTC',
            month: 5,
          },
    [activeCity, now]
  );

  const heroCamera: CameraState = useMemo(() => {
    const feat = HERO_FEATURED_CITIES.find((f) => f.slug === activeCity.slug);
    if (feat) {
      return {
        lng: feat.lng,
        lat: feat.lat,
        zoom: feat.zoom,
        bearing: feat.bearing,
        pitch: feat.pitch,
      };
    }
    return {
      lng: activeCity.lng,
      lat: activeCity.lat,
      zoom: Math.max(activeCity.defaultZoom + 1.2, 11.4),
      bearing: -14,
      pitch: 44,
    };
  }, [activeCity]);

  const heroAtmosphere: AtmosphereState = useMemo(
    () => ({
      live: true,
      minutes: activeClock.minutes,
      month: activeClock.month,
      weather: 'clear',
    }),
    [activeClock.minutes, activeClock.month]
  );

  const switchHeroCity = (city: City, overrideTheme?: ThemeId) => {
    setActiveCity(city);
    if (overrideTheme) setThemeId(overrideTheme);
    const feat = HERO_FEATURED_CITIES.find((f) => f.slug === city.slug);
    mapRef.current?.flyTo(
      feat
        ? {
            lng: feat.lng,
            lat: feat.lat,
            zoom: feat.zoom,
            bearing: feat.bearing,
            pitch: feat.pitch,
          }
        : {
            lng: city.lng,
            lat: city.lat,
            zoom: Math.max(city.defaultZoom + 1.2, 11.4),
            bearing: -14,
            pitch: 44,
          },
      1500
    );
  };

  const handleSelectSearchCity = (place: GeocoderResult) => {
    if (place.slug) {
      router.push(`/studio/${encodeURIComponent(place.slug)}?theme=${themeId}`);
    } else {
      const slug = place.name.toLowerCase().replace(/\s+/g, '-');
      const params = new URLSearchParams({
        theme: themeId,
        lat: String(place.lat),
        lng: String(place.lng),
        name: place.name,
        country: place.country,
      });
      router.push(`/studio/${encodeURIComponent(slug)}?${params.toString()}`);
    }
  };

  const buildCuratedViewHref = (v: CuratedView) => {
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

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/studio/${activeCity.slug}?theme=${themeId}`;
  }, [activeCity.slug, themeId]);

  const heroLayers = useMemo(
    () => ({
      hideAllLabels: true,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    }),
    []
  );

  return (
    <main className="min-h-screen w-full overflow-x-hidden">
      {/* ================================================================
          SECTION 1: FULL-BLEED INTERACTIVE 3D HERO
         ================================================================ */}
      <section
        id="map"
        data-ui-theme={theme.isDarkUi ? 'night' : 'light'}
        className="relative h-screen min-h-[680px] w-full overflow-hidden"
      >
        {/* Interactive 3D Map Background */}
        <div className="absolute inset-0 z-0">
          <MapCanvas
            ref={mapRef}
            initialCamera={heroCamera}
            themeId={themeId}
            mode="3d"
            layers={heroLayers}
            isolatedLayer="all"
            atmosphere={heroAtmosphere}
            timezone={activeCity.timezone}
          />
        </div>

        {/* Soft radial editorial legibility halo behind top-left title & bottom strip */}
        <div
          className="pointer-events-none absolute inset-0 z-[5] transition-colors duration-500"
          style={{
            background: theme.isDarkUi
              ? 'radial-gradient(ellipse 46% 48% at 14% 20%, rgba(8,11,16,0.72) 0%, rgba(8,11,16,0.22) 55%, rgba(8,11,16,0) 100%), linear-gradient(to top, rgba(8,11,16,0.78) 0%, rgba(8,11,16,0.18) 18%, rgba(8,11,16,0) 34%)'
              : 'radial-gradient(ellipse 46% 48% at 14% 20%, rgba(252,252,250,0.82) 0%, rgba(252,252,250,0.28) 55%, rgba(252,252,250,0) 100%), linear-gradient(to top, rgba(252,252,250,0.88) 0%, rgba(252,252,250,0.22) 18%, rgba(252,252,250,0) 34%)',
          }}
        />

        {/* Overlay Navigation & Editorial HUD */}
        <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between">
          <SiteHeader overlay dark={theme.isDarkUi} />

          {/* Top-Left Giant Editorial Title */}
          <div className="pointer-events-none px-6 sm:px-10 -mt-auto mb-auto pt-2 sm:pt-4">
            <div
              className={`max-w-2xl transition-colors ${
                theme.isDarkUi ? 'text-white' : 'text-neutral-950'
              }`}
            >
              <p className="text-[11px] font-bold tracking-[0.2em] uppercase opacity-70">
                {m.home.yourMapOf}
              </p>
              <h1 className="mt-1.5 font-serif text-[clamp(2.75rem,6.5vw,5.4rem)] font-black leading-[0.94] tracking-[-0.025em] uppercase">
                {activeCity.name}
              </h1>
              <div className="mt-2.5 font-serif text-lg sm:text-xl opacity-85">
                {activeCity.country}
                {activeCity.nativeName !== activeCity.name && (
                  <span className="ml-2.5 opacity-60">{activeCity.nativeName}</span>
                )}
              </div>

              <div className="mt-2.5 flex items-baseline gap-2.5 font-mono">
                <strong className="text-2xl font-normal tracking-tight sm:text-3xl">
                  {activeClock.timeText}
                </strong>
                <span className="text-xs tracking-wider opacity-70">
                  {m.common.live} · {activeClock.utcOffsetText}
                </span>
              </div>

              <div className="pointer-events-auto mt-2 flex items-center gap-2 text-xs opacity-65">
                <span>{activeCity.tagline}</span>
                <span>·</span>
                <a
                  href="#city-cloud"
                  className="underline decoration-current/40 underline-offset-4 hover:opacity-100"
                >
                  {m.home.changeCity}
                </a>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="underline decoration-current/40 underline-offset-4 hover:opacity-100"
                >
                  {m.common.searchWorldwide}
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Bar: Cities Across Time (Left) + 8 Theme Swatches & Enter Studio CTA (Right) */}
          <div className="pointer-events-none flex flex-col justify-between gap-5 px-6 pb-6 sm:px-10 lg:flex-row lg:items-end">
            {/* Cities Across Time · Live */}
            <div
              className={`pointer-events-auto max-w-3xl transition-colors ${
                theme.isDarkUi ? 'text-white' : 'text-neutral-950'
              }`}
            >
              <div className="mb-2 text-[10px] font-bold tracking-[0.18em] uppercase opacity-65">
                {m.home.citiesAcrossTimeLive}
              </div>
              <div className="grid grid-cols-3 gap-x-4 gap-y-2 border-t border-current/15 pt-2.5 sm:grid-cols-6">
                {HERO_FEATURED_CITIES.map((fc) => {
                  const clk = now
                    ? getCityClock(fc.timezone, fc.lng, now)
                    : { timeText: '--:--' };
                  const isCurrent = activeCity.slug === fc.slug;
                  return (
                    <button
                      key={fc.slug}
                      type="button"
                      onClick={() => {
                        const c = getCityBySlug(fc.slug);
                        if (c) switchHeroCity(c, fc.theme);
                      }}
                      className={`group border-l border-current/12 pl-2.5 text-left transition first:border-l-0 first:pl-0 ${
                        isCurrent ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-baseline gap-1.5 text-xs font-semibold whitespace-nowrap">
                        <span className={isCurrent ? 'underline underline-offset-4' : ''}>
                          {fc.label}
                        </span>
                        <span className="font-mono text-[11px] font-normal opacity-80">
                          {clk.timeText}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-serif text-[11px] italic opacity-65">
                        {fc.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: 8 Theme Thumbnails + Share / Routes / Enter City */}
            <div className="pointer-events-auto flex flex-col items-start gap-3 lg:items-end">
              <div className="flex flex-wrap items-center gap-2">
                {THEMES.map((t) => (
                  <ThemeSwatch
                    key={t.id}
                    themeId={t.id}
                    active={themeId === t.id}
                    onClick={() => setThemeId(t.id)}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                    theme.isDarkUi
                      ? 'text-white/80 hover:bg-white/12 hover:text-white'
                      : 'text-neutral-700 hover:bg-black/6 hover:text-neutral-950'
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{m.common.share}</span>
                </button>

                <Link
                  href={`/studio/${activeCity.slug}?theme=${themeId}&panel=routes`}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                    theme.isDarkUi
                      ? 'text-white/85 hover:bg-white/12 hover:text-white'
                      : 'text-neutral-800 hover:bg-black/6 hover:text-neutral-950'
                  }`}
                >
                  <Route className="h-3.5 w-3.5" />
                  <span>{m.home.routes}</span>
                </Link>

                <Link
                  href={`/studio/${activeCity.slug}?theme=${themeId}`}
                  className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold shadow-lg transition hover:scale-[1.02] ${
                    theme.isDarkUi
                      ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                      : 'bg-neutral-950 text-white hover:bg-neutral-800'
                  }`}
                >
                  <span>{m.home.enterCity}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 2: NATIVE-SCRIPT WORLD CITY CLOUD
         ================================================================ */}
      <section
        id="city-cloud"
        className="bg-[#0b0c0f] px-6 py-24 text-white sm:px-10"
      >
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-8 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">
                {m.home.chooseCityTitle}
              </h2>
              <p className="mt-2 text-sm text-white/55">
                {m.home.chooseCitySubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-medium text-white transition hover:border-white/45 hover:bg-white/10"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{m.home.searchAllCities}</span>
            </button>
          </div>

          <div className="mt-10 flex flex-wrap items-baseline gap-x-5 gap-y-3 leading-tight">
            {CURATED_CITIES.map((city) => {
              const isSelected = activeCity.slug === city.slug;
              const accent = CONTINENT_ACCENT[city.continent];
              return (
                <button
                  key={city.slug}
                  type="button"
                  title={`${city.name}, ${city.country}`}
                  onClick={() => {
                    switchHeroCity(city, city.recommendedTheme);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={
                    isSelected ? { color: accent } : undefined
                  }
                  className={`font-serif font-bold tracking-tight transition-all duration-200 hover:scale-[1.04] hover:opacity-100 ${
                    WEIGHT_SIZE[city.weight]
                  }`}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = accent;
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) e.currentTarget.style.color = '';
                  }}
                >
                  {city.nativeName}
                </button>
              );
            })}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-sm">
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/50">
              {(Object.entries(CONTINENT_ACCENT) as [Continent, string][]).map(
                ([cont, col]) => (
                  <span key={cont} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: col }}
                    />
                    {m.continents[cont]}
                  </span>
                )
              )}
            </div>
            <Link
              href="/cities"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 transition hover:text-white"
            >
              <span>{fmt(m.home.browseCityGuides, { count: CURATED_CITIES.length })}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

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
              onClick={() => setSearchOpen(true)}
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

      {/* ================================================================
          SECTION 5: FOOTER
         ================================================================ */}
      <footer className="bg-[#0b0c0f] px-6 py-16 text-white sm:px-10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <BrandLockup inverted />
            <p className="mt-3 max-w-xs text-sm text-white/60">
              {m.home.footerTagline}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-3 md:col-span-7">
            <div className="space-y-2.5">
              <div className="font-semibold text-white">{m.home.footerExplore}</div>
              <Link href="/cities" className="block text-white/60 hover:text-white">
                {m.home.footerSelectedMaps}
              </Link>
              <Link href="/#city-cloud" className="block text-white/60 hover:text-white">
                {m.home.footerCityCloud}
              </Link>
              <Link href="/random" className="block text-white/60 hover:text-white">
                {m.nav.surpriseMe}
              </Link>
            </div>
            <div className="space-y-2.5">
              <div className="font-semibold text-white">{m.home.footerCreate}</div>
              <Link href="/studio/shanghai" className="block text-white/60 hover:text-white">
                {m.home.footerMapStudio}
              </Link>
              <Link
                href="/studio/shanghai?deconstruct=1"
                className="block text-white/60 hover:text-white"
              >
                {m.home.footerDeconstruct}
              </Link>
              <Link
                href="/tools/print-size-calculator"
                className="block text-white/60 hover:text-white"
              >
                {m.nav.printCalculator}
              </Link>
            </div>
            <div className="space-y-2.5">
              <div className="font-semibold text-white">{m.home.footerMapData}</div>
              <span className="block text-white/55">
                OpenStreetMap contributors
              </span>
              <span className="block text-white/55">OpenFreeMap Vector Tiles</span>
              <span className="block text-white/55">AWS Terrarium 3D DEM</span>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-12 flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-white/45">
          <span>{m.home.footerEdition}</span>
          <span>© OpenStreetMap contributors · ODbL 1.0</span>
        </div>
      </footer>

      <CitySearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSelectSearchCity}
        isDark={theme.isDarkUi}
      />

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        getCanvas={() => mapRef.current?.getCanvasElement() ?? null}
        citySlug={activeCity.slug}
        cityName={activeCity.name}
        country={activeCity.country}
        themeId={themeId}
        lat={activeCity.lat}
        lng={activeCity.lng}
        shareUrl={shareUrl}
      />
    </main>
  );
}
