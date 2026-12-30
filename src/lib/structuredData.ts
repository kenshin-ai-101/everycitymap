/**
 * [INPUT]: 依赖 ./cities 的 CURATED_CITIES、./ogCardModel 的 SITE_URL/buildOgImageUrl、./themes 的 THEMES/DECONSTRUCT_LAYER_COUNT 与 ./types 的 City
 * [OUTPUT]: 对外提供 serializeJsonLd、buildHomeJsonLd 与 buildCityGuideJsonLd（零客户端包体开销的 Schema.org JSON-LD 结构化数据生成器）
 * [POS]: lib 的搜索引擎结构化数据层，被 app/page.tsx 与 app/city/[slug]/page.tsx 服务端直出，服务 Google/Bing 富摘要与品牌知识图谱
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { CURATED_CITIES } from './cities';
import { SITE_URL, buildOgImageUrl } from './ogCardModel';
import { DECONSTRUCT_LAYER_COUNT, THEMES } from './themes';
import type { City } from './types';

/** 严格转义 `<` 为 `\u003c`，杜绝内联 `<script type="application/ld+json">` 闭合标签注入 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** 首页 WebApplication + Organization 品牌知识图谱 JSON-LD */
export function buildHomeJsonLd() {
  const ogImage = `${SITE_URL}${buildOgImageUrl()}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'EveryCityMap',
        url: SITE_URL,
        logo: ogImage,
      },
      {
        '@type': 'WebApplication',
        '@id': `${SITE_URL}/#webapp`,
        name: 'EveryCityMap — Custom City Map & 3D Relief Poster Studio',
        url: SITE_URL,
        image: ogImage,
        applicationCategory: 'DesignApplication',
        operatingSystem: 'Any (WebGL2 Browser)',
        publisher: { '@id': `${SITE_URL}/#organization` },
        description: `Create custom city map posters across ${CURATED_CITIES.length}+ curated cities in ${THEMES.length} art themes, ${DECONSTRUCT_LAYER_COUNT}-layer 3D terrain dioramas, 1:1 3-city triptychs, 8K PNG, layered Vector SVG, and 300 DPI bleed PDF.`,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        featureList: [
          `${THEMES.length} curated editorial & neon map themes`,
          `${DECONSTRUCT_LAYER_COUNT}-layer 3D relief diorama & historical time slider`,
          '8000px PNG, layered physical-mm Vector SVG, and 300 DPI 3mm bleed PDF',
          '1:1 equal-scale 3-city triptych & multi-theme ribbon collages',
        ],
      },
    ],
  };
}

/** 65 座 SSG 城市指南页 CreativeWork + GeoCoordinates + BreadcrumbList JSON-LD */
export function buildCityGuideJsonLd(city: City) {
  const pageUrl = `${SITE_URL}/city/${city.slug}`;
  const ogImage = `${SITE_URL}${buildOgImageUrl({
    city: city.slug,
    theme: city.recommendedTheme,
  })}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'EveryCityMap', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Cities', item: `${SITE_URL}/cities` },
          { '@type': 'ListItem', position: 3, name: city.name, item: pageUrl },
        ],
      },
      {
        '@type': 'CreativeWork',
        '@id': `${pageUrl}#poster`,
        name: `${city.name}, ${city.country} Custom City Map Poster`,
        url: pageUrl,
        image: ogImage,
        creator: {
          '@type': 'Organization',
          name: 'EveryCityMap',
          url: SITE_URL,
        },
        about: {
          '@type': 'City',
          name: city.name,
          address: {
            '@type': 'PostalAddress',
            addressCountry: city.country,
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: city.lat,
            longitude: city.lng,
          },
        },
        description: `Design an archival ${city.name} map poster in ${THEMES.length} curated themes, 3D relief diorama, layered Vector SVG, or 300 DPI print-ready PDF.`,
        isAccessibleForFree: true,
      },
    ],
  };
}
