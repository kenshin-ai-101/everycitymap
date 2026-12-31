# EveryCityMap - 把任意真实城市渲染成可挂墙的艺术地图海报
Next.js 16.5 (App Router) + React 19.3 + TypeScript + Tailwind 4 + MapLibre GL 6 + Three.js 0.187 + JSZip

@AGENTS.md

<directory>
src/app/ - 路由层：首页、Studio、65 城指南 SSG、打印尺寸计算器、动态 OG/PWA 清单图标/sitemap/robots、404/Error 边界与 6 条服务端 API（6 子目录：studio、city、cities、tools、random、api）
src/components/ - 客户端交互层：Studio 工作台、全主题联展与色带/三联/对比/JSON 弹窗、3D 城市剖面与空间故事标注、共享导出/分享弹窗、i18n 上下文（2 个子目录：deconstruct、studio）
src/lib/ - 领域与引擎层：22 套主题与 JSON 编解码、城市剖面样式、离屏导出引擎、海报/SVG/300 DPI 出血 PDF 合成、P3 历史策展与合规数据源注册表、GPX、地理编码、MVT 编解码、OG/JSON-LD、零 Cookie 埋点、i18n 字典、专题层 (2子目录: i18n, thematic)
tests/ - 零依赖 Node 24 原生单元测试与 GEB/i18n/数据源授权/Bundle 边界门禁（ts-loader.mjs、core-engines.test.mts、shackles-geb.test.mts）
scripts/ - 构建产物校验与生产冒烟脚本（check-bundle-budgets.mjs 路由体积预算门禁、e2e-smoke.mjs Playwright 端到端冒烟）
docs/ - 上线部署与获客手册（LAUNCH_PLAYBOOK.md）、调研报告与数据审计归档（2 子目录：data-audits、reports）
.github/ - GitHub Actions CI 工作流（workflows/ci.yml：typecheck + lint + test + build + check:budgets + e2e:smoke）
public/ - 静态资源，含 postinstall 拷入的 maplibre-gl-worker.mjs
</directory>

<config>
package.json - v1.0.0 依赖与脚本；postinstall 复制 MapLibre worker 到 public/
next.config.ts - Next.js 生产安全响应头、worker 长效缓存与 Turbopack 配置
vercel.json - Vercel 部署框架与 6 条 Serverless API 函数超时配置
.env.example - 可选 NEXT_PUBLIC_SITE_URL 生产域名覆盖说明（Vercel 默认自动探测）
tsconfig.json - TS 配置，`@/*` 映射到 src/*
eslint.config.mjs - eslint-config-next 规则（含 react-hooks 严格规则）
AGENTS.md - 由 `next dev` 写入的 Next.js 版本提醒，勿删
</config>

<architecture>
数据流: lib/types(领域类型) → lib/themes + lib/cities(静态数据) → lib/mapSources → lib/mapStyle + lib/deconstructStyle(样式) → lib/exportEngine + lib/deconstructPoster(离屏渲染) → components(交互) → app(路由)
城市剖面: 三条切分轴，由 lib/sectionAxes 注册。
      垂直剖面 8 层自下而上（地下网络 → 地形 → 水系 → 绿地 → 公共领域 → 分区 → 建筑 → 道路与轨交）。
      路网等级剖面 6 层自下而上（步行小径 → 街巷 → 支路 → 次干道 → 主干道 → 快速路），样式见 lib/roadHierarchyStyle。
      建筑高度剖面 6 层自下而上（<10 m → 10–20 → 20–40 → 40–80 → 80–150 → 150 m+），样式见 lib/heightBandStyle；高度只存在于 z14 瓦片，截取缩放下限 14（城区尺度）。
      公共领域 = 公共设施用地（教育/医疗/体育/游憩，整城尺度即有数据）+ 广场/步行区/码头（街区尺度浮现）；分区只保留经济功能用地。
      轨道按物理位置严格互斥：隧道 → 地下网络；地面与高架 → 道路与轨交（同一条地铁线会在两层间穿行）。
      道路：隧道 → 地下网络；地面道路与桥梁/高架 → 道路与轨交。
      各轴分层的 prefix 是“样式图层 → 分层”归属的唯一来源；截图、单层视图、ZIP、展开网格、3D 几何全部由元数据与层数推导，增删分层不改渲染代码。
i18n: 纯客户端方案。I18nProvider 用 useSyncExternalStore 订阅 localStorage['ecm-locale']，SSR 恒输出 en 以保证水合一致；
      所有 UI 文案经 useI18n().m 读取，lib 层保持语言无关（引擎进度只承诺百分比语义，由 renderProgressText 映射为本地化文案）。
      海报画布上的文字（城市名、图层名、节日祝词）属于作品内容，不随界面语言变化。
      例外：专题图例（如饮食版图菜系图例）是解释性元素，随界面语言渲染，文案由 UI 注入导出引擎。
专题层: 城市剖面之上的“城市故事”插件层，一次一个；数据经自定义协议（vtfood/contour）零密钥生成，
      经 buildMapStyle 注入，因此实时地图与导出海报一致。详见 src/lib/thematic/CLAUDE.md。
</architecture>

法则: 极简·稳定·导航·版本精确
