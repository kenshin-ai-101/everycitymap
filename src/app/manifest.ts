/**
 * [INPUT]: 依赖 next 的 MetadataRoute 类型、@/lib/cities 的 CURATED_CITIES 与 @/lib/themes 的 THEMES
 * [OUTPUT]: 默认导出 manifest()，提供符合 W3C 规范的 PWA Web App Manifest（/manifest.webmanifest）
 * [POS]: app 原生 PWA 清单路由，支持浏览器一键桌面安装与快捷直达 Studio / 城市目录 / 打印计算器
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { MetadataRoute } from 'next';
import { CURATED_CITIES } from '@/lib/cities';
import { THEMES } from '@/lib/themes';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EveryCityMap · City Map & 3D Relief Poster Studio',
    short_name: 'EveryCityMap',
    description: `Create archival custom city map posters across ${CURATED_CITIES.length}+ curated cities in ${THEMES.length} art themes, 3D terrain dioramas, 1:1 3-city triptychs, layered Vector SVG, and 300 DPI bleed PDF.`,
    start_url: '/studio',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0d1118',
    theme_color: '#11151d',
    categories: ['design', 'graphics', 'navigation', 'productivity'],
    icons: [
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    shortcuts: [
      {
        name: 'Open Map Studio',
        short_name: 'Studio',
        url: '/studio/tokyo',
      },
      {
        name: 'Explore 65+ Cities',
        short_name: 'Cities',
        url: '/cities',
      },
      {
        name: 'Print Size & 300 DPI Calculator',
        short_name: 'DPI Calc',
        url: '/tools/print-size-calculator',
      },
    ],
  };
}
