# components/
> L2 | 父级: /CLAUDE.md

成员清单
I18nProvider.tsx: 多语言上下文根，useSyncExternalStore 订阅 localStorage 语言偏好（SSR 恒 en，跨标签页同步），提供 useI18n
LanguageSwitcher.tsx: 语言切换下拉，唯一调用 setLocale 的组件；三种形态挂载于三处——header（SiteHeader 导航，覆盖首页/目录/指南/计算器）、dock（StudioWorkspace 左侧工具坞底部）、pill（DeconstructView 顶栏右侧）。新增无 SiteHeader 的全屏页面时必须自带入口
StudioWorkspace.tsx: Studio 主工作台——左侧工具坞/面板（16 套主题与一键随机、图层、氛围、城市故事、收藏、路线）、右侧相机坞、底部工具条（全部 / 剖面分层隔离 / 专题 tab / 图层拆解；<1536px 时图层 tab 收为图例色点，选中层展开名称），持有潮汐时段与城市 slug 并驱动 GHSL 年份播放；拆解完成后按地理取景签名异步捕获生长胶片（带竞态锁与换色复用）交给 DeconstructView
MapCanvas.tsx: MapLibre 实时地图封装，经 ref 暴露相机控制、截图、坐标反投影与只读要素查询；内置 WebGL2 分级降级、上下文丢失恢复与无 WebGL 兜底重试面板；专题样式按城市 slug 请求潮汐 GeoJSON，GHSL 年份只替换栅格瓦片 URL
DeconstructView.tsx: Three.js 城市剖面视图（Stack/Cascade/Unfold 及 9 种进阶 3D 特效）及其两步导出；顶栏切换剖面轴（垂直 / 路网等级 / 建筑高度），几何与计数由当前图板数推导；几何常量来自 lib/sectionGeometry；稀疏层（当前尺度无数据）在展开卡片上明确提示；沙盘与地形沙盘顶面叠加随遮罩裁切的 GHSL 生长膜与 1975–2020 交互时间轴，纪录片运镜路径按录制会话缓存；与 ExportStudioOverlay 的导出 UI 高度重复，是后续抽取共享组件的首选
LightboxGalleryRig.tsx: 纸雕灯箱展厅的页面固定顶置博物馆轨道射灯 + 柔边体积光柱 + 苹果极简一体铝制遥控器（开关与 3 档亮度调节，绝不随 3D 灯箱旋转）
ExportStudioOverlay.tsx: 平面地图两步导出（框选构图 → 三档分辨率下载），支持 5 种海报版式（渐隐画报 / 杂志 / 画廊 / 瑞士 / 极简）、3 种标题字体与主题底色边缘渐隐，预览与下载同步透传 thematic、citySlug 与城市边界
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
