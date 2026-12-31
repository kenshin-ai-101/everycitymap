# lib/
> L2 | 父级: /CLAUDE.md

成员清单
types.ts: 全局领域类型（ThemeId、LayerGroupId/DeconstructLayerId、PosterOverlayStyle、PosterFontStyle、City、StudioState、SavedMap 等），所有层的共同语言
themes.ts: 视觉数据层总门面（不构建样式）——汇总 22 套主题调色板并统一再导出 themeSwatches 与 deconstructLayers；英文 name 仅供引擎与海报，UI 名称走 i18n strata
themeSwatches.ts: 核心 8 套主题的 3D 排序表、简称、三色槽位预设与纯十六进制混色工具 mixHex，由 themes.ts 汇总导出
deconstructLayers.ts: 城市剖面 8 层垂直物理分层元数据（DECONSTRUCT_LAYERS / index / prefix / 图例色 / 是否不透明），由 themes.ts 再导出
posterThemes.ts: 前 8 套源自 maptoposter（MIT）色板的策展海报主题（terracotta / noir / sunset / pastel / copper / emerald / midnight / cyberpunk）并汇总 posterThemesExtra，被 themes.ts 统一导出
posterThemesExtra.ts: 后 6 套源自 maptoposter 色板的策展海报主题分片（contrast / beige / autumn / cobalt / ocean / forest）与对应三色预设及简称表，由 posterThemes.ts 合并导出
customThemeJson.ts: 自定义主题 JSON 序列化、导入校验与分享参数编解码，兼容 EveryCityMap v1 与 maptoposter JSON 格式
customStoryPins.ts: 自定义地标钉与旅程故事线内核（本地存储、GeoJSON 生成、MapLibre 图层同步、3D 空间故事转换与高分辨率海报 Canvas 绘点），零运行时重依赖
sources.json: 全球与历史数据源授权合规注册表（协议、商业许可标记与署名），由 historicalPlaces 与自动化测试门禁共同校验
historicalPlaces.ts: P3 历史地图策展试点与 3D 空间故事数据集（旧金山/纽约/波士顿/芝加哥 USGS HTMC 公有领域 + 上海/东京/巴黎 OHM/GHSL 全球试点，共 7 城 42 标注）及地理-图板坐标映射
historicalFilm.ts: P3 历史地形图时间序列并行抓取器，调用 /api/historical-tile 生成与 GrowthFilm 同构的 3D 沙盘交叉淡入帧序列
mapSources.ts: 数据源工厂——OpenFreeMap、vtdense、晕渲、VersaTiles 原始瓦片（地下网络与轨道依赖其 z10–13 的 tunnel 标记）
mapStyle.ts: 实时地图样式门面 buildMapStyle（支持三档路网线宽与暗黑 GPU 霓虹发光路网及亮芯），并导出 getRoadWeightFactor 与 isNeonGlowActive；末尾注入专题层并传递城市身份给潮汐数据源
cityBoundary.ts: GHSL 城市轮廓契约与遮罩几何生成器：将行政边界外部构造成带洞多边形，隐藏城市范围外的专题栅格
deconstructStyle.ts: 垂直剖面 8 层切片样式装配层 buildDeconstructStyle；生成 01–04（地下网络/地形/水系/绿地）并串联 deconstructUrbanLayers，轨道与道路隧道严格按物理位置互斥
deconstructUrbanLayers.ts: 垂直剖面表层四层（05 公共领域 / 06 分区 / 07 建筑 / 08 道路与轨交）的 MapLibre 图层构建器，由 deconstructStyle 装配
roadHierarchyStyle.ts: 路网等级剖面切片样式 buildRoadHierarchyStyle；6 层各画一个 OSM 道路等级（小径 → 快速路），图层 id 以 dec-rh-* 前缀命名，低等级道路加墨保证单独成层可读
heightBandStyle.ts: 建筑高度剖面切片样式 buildHeightBandStyle；按 render_height 分 6 个高度带（<10 m → 150 m+），颜色自底色到主题强调色逐级加深，图层 id 以 dec-hb-* 前缀命名
sectionAxes.ts: 剖面切分轴注册表 SECTION_AXES（vertical = DECONSTRUCT_LAYERS / roads = ROAD_HIERARCHY_LAYERS / heights = HEIGHT_BAND_LAYERS）；SECTION_AXIS_MIN_ZOOM 规定截取缩放下限（heights = 14，高度字段只在 z14 瓦片）；ALL_SECTION_LAYERS 为可见性状态的并集
sectionGeometry.ts: 剖面几何——层数 n 的函数：堆叠中心、层距压缩（√(5/(n−1))）、相机距离、层叠缩放；展开网格 chooseSectionGrid（枚举列数按“宽高比贴合 + 空格/末行惩罚”打分）
cities.ts: 65 座策展城市总入口与首页精选（HERO_FEATURED_CITIES），合并 citiesCatalogExtra 并再导出 curatedViews，提供 getCityBySlug 与 getRandomCity
citiesCatalogExtra.ts: 后半段 34 座精选城市静态目录数据分片，由 cities.ts 合并组装
curatedViews.ts: 首页与 /cities 精选编辑视图预设表 CURATED_VIEWS，由 cities.ts 再导出
atmosphere.ts: 城市时钟、太阳位置/日照计算、天气选项；formatCityDate 按界面语言格式化当地日期（解析恒用 en-GB，展示随 locale）
exportEngine.ts: 高分辨率平面海报 MapLibre 离屏渲染引擎（2×2 分块至 8000px、专题点采集、调用 posterCanvasRenderer 排版）与导出总门面，统一再导出 deconstructCapture 与 exportPackaging
posterCanvasRenderer.ts: 纯 Canvas 2D 平面海报排版与装饰合成层（天象氛围、上下渐隐、5 种海报版式、节日画框页脚、免费署名与饮食/公共生活图例）及 hexToRgba 工具
posterMockupRenderer.ts: 纯 Canvas 2D 实景装裱 Mockup 渲染内核（2000×1500 客厅/美术馆/书桌场景与哑光黑/橡木/胡桃木画框），被 PosterMockupPreview 与 ShareModal 共享消费
comparePosterRenderer.ts: 分屏卷帘高清对比海报合成引擎（卷帘/斜切/双联画三版式、双城同比例尺、1080p/4K/8K 印刷级 PNG 合成），被 StudioCompareExportModal 消费
themeRibbonRenderer.ts: 多主题色带拼图海报合成引擎（垂直/斜切 2–6 主题无缝拼图）、Quick/2K/4K 批量分辨率规格表与按需动态加载 jszip 的批量主题 .ZIP 打包器，被 ThemeRibbonStudio、themeRibbonExport 与 ThemeContactSheetModal 消费
offscreenMapBatch.ts: 通用单 WebGL2 上下文离屏顺序批抓图基座（runOffscreenMapBatch），按需跳过重复 setStyle 并支持 AbortSignal 中止与安全清理
offscreenThemeBatch.ts: 多主题离屏批渲染适配层，委托 offscreenMapBatch 统一服务全主题联展、批量 2K/4K ZIP 合集与 4K 色带拼图
themeRibbonExport.ts: 多主题色带 4K 离屏渲染管线，委派 offscreenThemeBatch 抓取 2–6 套主题真图并合成 3840×2880 海报，由 ThemeRibbonStudio 按需懒加载
mapScale.ts: Web Mercator 真实物理尺度换算、自由经纬度坐标解析（小数/度分秒）与自定义物理打印尺寸（in/cm 300 DPI）内核，被双城对比、全球搜城与海报导出消费
pdfExport.ts: 零第三方依赖的单页 300 DPI 印刷级 PDF 1.4 离线封装器（支持复用 computeSvgBleedGeometry 的 3mm 镜像出血、/BleedBox、/TrimBox 与矢量裁切/套准标记），被平面海报、3D 剖面、分屏对比与多城三联画导出共享消费
triptychPosterRenderer.ts: 多城三联挂画纯数学布局与 Canvas 2D 合成内核（零 MapLibre 依赖，支持画廊/全景三联、自定义顶部系列主标题、4 套策展三联系列、1:1 同比例尺换算与 1080p/4K/8K 输出），被 StudioTriptychModal 消费
triptychCapture.ts: 多城三联挂画离屏渲染适配层，委托 offscreenMapBatch 按序跳城与同比例尺等效 Zoom 捕获高清底图，由 StudioTriptychModal 按需懒加载
svgPosterBuilder.ts: 纯真矢量分层 SVG 海报文档构建器（零 MapLibre/DOM 依赖），支持 5 套海报版式、Google Fonts CSS 嵌入、原生渐变渐隐、暗黑霓虹发光与印厂 3mm 出血及裁切/套准标记
svgPosterExport.ts: MapLibre 离屏矢量瓦片抽取与 5 版式分层 SVG 海报导出管线（支持 3mm 实景出血扩展），由 useFlatExportController 按需调用
projectFile.ts: 离线作品工程文件（.everycitymap.json）序列化与严格校验协议层，完整备份与还原相机、主题、三色定制、路网粗细/霓虹开关、专题、地标旅程线与四大工坊快照（三联/色带/对比/3D 沙盘）
deconstructCapture.ts: 城市剖面离屏 MapLibre 分层捕手，按切分轴与分层前缀逐层截图并测算覆盖率（createDeconstructCaptureView、captureDeconstructPlates、waitForMapIdle/waitTwoFrames）
exportPackaging.ts: 坐标格式化、分享卡快照、展开图集 PNG、按需动态加载 jszip 的多图层 ZIP 打包与浏览器文件下载触发器
deconstructPoster.ts: 3D 堆叠/层叠与全部进阶 3D 特效分块海报合成器，并再导出 deconstructUnfoldedPoster 的展开海报能力
deconstructUnfoldedPoster.ts: 城市剖面 2D 展开网格海报合成器（支持 Plate/Organic/Circle 遮罩、自适应网格与节日画框，无 Three.js 依赖）
deconstructEffects.ts: 3D 城市剖面特效统一门面，无环再导出 deconstructLayout、deconstructPlateShader 与 deconstructStageProps
deconstructLayout.ts: 全部 11 种 3D 展示布局的几何常量、相机预设、视口自适应层距与图板静态位姿纯数学计算层
deconstructPlateShader.ts: 支持全部 10 种 3D 模式（景深模糊、剖面剥离、16-bit DEM 起伏、画册柔性翻页、灯箱射灯、穹顶曲率）的统一图板 GLSL 着色器材质工厂
deconstructStageAssets.ts: 3D 舞台程序化资产工厂（CNC 地质底座几何、画册扉页与纸边纹理、亚克力晶块、近地穹顶光环）
deconstructStageProps.ts: 全部 3D 展示特效舞台道具装配与帧更新管理器（StageEffectPropsRig / createStageEffectProps），装配 deconstructStageAssets 与 deconstructSlab
deconstructSlab.ts: 纸质沙盘（slab）舞台道具引擎——0.98 贴合纸叠裙边（顶缘贴合 DEM、圆形圆盘底盖、有机岛屿隐藏硬裙边、起伏走 uniform 零重建）、圆形/矩形双 SDF 哑光摄影棚地面与接触阴影、博物馆标签卡、自适应地面蚀刻比例尺；被 deconstructEffects 装配
demHeightmap.ts: 真实 30m Mapterhorn Terrarium DEM 160×120 16-bit 高程采样器，按真实水平/垂直比例缩放并自动识别平原/丘陵/盆地/山脉，驱动 3D 地形沙盘与实心底座
deconstructRecorder.ts: 城市生长动画与循环短视频录制器（MediaRecorder MP4/WebM + 零依赖 GIF89a LZW 循环动图编码）；导出 drawStudioReelFrame 供视频导出器复用
flightPath.ts: 纪录片式镜头编排器——三段式关键帧经单调 C¹ Hermite（PCHIP）插值、地形视线净空抬升与 7 tap 高斯云台平滑生成可按 t 采样的镜头路径；无 DEM 时自动跳过净空
ghslCog.ts: GHSL 建成区瓦片渲染器——按需 range 读取 AWS Open Data 的 GHS-BUILT-S R2023A COG（3 角秒），重投影到任意宽高（64–1104px）EPSG:3857 图像并按色带编码 PNG；带年份级数据源探测与渲染缓存，仅在服务端运行
posterTypography.ts: 海报文字排版层——按脚本决定大写与字距（拉丁文大写加字距，非拉丁文原样无字距），管理 3 套内置字体 + 4 套按需 Google Fonts 艺术/中日文字体栈与自适应字号收敛；海报、分享卡、标签卡与视频帧统一经它绘制
growthFilm.ts: GHSL 建成区生长胶片捕获器——基于图板真实 bbox 并行请求 10 年整帧 PNG（经 /api/ghsl-tile?w=736&h=552），零额外 WebGL2 上下文且支持航向旋转对齐，返回 ok / empty / unavailable 状态
videoExporter.ts: 确定性高清视频导出器——WebCodecs H.264 逐帧离线渲染 + 按需动态加载 mp4-muxer 封装，导出期间切换 WebGL 分辨率并在结束后还原
exportPresets.ts: 社交/打印/壁纸导出尺寸预设与纸张规格
exportTiers.ts: 导出三档规则（对齐 everycitymap.com）——社交预览（平面长边 ≤1080 / 3D 1600，带 everycitymap.com 签名）、单城高清（印刷预设原生 300 DPI，否则长边 6400）、全城通享（长边 8000）；画面内容三档一致，差异只在分辨率与签名
holidayFrames.ts: 节日卡片画框主题元数据、礼物标记、矢量装饰图元及节日海报背景/页脚渲染器
shareCardRenderer.ts: 编辑风与节日风二维码分享卡片 Canvas 渲染器（renderEditorialShareCardCanvas），复用 holidayFrames 装饰图元
artworkz.ts: StudioState（含路网粗细、暗黑霓虹发光、自定义地标钉、旅程线、人生三城、多主题色带、分屏对比与 3D 地形沙盘快照）的 URL hash 压缩编解码与本地收藏持久化
gpx.ts: GPX 解析、路线统计与示例路线
reverseGeocode.ts: 客户端反向地理编码（调用 /api/reverse-geocode，失败回退策展城市/坐标），haversine 与 slug 工具
reverseGeocodeParser.ts: 反向地理编码纯数据与多源解析层（直辖市词典、8 语言兜底文案、行政区后缀清洗、BigDataCloud 与 Nominatim 城市级解析器），被 /api/reverse-geocode 与单测消费
apiGuard.ts: 服务端 API 边缘缓存策略（含 ogCard 7 天 CDN 缓存）、有界 LRU+TTL 内存缓存、按 IP 滑动窗口限流与严格经纬度/Web Mercator 边界校验器，被全部 6 条 /api/* 路由复用
analytics.ts: 统一零 Cookie 转化漏斗埋点层（封装 @vercel/analytics track 与标准化导出文件名解析器 parseExportFilenameTelemetry），收口全站导出与分享链接事件
ogCardModel.ts: 动态 OG 社交分享卡纯数据、自动适配 Vercel 生产域名的 SITE_URL、三城/色带/对比/3D 沙盘分享查询串构造器与确定性城市矢量纹理模型（零 DOM/Next/打包依赖），被 /api/og、sitemap/robots 与页面 generateMetadata 消费
structuredData.ts: 零客户端 JS 开销的 Schema.org JSON-LD 结构化数据生成器（首页 WebApplication+Organization、65 城指南 CreativeWork、城市目录 CollectionPage+ItemList、打印计算器 HowTo+WebApplication 与防 XSS 序列化器）
mapProtocols.ts: MapLibre 自定义协议注册中心——relief（Imhof 晕渲）、vtdense（密集分区）、vtfood（饮食点）、vtpubliclife（公共生活设施）、contour（等高线）；专题瓦片生产逻辑在 thematic/
webglSupport.ts: MapLibre 专属 WebGL2 分级降级工厂与错误详情提取器（无 Three.js 依赖），被 MapCanvas、deconstructCapture、exportEngine 与 ThemeContactSheetModal 复用
webglThreeSupport.ts: Three.js 专属 WebGLRenderer 分级降级工厂，仅被 3D 剖面舞台装配模块按需加载
tileFetch.ts: 远程瓦片抓取层（Mapterhorn DEM 解码、VersaTiles 原始 MVT），LRU + in-flight 去重；协议模块共同依赖它以避免循环引用
mvt.ts: 零依赖 MVT v2 编解码器——protobuf 原语 + 单图层 decode/encode + 点/线 geometry 辅助
qrcode.ts: 零依赖 QR 矩阵生成与 Canvas 绘制
i18n/: 多语言字典与运行时，见 i18n/CLAUDE.md
thematic/: 专题层（城市故事：饮食、公共生活、城市记忆、自然、城市扩张、移动、城市功能人口、昼夜节奏、街道罗盘与地形），见 thematic/CLAUDE.md

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
