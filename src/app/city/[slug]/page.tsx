/**
 * [INPUT]: 依赖 next/navigation、@/components/CityGuideClient 与 @/lib/cities 的 CURATED_CITIES / getCityBySlug
 * [OUTPUT]: 导出 generateStaticParams 与默认 CityGuidePage，为 65 座策展城市生成 SSG 指南页
 * [POS]: app/city/[slug] 静态动态路由入口，校验 slug 后委托 CityGuideClient 渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { notFound } from 'next/navigation';
import { CityGuideClient } from '@/components/CityGuideClient';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';

export function generateStaticParams() {
  return CURATED_CITIES.map((c) => ({ slug: c.slug }));
}

export default async function CityGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) notFound();

  return <CityGuideClient city={city} />;
}
