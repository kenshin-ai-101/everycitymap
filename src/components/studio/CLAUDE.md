# studio/
> L2 | 父级: /src/components/CLAUDE.md

成员清单
StudioLeftDock.tsx: 左侧纵向工具坞（首页、搜索、路线、定位、主题、图层、氛围、城市故事、故事地标、分屏卷帘、收藏、分享、节日画框、导出与语言切换）与 LeftPanelId 类型
StudioSidePanels.tsx: 左侧浮动面板宿主容器，按 activePanel 集中分发主题、图层、氛围、收藏、城市故事、自定义地标与路线 7 个可折叠面板
StudioThemePanel.tsx: 左侧视觉风格面板（22 套主题分类列表、随机主题、全主题联展、多城三联挂画与自定义 JSON 入口及按需展开三色定制抽屉）
StudioLayersAtmospherePanels.tsx: 左侧图层开关面板（StudioLayersPanel，含标注/3D 建筑、三档路网线宽与暗黑霓虹发光开关）与当地天文时钟/季节/天气氛围面板（StudioAtmospherePanel）
StudioSavedRoutesPanels.tsx: 左侧收藏地图与 .everycitymap.json 工程文件导入导出面板（StudioSavedMapsPanel）及 GPX 路线面板（StudioRoutesPanel）
StudioStoryPinsPanel.tsx: 左侧自定义地标钉与旅程故事线面板，支持地图点选落钉、中心落钉、旅程连线开关、纪念编辑与一键进入 3D 纸质沙盘
StudioCompareOverlay.tsx: 分屏卷帘对比覆层（双主题 / 昼夜 / 1975 vs 2020 / 全球双城 1:1 同尺 + 右侧独立平移），经 subscribeMove 与主地图 60fps 同步并按需呼出对比导出弹窗
StudioCompareBar.tsx: 分屏对比顶栏悬浮模式与主题/城市控制条（含全球搜城、右侧拖拽开关、归位、三联画工坊跳转、高清对比导出与退出），由 StudioCompareOverlay 挂载
StudioCompareExportModal.tsx: 分屏对比高清海报导出弹窗，支持卷帘/斜切/双联画三版式、1080p/4K/8K PNG 与 300 DPI PDF 下载及实景装裱预览
StudioTriptychModal.tsx: 多城三联挂画工坊弹窗（4 套策展三联预设、3 城全球任意搜城/坐标直达与 1:1 同比例尺联排、自定义系列主标题、独立/统一主题、内嵌实景挂墙预览与 1080p/4K/8K PNG 及 300 DPI 印前 PDF 下载），由 StudioOverlays 按需懒加载
StudioHudControls.tsx: 画布四周悬浮 HUD 控件集（顶部坐标城市胶囊 StudioCityPill、选点简介卡 StudioPinnedCard、右侧相机坞 StudioCameraDock、底部图层/专题条 StudioBottomStrip）
StudioOverlays.tsx: Studio 全屏弹窗、分屏卷帘对比与 3D 剖面视图按需懒加载挂载容器（next/dynamic 按打开态加载）
useStudioDeconstruct.ts: 3D 剖面逐层截图（按需动态加载 deconstructCapture）、区域框选、GHSL 生长胶片异步捕获与 P3 历史 3D 沙盘一键直达编排 Hook
useStudioSessionSync.ts: Studio 初始配置与样式解析、#artworkz= / ?cc= URL 首次还原与防抖同步、实时太阳时钟、Escape 快捷键与 2D/3D 相机切换 Hook
useStudioStoryPins.ts: 按城市读写 localStorage 的自定义地标钉列表、旅程连线与地图落钉模式状态 Hook
useStudioThematic.ts: 城市故事专题选择、行政边界请求、GHSL 播放循环、街区餐饮/公共生活/罗盘统计与罗盘海报导出 Hook
useStudioLocationAndRoutes.ts: 点击选点反向地理编码、拖动自动识别城市、收藏读写、浏览器定位与 GPX 路线回放 Hook

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
