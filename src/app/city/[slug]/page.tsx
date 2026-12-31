/**
 * [INPUT]: 依赖 next、next/navigation、@/components/CityGuideClient、@/lib/artworkz、@/lib/cities、@/lib/historicalPlaces、@/lib/ogCardModel 与 @/lib/structuredData
 * [OUTPUT]: 导出 generateStaticParams、generateMetadata（65 城专属动态 /api/og 社交预览卡）与默认 CityGuidePage（服务端直出 JSON-LD 与四大工坊双用途直达链接）
 * [POS]: app/city/[slug] 静态动态路由入口，校验 slug 后委托 CityGuideClient 渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CityGuideClient, type CityGuideWorkshops } from '@/components/CityGuideClient';
import { encodeArtworkz } from '@/lib/artworkz';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';
import { getHistoricalPlace } from '@/lib/historicalPlaces';
import {
  buildCompareShareQuery,
  buildDeconstructShareQuery,
  buildOgImageUrl,
  buildRibbonShareQuery,
  buildTriptychShareQuery,
} from '@/lib/ogCardModel';
import { buildCityGuideJsonLd, serializeJsonLd } from '@/lib/structuredData';
import type { City, DeconstructLayout, StudioState, ThemeId } from '@/lib/types';

const PARTNER_PAIRS: Record<string, [string, string]> = {
  tokyo: ['paris', 'newyork'],
  paris: ['tokyo', 'london'],
  shanghai: ['newyork', 'tokyo'],
  newyork: ['london', 'paris'],
  london: ['tokyo', 'newyork'],
  beijing: ['paris', 'rome'],
  sanfrancisco: ['sydney', 'lisbon'],
  venice: ['amsterdam', 'kyoto'],
  kyoto: ['venice', 'florence'],
  singapore: ['hongkong', 'sydney'],
  seoul: ['tokyo', 'shanghai'],
  barcelona: ['paris', 'rome'],
};

function buildCityGuideWorkshops(city: City): CityGuideWorkshops {
  const pairSlugs = PARTNER_PAIRS[city.slug];
  const fallbackPartners = CURATED_CITIES.filter((c) => c.slug !== city.slug);
  const p1 =
    (pairSlugs ? getCityBySlug(pairSlugs[0]) : undefined) ??
    fallbackPartners[0] ??
    CURATED_CITIES[0];
  const p2 =
    (pairSlugs ? getCityBySlug(pairSlugs[1]) : undefined) ??
    fallbackPartners.find((c) => c.slug !== p1.slug) ??
    CURATED_CITIES[1];

  const baseState: StudioState = {
    citySlug: city.slug,
    cityName: city.name,
    country: city.country,
    timezone: city.timezone,
    theme: city.recommendedTheme,
    mode: '3d',
    camera: {
      lng: city.lng,
      lat: city.lat,
      zoom: city.defaultZoom,
      bearing: city.defaultBearing,
      pitch: city.defaultPitch,
    },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 780, month: 5, weather: 'clear' },
  };

  const compareHash = encodeArtworkz({
    ...baseState,
    compare: { mode: 'cities', rightPlace: { slug: p1.slug }, splitPct: 50 },
  });
  const compareHref = `/studio/${city.slug}${buildCompareShareQuery({
    compareMode: 'cities',
    leftTheme: city.recommendedTheme,
    rightCitySlug: p1.slug,
  })}#artworkz=${compareHash}`;

  const ribbonThemes: ThemeId[] = [
    city.recommendedTheme,
    ...(['paper', 'terracotta', 'sunset', 'midnight', 'noir'] as ThemeId[]).filter(
      (id) => id !== city.recommendedTheme
    ),
  ].slice(0, 5);
  const ribbonHash = encodeArtworkz({
    ...baseState,
    ribbon: { themes: ribbonThemes, angle: 'diagonal', darkFrame: false },
  });
  const ribbonHref = `/studio/${city.slug}${buildRibbonShareQuery({
    themes: ribbonThemes,
    angle: 'diagonal',
    darkFrame: false,
  })}#artworkz=${ribbonHash}`;

  const triptychHash = encodeArtworkz({
    ...baseState,
    triptych: {
      slots: [{ slug: city.slug }, { slug: p1.slug }, { slug: p2.slug }],
      themes: [city.recommendedTheme, city.recommendedTheme, city.recommendedTheme],
      layout: 'gallery',
      darkFrame: false,
      equalScale: true,
      seriesTitle: `${city.name.toUpperCase()} · ${p1.name.toUpperCase()} · ${p2.name.toUpperCase()}`,
      baseZoom: Math.max(9.5, Math.min(13.5, city.defaultZoom)),
    },
  });
  const triptychHref = `/studio/${city.slug}${buildTriptychShareQuery({
    cities: [city.slug, p1.slug, p2.slug],
    theme: city.recommendedTheme,
  })}#artworkz=${triptychHash}`;

  const historical = getHistoricalPlace(city.slug);
  const isUsgs = historical?.pilotMode === 'usgs-htmc';
  const decLayout: DeconstructLayout = historical ? 'slab' : 'diorama';
  const deconstructHash = encodeArtworkz({
    ...baseState,
    deconstruct: {
      layout: decLayout,
      axis: 'vertical',
      mask: 'plate',
      ...(isUsgs ? { filmSource: 'historical', filmOn: true } : {}),
    },
  });
  const deconstructHref = `/studio/${city.slug}${buildDeconstructShareQuery({
    theme: city.recommendedTheme,
    layout: decLayout,
  })}#artworkz=${deconstructHash}`;

  return {
    compareHref,
    ribbonHref,
    triptychHref,
    deconstructHref,
    partner1Name: p1.name,
    partner2Name: p2.name,
    ribbonThemes,
    hasHistoricalPilot: Boolean(historical),
  };
}

export function generateStaticParams() {
  return CURATED_CITIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) return {};

  const ogUrl = buildOgImageUrl({ city: city.slug, theme: city.recommendedTheme });
  const title = `${city.name}, ${city.country} Custom Map Poster · EveryCityMap`;
  const description = `Design an archival ${city.name} map poster in 22 curated themes, 3D terrain diorama, layered Vector SVG, or 300 DPI print-ready PDF.`;
  return {
    title,
    description,
    alternates: { canonical: `/city/${city.slug}` },
    openGraph: {
      title,
      description,
      images: [{ url: ogUrl, width: 1200, height: 630, alt: `${city.name} map poster preview` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogUrl],
    },
  };
}

export default async function CityGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) notFound();

  const jsonLd = serializeJsonLd(buildCityGuideJsonLd(city));
  const workshops = buildCityGuideWorkshops(city);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <CityGuideClient city={city} workshops={workshops} />
    </>
  );
}
