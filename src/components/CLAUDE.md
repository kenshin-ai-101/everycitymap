# components/
> L2 | 父级: /CLAUDE.md

成员清单
I18nProvider.tsx: 多语言上下文根，useSyncExternalStore 订阅 localStorage 语言偏好（SSR 恒 en，跨标签页同步），提供 useI18n
LanguageSwitcher.tsx: 语言切换下拉，唯一调用 setLocale 的组件；三种形态挂载于三处——header（SiteHeader 导航，覆盖首页/目录/指南/计算器）、dock（StudioWorkspace 左侧工具坞底部）、pill（DeconstructView 顶栏右侧）。新增无 SiteHeader 的全屏页面时必须自带入口
StudioWorkspace.tsx: Studio 主工作台——左侧工具坞/面板（主题、图层、氛围、收藏、路线）、右侧相机坞、底部图层隔离栏，编排所有弹窗与覆盖层
MapCanvas.tsx: MapLibre 实时地图封装，经 ref 暴露相机控制、截图与坐标反投影
DeconstructView.tsx: Three.js 六层 3D 拆解视图（Stack/Cascade/Unfold）及其两步导出流程；与 ExportStudioOverlay 的导出 UI 高度重复，是后续抽取共享组件的首选
ExportStudioOverlay.tsx: 平面地图两步导出（框选构图 → 三档分辨率下载）
AreaCropOverlay.tsx: 六层拆解前的地图区域框选覆盖层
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
- 主题/图层显示名用 `m.themes[id]` / `m.layers6[id]`，不要读 lib 元数据里的英文 name。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
