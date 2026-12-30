# deconstruct/
> L2 | 父级: /src/components/CLAUDE.md

成员清单
types.ts: 3D 剖面场景共享类型契约（ProjectedLabel、CameraOrbitState、SceneRenderHandles、SceneMutableRefs、FramePoserFn、DeconstructSceneControls）
plateTextures.ts: 离屏图板遮罩裁切、光学散焦双纹理、GHSL 生长胶片遮罩纹理与聚焦磨砂底衬生成器
sceneSetup.ts: Three.js 舞台装配与 GPU 资源释放器（buildDeconstructStage），创建渲染器、图板/阴影/碰撞体/生长膜网格与 Props Rig
scenePose.ts: 3D 场景相机轨道、每帧姿态解算、纪录片运镜路径缓存与图层标签 2D 投影控制器（createScenePoseController）
useDeconstructScene.ts: 3D WebGL 舞台宿主 Hook，管理 RAF 循环、指针轨道、30m DEM 按需采样、生长膜与图板纹理同步并暴露 DeconstructSceneControls
useDeconstructExport.ts: 3D 两步导出、预览合成、8K 瓦片渲染、ZIP/展开 PNG 打包、WebCodecs/GIF 录屏与分享取图编排 Hook
DeconstructTopBar.tsx: 顶部城市与 16 主题切换栏（按需展开三色定制）、剖面切分轴、翻书/地形/悬浮提示胶囊与返回按钮
DeconstructUnfoldGallery.tsx: 3D 悬浮图层标签胶囊（FloatingLayerPills）、2D 展开网格画廊（DeconstructUnfoldGallery）与单层全屏灯箱（LayerLightboxModal）
DeconstructExportPopovers.tsx: 3D 导出 Step 1 画幅/尺寸/标题礼物浮层（FormatSettingsPopover）与节日画框浮层（HolidayFramePopover）
DeconstructExportOverlay.tsx: 3D 剖面两步导出覆层（Step 1 实时取景构图 + Step 2 高清弹窗），复用 ../ExportTierPanel
DeconstructPopovers.tsx: 底部工具坞三组浮层（EffectsPopover、ReelPopover、LayersPopover）与特效元数据映射
DeconstructControlDock.tsx: 底部悬浮主控坞，聚合基础布局、特效菜单、旋转、录屏、缩放、区域重选、分层、分享与导出入口
GrowthTimelineBar.tsx: GHSL 1975–2020 与 P3 历史地形图年代滑块、数据源切换及空间故事开关胶囊
SpatialStoryOverlay.tsx: 3D 纸质沙盘/地形沙盘空间故事标注覆层，绘制发丝级 SVG 引线、地形表面白色锚点与烟熏玻璃叙事卡并随时间轴同步

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
