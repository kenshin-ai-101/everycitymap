# app/
> L2 | 父级: /CLAUDE.md

成员清单
layout.tsx: 根布局，挂载 I18nProvider；`<html lang>` 由 Provider 在客户端同步
page.tsx: 首页，渲染 HomeExperience
studio/page.tsx: 默认城市 Studio 入口
studio/[slug]/page.tsx: 指定城市 Studio，透传 query（theme/mode/lat/lng 等）给 StudioWorkspace
city/[slug]/page.tsx: 城市指南 SSG（generateStaticParams 覆盖 65 座策展城市），交互部分委托 CityGuideClient
cities/page.tsx: 城市目录页（按大洲分组）
random/page.tsx: 随机跳转到某座策展城市
tools/print-size-calculator/page.tsx: 打印尺寸 / PPI 计算器
api/reverse-geocode/route.ts: 零密钥反向地理编码，Nominatim + BigDataCloud + Wikipedia 摘要，带内存缓存；目前固定英文结果
globals.css: Tailwind 4 全局样式

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
