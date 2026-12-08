# components/
> L2 | 父级: /CLAUDE.md

成员清单
I18nProvider.tsx: 多语言上下文根，useSyncExternalStore 订阅 localStorage 语言偏好（SSR 恒 en，跨标签页同步），提供 useI18n
LanguageSwitcher.tsx: 语言切换下拉，唯一调用 setLocale 的组件；三种形态挂载于三处——header（SiteHeader 导航，覆盖首页/目录/指南/计算器）、dock（StudioWorkspace 左侧工具坞底部）、pill（DeconstructView 顶栏右侧）。新增无 SiteHeader 的全屏页面时必须自带入口
StudioWorkspace.tsx: Studio 主工作台——左侧工具坞/面板（主题、图层、氛围、城市故事、收藏、路线）、右侧相机坞、底部工具条（全部 / 剖面分层隔离 / 专题 tab / 图层拆解；<1536px 时图层 tab 收为图例色点，选中层展开名称），编排所有弹窗与覆盖层。底部图层 tab 与专题 tab 互斥：专题层只在“全部”视图生效
MapCanvas.tsx: MapLibre 实时地图封装，经 ref 暴露相机控制、截图、坐标反投影与只读要素查询（querySourceFeatures/getVisibleBounds），idle 时回调 onMapIdle 供专题统计
DeconstructView.tsx: Three.js 城市剖面视图（Stack/Cascade/Unfold 及 8 种进阶 3D 特效）及其两步导出；几何常量来自 lib/sectionGeometry；稀疏层（当前尺度无数据）在展开卡片上明确提示；与 ExportStudioOverlay 的导出 UI 高度重复，是后续抽取共享组件的首选
LightboxGalleryRig.tsx: 纸雕灯箱展厅的页面固定顶置博物馆轨道射灯 + 柔边体积光柱 + 苹果极简一体铝制遥控器（开关与 3 档亮度调节，绝不随 3D 灯箱旋转）
ExportStudioOverlay.tsx: 平面地图两步导出（框选构图 → 三档分辨率下载），透传 thematic 使专题层进入海报
ThematicPanel.tsx: “城市故事”选择面板（受控组件），含饮食、公共生活、城市记忆、自然、移动、城市功能人口、昼夜节奏、罗盘与地形；导出 THEMATIC_ICONS 供底部工具条复用
ThematicInsightCard.tsx: 专题图例与统计卡（Studio 右下角）——饮食与公共生活统计、五个城市故事方向说明、罗盘玫瑰图与 φ、地形色带与淹没说明；纯展示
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
