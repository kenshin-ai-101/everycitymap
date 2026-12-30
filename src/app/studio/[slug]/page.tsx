/**
 * [INPUT]: 依赖 next、@/components/StudioWorkspace、@/lib/cities 与 @/lib/ogCardModel
 * [OUTPUT]: 导出 generateMetadata（按城市与主题生成动态 /api/og 社交预览卡）与默认 StudioCityPage
 * [POS]: app/studio/[slug] 路由入口，驱动指定城市与分享链接的地图工作台加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { StudioWorkspace } from '@/components/StudioWorkspace';
import { getCityBySlug } from '@/lib/cities';
import { buildOgImageUrl } from '@/lib/ogCardModel';

interface StudioPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    theme?: string;
    mode?: string;
    panel?: string;
    deconstruct?: string;
    lat?: string;
    lng?: string;
    name?: string;
    country?: string;
    poi?: string;
  }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: StudioPageProps): Promise<Metadata> {
  const { slug } = await params;
  const query = await searchParams;
  const curated = getCityBySlug(slug);
  const label =
    query.name?.trim() ||
    curated?.name ||
    decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  const ogUrl = buildOgImageUrl({
    city: curated?.slug ?? slug,
    theme: query.theme ?? curated?.recommendedTheme,
  });
  const title = `${label} Map Studio · EveryCityMap`;
  const description = `Customize ${label} in 22 map themes, 3D terrain relief, 3-city triptychs, 8K PNG, Vector SVG, and 300 DPI print PDF.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: ogUrl, width: 1200, height: 630, alt: `${label} custom map preview` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogUrl],
    },
  };
}

export default async function StudioCityPage({
  params,
  searchParams,
}: StudioPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  return <StudioWorkspace initialSlug={slug} initialQuery={query} />;
}
