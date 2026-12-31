/**
 * [INPUT]: 依赖 @/components/HomeExperience 与 @/lib/structuredData 的 buildHomeJsonLd / serializeJsonLd
 * [OUTPUT]: 默认导出 HomePage 首页入口组件（服务端直出 WebApplication + Organization JSON-LD）
 * [POS]: app 根路由 `/` 入口，纯服务端薄壳委托 HomeExperience 渲染首页体验
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { HomeExperience } from '@/components/HomeExperience';
import { buildHomeJsonLd, serializeJsonLd } from '@/lib/structuredData';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function HomePage() {
  const jsonLd = serializeJsonLd(buildHomeJsonLd());
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <HomeExperience />
    </>
  );
}
