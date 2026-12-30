/**
 * [INPUT]: 依赖 next、next/navigation、@/components/CityGuideClient、@/lib/cities 的 CURATED_CITIES/getCityBySlug 与 @/lib/ogCardModel
 * [OUTPUT]: 导出 generateStaticParams、generateMetadata（65 城专属动态 /api/og 社交预览卡）与默认 CityGuidePage
 * [POS]: app/city/[slug] 静态动态路由入口，校验 slug 后委托 CityGuideClient 渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CityGuideClient } from '@/components/CityGuideClient';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';
import { buildOgImageUrl } from '@/lib/ogCardModel';
import { buildCityGuideJsonLd, serializeJsonLd } from '@/lib/structuredData';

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
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <CityGuideClient city={city} />
    </>
  );
}
