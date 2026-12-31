# deconstruct/
> L2 | 父级: /src/components/CLAUDE.md

成员清单
types.ts: 3D 剖面场景共享类型契约（ProjectedLabel、CameraOrbitState、SceneRenderHandles、SceneMutableRefs、FramePoserFn、DeconstructSceneControls）
plateTextures.ts: 离屏图板遮罩裁切、光学散焦双纹理、GHSL 生长胶片遮罩纹理与聚焦磨砂底衬生成器
sceneSetup.ts: Three.js 舞台装配与 GPU 资源释放器（buildDeconstructStage），经 webglThreeSupport 创建渲染器并装配图板/阴影/碰撞体/生长膜网格与 Props Rig
sceneInteraction.ts: 3D 画布指针拖拽轨道、滚轮缩放、零闪烁射线悬停、翻书点击与窗口缩放监听绑定器（attachDeconstructInteractions）
scenePose.ts: 3D 场景相机轨道、每帧姿态解算、纪录片运镜路径缓存、图层标签与 3D 空间故事标注投影控制器（createScenePoseController）
useDeconstructScene.ts: 3D WebGL 舞台宿主 Hook，管理 RAF 循环、30m DEM 按需采样、生长膜与图板纹理同步并暴露 DeconstructSceneControls
useDeconstructHistorical.ts: 3D 剖面生长/历史地形图时间轴状态（默认关闭 GHSL 绿膜，从历史沙盘直达或交互时间轴时自动开启）、并行抓取与空间故事标注合并 Hook
useDeconstructExport.ts: 3D 两步导出、预览合成、8K 瓦片渲染与 3mm 印前出血 PDF 主编排 Hook，组合 useDeconstructMediaActions
useDeconstructMediaActions.ts: 3D 剖面视频/WebCodecs/GIF 录屏、透明分层 ZIP 打包、展开图集 PNG 与分享卡底图捕获子 Hook，由 useDeconstructExport 组合调用
DeconstructAuxModals.tsx: 3D 剖面辅助覆层与弹窗容器，挂载时间轴、大图灯箱、下载提示条并按需懒加载导出覆层、规格对比与分享弹窗
DeconstructTopBar.tsx: 顶部城市与 22 主题切换栏（按需展开三色定制）、剖面切分轴、翻书/地形/悬浮提示胶囊、3D 分享链接复制与返回按钮
DeconstructUnfoldGallery.tsx: 3D 悬浮图层标签胶囊（FloatingLayerPills）、2D 展开网格画廊（DeconstructUnfoldGallery）与单层全屏灯箱（LayerLightboxModal）
DeconstructExportOverlay.tsx: 3D 剖面两步导出覆层，同时复用 ../ExportStep1Popovers 与 ../ExportTierPanel（含 3mm 印前 PDF 出血开关）共享外壳
DeconstructPopovers.tsx: 底部工具坞三组浮层（EffectsPopover、ReelPopover、LayersPopover）与特效元数据映射
DeconstructControlDock.tsx: 底部悬浮主控坞，聚合基础布局、特效菜单、旋转、录屏、缩放、区域重选、分层、分享与导出入口
GrowthTimelineBar.tsx: GHSL 1975–2020 按需启闭胶囊、建成区 5 阶色带图例、P3 历史地形图年代滑块、数据源切换及空间故事开关胶囊
SpatialStoryOverlay.tsx: 3D 纸质沙盘/地形沙盘空间故事标注覆层，绘制发丝级 SVG 引线、地形表面白色锚点与烟熏玻璃叙事卡并随时间轴同步

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
