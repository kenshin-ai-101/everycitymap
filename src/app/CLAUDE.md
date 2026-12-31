# app/
> L2 | 父级: /CLAUDE.md

成员清单
layout.tsx: 根布局，挂载 I18nProvider、Vercel Web Analytics / Speed Insights 与站点默认 OpenGraph/Twitter 动态 /api/og 及 PWA 元信息；`<html lang>` 由 Provider 在客户端同步
page.tsx: 首页，声明 canonical 并服务端直出 WebApplication+Organization JSON-LD 后渲染 HomeExperience
not-found.tsx: 全局品牌 404 兜底页，引导访客直达 Studio、65 城目录或返回首页
error.tsx: 全局客户端运行时错误恢复边界，提供一键重试与返回首页
studio/page.tsx: 默认城市 Studio 入口
studio/[slug]/page.tsx: 指定城市 Studio，按单城/三城/多主题色带/分屏对比/3D 地形沙盘生成动态 OG 与 canonical 元信息并透传 query 给 StudioWorkspace
city/[slug]/page.tsx: 城市指南 SSG（generateStaticParams 覆盖 65 座策展城市 + 专属动态 /api/og、canonical、CreativeWork JSON-LD 与服务端预编码四大工坊直达链接），交互部分委托 CityGuideClient
cities/page.tsx: 城市目录页服务端入口，声明 canonical 并直出 CollectionPage+ItemList JSON-LD 与三城目录 OG 后渲染 CitiesExploreClient
random/page.tsx: 随机跳转到某座策展城市
tools/print-size-calculator/page.tsx: 打印尺寸与 300 DPI 计算器服务端入口，声明 canonical 并直出 HowTo+WebApplication JSON-LD 与专属计算器 OG 后渲染 PrintSizeCalculatorClient
sitemap.ts: App Router 原生站点地图，索引核心静态页与全部 65 座 SSG 城市指南页（共 69 URL）
robots.ts: App Router 原生爬虫协议，放行全站与 /api/og 社交预览图、屏蔽内部瓦片 API 并指向 sitemap.xml
manifest.ts: App Router 原生 PWA Web App Manifest（/manifest.webmanifest），支持桌面独立安装与快捷入口
icon.tsx: App Router 原生 512×512 PNG 动态品牌应用图标路由（/icon）
apple-icon.tsx: App Router 原生 180×180 PNG iOS 主屏幕应用图标路由（/apple-icon）
api/og/route.tsx: 边缘动态 1200×630 PNG 社交分享 OG 大图路由，经 apiGuard 限流与 7 天 CDN 缓存加固并分发至 ogCardViews / ogStudioViews
api/og/ogCardViews.tsx: Satori 1200×630 基础 OG 卡片视图（renderMiniMapSvg、品牌主卡、65 城单城卡与三城联画卡）
api/og/ogStudioViews.tsx: Satori 1200×630 工坊与工具专属 OG 卡片视图（多主题色带卡、分屏对比卡、打印计算器规格卡与等轴测 3D 地形沙盘卡）
api/reverse-geocode/route.ts: 零密钥多语言反向地理编码，BigDataCloud + Nominatim + 多语言 Wikipedia 摘要，按 lang+坐标缓存，8 语言统一精确至城市级
api/city-boundary/route.ts: 按所选城市从 Nominatim 取行政边界 GeoJSON，经 apiGuard 限流、有界缓存与边缘缓存头加固，用于城市扩张专题遮罩
api/ghsl-tile/route.ts: 校验年份与瓦片边界后由 ghslCog 渲染 PNG 并缓存；?probe=1 返回数据源状态，无数据时以空响应隔离
api/historical-tile/route.ts: P3 历史地图同源代理，按 sources.json 商业授权白名单代理 USGS HTMC 百年历史地形图（含 USA Topo 降级）并缓存 PNG
api/city-tide/route.ts: 将纽约 MTA/TransitLab、伦敦 TfL BUSTO/GLA Bus Stops 与巴黎 IDFM 客流按时段转换成 GeoJSON，经 apiGuard 限流与边缘缓存头加固
globals.css: Tailwind 4 全局样式

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
