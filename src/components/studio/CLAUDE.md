# studio/
> L2 | 父级: /src/components/CLAUDE.md

成员清单
StudioLeftDock.tsx: 左侧纵向工具坞（首页、搜索、路线、定位、主题、图层、氛围、城市故事、收藏、分享、节日画框、导出与语言切换）与 LeftPanelId 类型
StudioThemePanel.tsx: 左侧视觉风格面板（16 套主题分类列表、随机主题、全主题联展与自定义 JSON 入口及按需展开三色定制抽屉）
StudioLayersAtmospherePanels.tsx: 左侧图层开关面板（StudioLayersPanel）与当地天文时钟/季节/天气氛围面板（StudioAtmospherePanel）
StudioSavedRoutesPanels.tsx: 左侧收藏地图面板（StudioSavedMapsPanel）与 GPX 路线上传/回放面板（StudioRoutesPanel）
StudioHudControls.tsx: 画布四周悬浮 HUD 控件集（顶部坐标城市胶囊 StudioCityPill、选点简介卡 StudioPinnedCard、右侧相机坞 StudioCameraDock、底部图层/专题条 StudioBottomStrip）
StudioOverlays.tsx: Studio 全屏弹窗与 3D 剖面视图按需懒加载挂载容器（next/dynamic 按打开态加载搜索、分享、区域框选、平面导出、主题联展、主题 JSON 与 DeconstructView）
useStudioDeconstruct.ts: 3D 剖面逐层截图（按需动态加载 deconstructCapture）、区域框选、GHSL 生长胶片异步捕获与 P3 历史 3D 沙盘一键直达编排 Hook
useStudioThematic.ts: 城市故事专题选择、行政边界请求、GHSL 播放循环、街区餐饮/公共生活/罗盘统计与罗盘海报导出 Hook
useStudioLocationAndRoutes.ts: 点击选点反向地理编码、拖动自动识别城市、收藏读写、浏览器定位与 GPX 路线回放 Hook

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
