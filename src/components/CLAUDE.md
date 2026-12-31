# components/
> L2 | 父级: /CLAUDE.md

成员清单
I18nProvider.tsx: 多语言上下文根，经 @/lib/i18n/runtime 按需加载非英文语言包，useSyncExternalStore 订阅 localStorage 偏好与语言包缓存（SSR 恒 en）
LanguageSwitcher.tsx: 语言切换下拉，唯一调用 setLocale 的组件；以 header（SiteHeader）、dock（StudioWorkspace 左侧工具坞底部）与 pill（DeconstructView 顶栏右侧）三种形态挂载
StudioWorkspace.tsx: Studio 顶层编排器，将 URL 会话同步、左侧面板宿主、HUD 控件、全屏弹窗与卷帘对比、自定义地标、专题统计、选点路线与 3D 剖面拆解委派给 studio/ 子模块
studio/: Studio 工作台的左侧工具坞/面板宿主、自定义地标、卷帘对比、多城三联挂画工坊与控制栏、HUD 控件、弹窗容器与会话/拆解/专题/地标/选点路线 Hook（18 个文件，详见 studio/CLAUDE.md）
MapCanvas.tsx: MapLibre 实时地图封装，经 ref 暴露相机控制、60fps 移动订阅、截图、坐标反投影与只读要素查询；内置 WebGL2 分级降级、自定义地标钉同步与无 WebGL 兜底重试面板；覆盖层委托给 mapCanvasOverlays
mapCanvasOverlays.ts: MapCanvas 的选点 SVG Marker、GPX 轨迹、太阳定向光与 GHSL 瓦片热更新同步器
ThemeContactSheetModal.tsx: 全 22 套主题实景联展与多主题色带拼图弹窗，复用 offscreenThemeBatch 单离屏上下文渲染当前城市取景，支持联展海报、Quick/2K/4K 批量 .ZIP 打包与色带拼图切换
ThemeRibbonStudio.tsx: 多主题色带拼图海报编排子面板（4 套光谱预设、2–6 主题自由排序、垂直/斜切、白/黑卡纸、双用途色带分享链接与无痕自动还原、内嵌 PosterMockupPreview 实景挂墙预览与 4K/快速 PNG 及 3mm 出血 PDF 下载），挂载于 ThemeContactSheetModal
ThemeJsonModal.tsx: 自定义 JSON 主题导入/导出/链接分享弹窗，兼容 EveryCityMap v1 与 maptoposter 主题 JSON 格式并提供实时校验与三色预览
DeconstructView.tsx: 3D 城市剖面视图顶层编排器，将 Three.js 引擎、历史与自定义地标空间故事、双用途 3D 分享链接、导出管线与辅助覆层委派给 deconstruct/ 子模块
ExportStep1Popovers.tsx: 平面导出与 3D 剖面导出 Step 1 共享的画幅/预设及自定义物理打印尺寸/标题礼物浮层门面，并再导出 ExportStep1Chrome
ExportStep1Chrome.tsx: 平面与 3D 导出 Step 1 共享的节日画框浮层、底部操作栏与平面取景标题/渐隐覆层，由 ExportStep1Popovers 再导出
ExportTierPanel.tsx: 平面导出与 3D 剖面导出 Step 2 共享的三档规格栏（含 PDF/SVG 3mm 出血与裁切线开关）与挂载 PosterMockupPreview 的下载弹窗外壳（ExportStep2ModalShell）
PosterMockupPreview.tsx: 导出 Step 2 实景装裱预览器，提供原图与客厅墙面/博物馆画廊/书桌摆台 3 套实景场景、3 款画框切换及一键 2000×1500 高清效果图 PNG 下载
deconstruct/: 3D 城市剖面视图的场景引擎、输入绑定、历史胶片、导出与衍生媒体录屏/打包编排、空间故事标注、两步导出覆层、时间轴与辅助弹窗子组件（17 个文件，详见 deconstruct/CLAUDE.md）
LightboxGalleryRig.tsx: 纸雕灯箱展厅的页面固定顶置博物馆轨道射灯 + 柔边体积光柱 + 苹果极简一体铝制遥控器（开关与 3 档亮度调节）
ExportStudioOverlay.tsx: 平面地图两步导出 UI 壳层，复用 ExportStep1Popovers、ExportTierPanel 与 useFlatExportController，按需懒加载分享与规格对比弹窗
useFlatExportController.ts: 平面地图两步导出状态与渲染控制器（画幅、版式/字体/渐隐、专题图例注入、预览合成与 8K PNG / 300 DPI PDF / 分层矢量 SVG 下载），被 ExportStudioOverlay 调用
ThematicPanel.tsx: “城市故事”受控面板，提供 10 个专题参数控制，并为 7 座 P3 历史策展试点城市展示一键直达历史 3D 沙盘入口
ThematicInsightCard.tsx: 专题图例与统计卡（Studio 右下角）——饮食与公共生活统计、城市故事分类图例、GHSL 年份数字时钟与人口热度尺、潮汐强度色带与来源、罗盘玫瑰图与 φ、地形色带与淹没说明；纯展示
AreaCropOverlay.tsx: 城市剖面拆解前的地图区域框选覆盖层
ShareModal.tsx: 分享卡片弹窗，调用 posterMockupRenderer、shareCardRenderer 与 ShareCardControls 生成带二维码、头像、实景装裱明信片底图与节日画框的分享卡
ShareCardControls.tsx: 分享卡片的实景明信片底图/节日风格选择器（ShareStyleControls）与 7 平台社交分享栏（ShareSocialActionBar）
FormatCompareModal.tsx: 三档导出规格对比弹窗
CitySearchModal.tsx: 城市搜索（策展城市 + 在线地理编码）
HolidayCardOverlay.tsx: 节日画框的 DOM 实时预览（画布内容，不随界面语言变化）
WeatherOverlay.tsx: 雨/雾/雪天气粒子覆盖层
HomeExperience.tsx: 首页体验壳层，首屏瞬显 HomeHeroBackdrop 并在空闲或交互时渐进挂载 HomeHeroLiveMap，含世界城市云、页脚与按需懒加载搜索/分享弹窗
HomeHeroBackdrop.tsx: 零 MapLibre 依赖的首页 SSR/首屏主题化等轴测建筑底图预览画布，实时地图就绪后平滑淡出
HomeHeroLiveMap.tsx: 首页实时 3D MapCanvas 动态懒加载桥接壳，由 HomeExperience 在空闲或交互时按需挂载
HomeEditorialSections.tsx: 首页精选地图画廊、四大创作工坊样片直达矩阵、三步流程与 8 层城市剖面展示区段，被 HomeExperience 渲染
CityGuideClient.tsx: 城市指南页的客户端部分（四大创作工坊直达矩阵、22 主题快捷入口与 8 层城市剖面指南）
CitiesExploreClient.tsx: 65 座策展城市目录交互客户端视图（按大洲/专题筛选与全球搜城），由服务端 app/cities/page.tsx 装配
PrintSizeCalculatorClient.tsx: 打印尺寸与 300 DPI 分辨率双向换算器交互客户端视图，由服务端 app/tools/print-size-calculator/page.tsx 装配
SiteHeader.tsx: 站点顶部导航
ThemeSwatch.tsx: 主题色块缩略图
BrandMark.tsx: 品牌图标与字标

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
