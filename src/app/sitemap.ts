/**
 * [INPUT]: 依赖 next 的 MetadataRoute、@/lib/cities 的 CURATED_CITIES 与 @/lib/ogCardModel 的 SITE_URL
 * [OUTPUT]: 默认导出 sitemap 函数，自动生成涵盖核心页面与全部 65 座 SSG 城市指南页的标准 sitemap.xml
 * [POS]: app 原生站点地图元数据路由，服务搜索引擎全量索引与自然搜索获客
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { MetadataRoute } from 'next';
import { CURATED_CITIES } from '@/lib/cities';
import { SITE_URL } from '@/lib/ogCardModel';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/cities`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/studio`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/tools/print-size-calculator`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];

  const cityEntries: MetadataRoute.Sitemap = CURATED_CITIES.map((city) => ({
    url: `${SITE_URL}/city/${city.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.85,
  }));

  return [...staticEntries, ...cityEntries];
}
