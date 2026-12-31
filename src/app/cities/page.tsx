/**
 * [INPUT]: 依赖 next、@/components/CitiesExploreClient、@/lib/cities、@/lib/ogCardModel 与 @/lib/structuredData
 * [OUTPUT]: 导出路由 metadata（含三城目录 OG 预览）与默认 CitiesExplorePage，服务端直出 CollectionPage + ItemList JSON-LD 并渲染 CitiesExploreClient
 * [POS]: app/cities 路由入口，承接 65 座策展城市目录检索、SEO 富摘要与 Studio 跳转
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { CitiesExploreClient } from '@/components/CitiesExploreClient';
import { CURATED_CITIES } from '@/lib/cities';
import { buildOgImageUrl } from '@/lib/ogCardModel';
import { buildCitiesDirectoryJsonLd, serializeJsonLd } from '@/lib/structuredData';

const citiesOgUrl = buildOgImageUrl({
  mode: 'triptych',
  cities: ['tokyo', 'paris', 'newyork'],
  title: `${CURATED_CITIES.length}+ CURATED WORLD CITIES`,
});

export const metadata: Metadata = {
  title: `Explore ${CURATED_CITIES.length}+ Curated Cities · EveryCityMap`,
  description: `Browse ${CURATED_CITIES.length} curated city map posters across 6 continents in 22 editorial & neon art themes, 3D relief dioramas, and 300 DPI archival PDFs.`,
  alternates: { canonical: '/cities' },
  openGraph: {
    title: `Explore ${CURATED_CITIES.length}+ Curated Cities · EveryCityMap`,
    description: `Browse ${CURATED_CITIES.length} curated city map posters across 6 continents in 22 editorial themes and 3D terrain dioramas.`,
    images: [
      {
        url: citiesOgUrl,
        width: 1200,
        height: 630,
        alt: 'EveryCityMap curated world city map directory preview',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Explore ${CURATED_CITIES.length}+ Curated Cities · EveryCityMap`,
    description: `Browse ${CURATED_CITIES.length} curated city map posters across 6 continents.`,
    images: [citiesOgUrl],
  },
};

export default function CitiesExplorePage() {
  const jsonLd = serializeJsonLd(buildCitiesDirectoryJsonLd());
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <CitiesExploreClient />
    </>
  );
}
