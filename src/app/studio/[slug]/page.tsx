/**
 * [INPUT]: 依赖 @/components/StudioWorkspace
 * [OUTPUT]: 默认导出 StudioCityPage，解析动态 slug 与 URL 查询参数透传给 StudioWorkspace
 * [POS]: app/studio/[slug] 路由入口，驱动指定城市与分享链接的地图工作台加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { StudioWorkspace } from '@/components/StudioWorkspace';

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

export default async function StudioCityPage({
  params,
  searchParams,
}: StudioPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  return <StudioWorkspace initialSlug={slug} initialQuery={query} />;
}
