# components/
> L2 | 父级: /CLAUDE.md

成员清单
I18nProvider.tsx: 多语言上下文根，useSyncExternalStore 订阅 localStorage 语言偏好（SSR 恒 en，跨标签页同步），提供 useI18n
LanguageSwitcher.tsx: 语言切换下拉，唯一调用 setLocale 的组件；三种形态挂载于三处——header（SiteHeader 导航，覆盖首页/目录/指南/计算器）、dock（StudioWorkspace 左侧工具坞底部）、pill（DeconstructView 顶栏右侧）。新增无 SiteHeader 的全屏页面时必须自带入口
StudioWorkspace.tsx: Studio 主工作台——左侧工具坞/面板（16 套主题、一键随机、联展与 JSON 导入导出入口、图层、氛围、城市故事、收藏、路线）、右侧相机坞、底部工具条，持有潮汐时段与城市 slug 并驱动 GHSL 年份播放与自定义色链解析
MapCanvas.tsx: MapLibre 实时地图封装，经 ref 暴露相机控制、截图、坐标反投影与只读要素查询；内置 WebGL2 分级降级、上下文丢失恢复与无 WebGL 兜底重试面板；专题样式按城市 slug 请求潮汐 GeoJSON，GHSL 年份只替换栅格瓦片 URL
ThemeContactSheetModal.tsx: 全 16 套主题实景联展对比画廊弹窗，复用单离屏 MapLibre 上下文渐进渲染当前城市取景，支持分类筛选、一键切换与 4×4 高清联展海报 PNG 下载
ThemeJsonModal.tsx: 自定义 JSON 主题导入/导出/链接分享弹窗，兼容 EveryCityMap v1 与 maptoposter 主题 JSON 格式并提供实时校验与三色预览
DeconstructView.tsx: 3D 城市剖面视图顶层编排器，将 Three.js 引擎与导出管线委派给 deconstruct/，串联空间故事标注、P3 历史地形图试点、视频录制、ZIP 打包与分享弹窗
ExportTierPanel.tsx: 平面导出与 3D 剖面导出 Step 2 共享的三档规格、节日解锁横幅与主下载按钮壳层
deconstruct/: 3D 城市剖面视图的场景引擎、导出与录屏编排、空间故事标注、两步导出覆层、时间轴与浮层子组件（14 个文件，详见 deconstruct/CLAUDE.md）
LightboxGalleryRig.tsx: 纸雕灯箱展厅的页面固定顶置博物馆轨道射灯 + 柔边体积光柱 + 苹果极简一体铝制遥控器（开关与 3 档亮度调节）
ExportStudioOverlay.tsx: 平面地图两步导出（框选构图 → 复用 ExportTierPanel 的三档分辨率下载），支持 5 种海报版式、3 种标题字体与主题底色边缘渐隐，预览与下载同步透传 thematic、citySlug 与城市边界
ThematicPanel.tsx: “城市故事”受控面板，选择专题并调整参数；包含 GHSL 年份、城市功能视图与城市潮汐时段控制
ThematicInsightCard.tsx: 专题图例与统计卡（Studio 右下角）——饮食与公共生活统计、城市故事分类图例、GHSL 年份数字时钟与人口热度尺、潮汐强度色带与来源、罗盘玫瑰图与 φ、地形色带与淹没说明；纯展示
AreaCropOverlay.tsx: 城市剖面拆解前的地图区域框选覆盖层
ShareModal.tsx: 分享卡片生成（QR、头像、节日样式）与社交平台分享
FormatCompareModal.tsx: 三档导出规格对比弹窗
CitySearchModal.tsx: 城市搜索（策展城市 + 在线地理编码）
HolidayCardOverlay.tsx: 节日画框的 DOM 实时预览（画布内容，不随界面语言变化）
WeatherOverlay.tsx: 雨/雾/雪天气粒子覆盖层
HomeExperience.tsx: 首页交互体验（精选城市、策展视图、图层介绍）
CityGuideClient.tsx: 城市指南页的客户端部分（推荐主题、图层说明）
SiteHeader.tsx: 站点顶部导航
ThemeSwatch.tsx: 主题色块缩略图
BrandMark.tsx: 品牌图标与字标

约定
- 所有 UI 文案经 `const { m, fmt } = useI18n()` 读取；回调里的局部变量不要命名为 `m`，避免遮蔽字典。
- 主题/图层显示名用 `m.themes[id]` / `m.strata[id]`，不要读 lib 元数据里的英文 name。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
