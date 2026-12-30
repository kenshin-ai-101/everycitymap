/**
 * [INPUT]: 依赖 @/lib/cities 的精选城市、@/lib/themes、@/lib/atmosphere、./HomeHeroBackdrop、按需懒加载 ./HomeHeroLiveMap / ./CitySearchModal / ./ShareModal、./HomeEditorialSections 与 ./I18nProvider
 * [OUTPUT]: 对外提供 HomeExperience 组件
 * [POS]: components 的首页体验壳层，首屏瞬显静态主题建筑画布并在空闲或交互时渐进挂载 MapLibre 实时 3D 地图，被 app/page 渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Route, Search, Share2 } from 'lucide-react';
import type { MapCanvasHandle } from './MapCanvas';
import { SiteHeader } from './SiteHeader';
import { ThemeSwatch } from './ThemeSwatch';
import { BrandLockup } from './BrandMark';
import { HomeEditorialSections } from './HomeEditorialSections';
import { HomeHeroBackdrop } from './HomeHeroBackdrop';
import { useI18n } from './I18nProvider';

const HomeHeroLiveMap = dynamic(
  () => import('./HomeHeroLiveMap').then((mod) => mod.HomeHeroLiveMap),
  { ssr: false }
);

const CitySearchModal = dynamic(
  () => import('./CitySearchModal').then((mod) => mod.CitySearchModal),
  { ssr: false }
);

const ShareModal = dynamic(
  () => import('./ShareModal').then((mod) => mod.ShareModal),
  { ssr: false }
);
import {
  CURATED_CITIES,
  getCityBySlug,
  HERO_FEATURED_CITIES,
} from '@/lib/cities';
import { getTheme, THEMES } from '@/lib/themes';
import { getCityClock } from '@/lib/atmosphere';
import type {
  AtmosphereState,
  CameraState,
  City,
  Continent,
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
  const [liveMapEnabled, setLiveMapEnabled] = useState(false);
  const [liveMapReady, setLiveMapReady] = useState(false);

  const enableLiveMap = useCallback(() => {
    setLiveMapEnabled(true);
  }, []);

  // Tick real-time city clocks on client only (prevents SSR hydration mismatch)
  useEffect(() => {
    const initialTick = setTimeout(() => setNow(new Date()), 0);
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(id);
    };
  }, []);

  // Progressively mount the 1 MB MapLibre hero once the main thread is idle (or earlier on interaction)
  useEffect(() => {
    if (liveMapEnabled) return;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(() => setLiveMapEnabled(true), {
        timeout: 900,
      });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = setTimeout(() => setLiveMapEnabled(true), 600);
    return () => clearTimeout(timer);
  }, [liveMapEnabled]);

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
    setLiveMapEnabled(true);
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
        onPointerDown={enableLiveMap}
        onWheel={enableLiveMap}
        className="relative h-screen min-h-[680px] w-full overflow-hidden"
      >
        {/* Instant SSR architectural preview + progressively mounted live 3D WebGL Map */}
        <div className="absolute inset-0 z-0">
          <HomeHeroBackdrop
            citySlug={activeCity.slug}
            themeId={themeId}
            hidden={liveMapReady}
          />
          {liveMapEnabled && (
            <HomeHeroLiveMap
              mapHandleRef={mapRef}
              initialCamera={heroCamera}
              themeId={themeId}
              layers={heroLayers}
              atmosphere={heroAtmosphere}
              timezone={activeCity.timezone}
              onMapReady={() => setLiveMapReady(true)}
            />
          )}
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
                  onClick={() => {
                    setLiveMapEnabled(true);
                    setShareOpen(true);
                  }}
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

      <HomeEditorialSections onOpenSearch={() => setSearchOpen(true)} />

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

      {searchOpen && (
        <CitySearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onSelect={handleSelectSearchCity}
          isDark={theme.isDarkUi}
        />
      )}

      {shareOpen && (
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
      )}
    </main>
  );
}
