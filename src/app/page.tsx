/**
 * [INPUT]: 依赖 @/components/HomeExperience
 * [OUTPUT]: 默认导出 HomePage 首页入口组件
 * [POS]: app 根路由 `/` 入口，纯薄壳委托 HomeExperience 渲染首页体验
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { HomeExperience } from '@/components/HomeExperience';

export default function HomePage() {
  return <HomeExperience />;
}
