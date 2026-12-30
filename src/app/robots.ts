/**
 * [INPUT]: 依赖 next 的 MetadataRoute 与 @/lib/ogCardModel 的 SITE_URL
 * [OUTPUT]: 默认导出 robots 函数，输出标准 robots.txt（放行全站与 /api/og 社交预览图、屏蔽内部瓦片数据 API 并声明 sitemap.xml）
 * [POS]: app 原生爬虫协议元数据路由，引导搜索引擎与社交预览爬虫精准抓取
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/ogCardModel';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/og'],
        disallow: [
          '/api/reverse-geocode',
          '/api/city-boundary',
          '/api/ghsl-tile',
          '/api/historical-tile',
          '/api/city-tide',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
