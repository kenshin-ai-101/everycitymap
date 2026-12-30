/**
 * [INPUT]: 依赖 next/navigation 的 redirect
 * [OUTPUT]: 默认导出 StudioIndexPage，重定向至默认城市 Studio
 * [POS]: app/studio 根路由重定向壳，保证 `/studio` 稳定落到 `/studio/shanghai`
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { redirect } from 'next/navigation';

export default function StudioIndexPage() {
  redirect('/studio/shanghai');
}
