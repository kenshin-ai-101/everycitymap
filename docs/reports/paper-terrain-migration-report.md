# Paper Terrain 深度分析与 everycitymap 迁移评估

> 报告日期：2026-12-22
> 目标项目：`github.com/alexanderchen/paper-terrain`（MIT，148 star / 18 fork，创建于 2026-12-02）
> 评估对象：能否把"历史纸质地图 + 3D 地形"的创意迁移进 everycitymap

---

## 0. 结论摘要

**能迁移，但必须拆开看：真正值钱的是它的"策展叙事 + 确定性视频流水线 + 纸质地台美术"，不是它的数据链。**

| 维度 | 判断 | 理由 |
| :--- | :--- | :--- |
| 3D 地形能力 | **已具备，无需迁移** | everycitymap 已有 DEM 顶点位移与 `diorama` 特效 |
| 纸质地台美术 | **强烈建议迁移（P0）** | 纯美术语言，零数据风险，视觉收益最高 |
| 确定性视频导出 | **强烈建议迁移（P1）** | WebCodecs 逐帧导出明显强于现有 6 秒 MediaRecorder |
| 飞行编排 / 时间轴叙事 | **建议迁移（P2）** | 算法可直接移植，框架复用 deconstruct |
| USGS 历史地图数据链 | **不可迁移** | 美国专属，everycitymap 是全球产品 |
| 全球历史地图数据 | **高风险，需试点（P3）** | 授权与配准是硬约束，"任意城市"不成立 |
| 零依赖静态站架构 | **不迁移** | 与 Next.js 体系冲突，收益为零 |

**一句话**：把 everycitymap 从"风格化城市海报工具"升级为"可策展的城市时间机器"，技术路径清晰；但"任意城市一键历史 3D"这个承诺在全球范围内**没有数据基础**，只能做策展城市专辑。

---

## 1. Paper Terrain 深度拆解

### 1.1 它到底是什么

一个**纯静态、零依赖**的 3D 历史地图浏览器 + 视频生产工具。

- 28 个地点，全部在美国（Acadia、Boston、San Francisco、Honolulu、Red Hook…），时间跨度最早到 1886 年
- 无 `package.json`、无构建步骤，Three.js r170 与 mp4-muxer 直接 vendor 进 `docs/vendor/`
- 本地启动只需 `node skills/paper-terrain/scripts/studio.mjs`，零 npm / pip / API Key
- 仓库 387 MB，其中绝大部分是预烘焙资产；另有 83 张过程截图构成完整的创作日志
- 作者自述"made with Gemini"——**一个人 + AI 在 28 天内完成 28 个地点的资产、叙事与视频流水线**

### 1.2 视觉与美术语言（最可复用的部分）

核心画面：**一块方形纸质沙盘浮在哑光灰摄影棚地面上**。

- 地形是一块 `10.8 × 10.8` 世界单位的方台（对应 5/10/15 km 三档真实尺度），`200 × 200` 网格
- 贴图是 **2048×2048 EPSG:3857 历史地形图**，在 GLSL 里按时间交叉淡入（crossfade）
- 侧面是 **18 层纸叠裙边**（`buildSkirtGeo`，厚度 0.26），营造"一叠档案纸被抬起"的质感
- 地面是哑光 G3 鸽灰渐变（`#D4D1CB → #B8B5AF`），无玻璃反射，阴影 `bias=0`
- 地面右下角有**蚀刻比例尺**，每个地点有**博物馆标签卡**（3D 实体卡片，非浮动文字）
- 后处理：**移轴景深（Tilt-Shift DoF）**，实时 12 tap / 1.35× DPR，离线渲染 16 tap 全分辨率
- 3D 空间标注：烟熏玻璃面板 + 发丝级引线 + 白色小圆点，默认停留 3.8 秒

这套语言的厉害之处：**它把"地图"变成"博物馆展品"**。everycitymap 现在的海报语言是"平面印刷品"，两者不冲突，是互补的另一条产品线。

### 1.3 技术实现要点

**地形（`viewer.html` / `explorer.html`）**

- 3×3 张 terrarium PNG（256px）拼成 768×768 高程场，双线性采样到 200×200 网格
- 高度公式统一且**禁止逐城调参**：5.0× 物理垂直夸张 + `tanh` 软上限（`H_CAP = SLAB_SIZE × 0.135`），保证高山/峡谷不穿模
- 顶面 `PlaneGeometry` + 自定义 `ShaderMaterial`，年代交叉淡入的 uniform 与主着色器合并
- 另有 `createPlasterMaps()` 程序化生成石膏法线/粗糙度贴图，用于"纯白石膏浮雕"模式

**镜头（`flight.js`）**

- 单调 C¹ Hermite 样条 + 7 tap 高斯云台滤波 → C∞ 平滑
- `findClearView`：6 次采样地形视线净空，避免镜头穿山
- 三段式编排：俯视下降开场 → 高空/低空侧滑/中空环绕 → 对称拉远收尾
- 全局 `1×` 配速存储，Studio 可调

**音频（`audio.js` / `generate_audio.py`）**

- `SHA-256(lat, lon)` 确定性选曲：12 个大调、8 种和声进行、6 种五声音阶旋律轮廓
- 5 声部失谐磁带 drone + 木质/卡林巴提示音，Explore 模式只放提示音
- 浏览器 `OfflineAudioContext` 与 Python 版本 1:1 对齐

**视频导出（`browser_render.js` + `batch_export.mjs`）**

- 浏览器内 **WebCodecs H.264（30.000 fps）+ `OfflineAudioContext` 48 kHz AAC**，mp4-muxer 封装
- 码率按分辨率自适应并夹在 6–16 Mbps，编码器按 `avc1.640033` 等 5 档降级探测
- CLI 批量导出：零依赖拉起 `--headless=new` Chrome，用**手写 RFC6455 WebSocket 直连 CDP**驱动页面
- 画面与浏览器 Export 模式 1:1（同一份 `explorer.html`）

**内容流水线（`skills/paper-terrain/SKILL.md`）——最被低估的资产**

这份 Skill 把"做新地点"写成了可执行的编辑规范：

- 三档尺度标准（5 / 10 / 15 km），禁止随意取框
- 50 年视野：早于最早地图年份 50 年的事件一律丢弃
- 每城 10–25 个探索点 + 6–8 个视频里程碑，坐标必须落在四个象限内且**必须对应真实地理坐标**
- **事实核验强制化**：写 `story.json` 前必须跑 1–2 次批量搜索确认年份，查不到就删（"12 个核实过的点胜过 16 个凑数的点"）
- 语气准则：偏好本地机构、工艺、保护与适应性再利用；基础设施中立描述；不写大企业总部

`story.json` 是整套叙事的单一数据源：年代贴图时间表、事件时间窗、镜头路径、标注朝向、收尾淡出全部声明式。

### 1.4 性能工程教训（`PERFORMANCE_LOG.md`，实测 M1 Pro / 1440×900 Retina）

| 版本 | 首帧 | 首页体积 | 请求数 | VRAM |
| :--- | ---: | ---: | ---: | ---: |
| 直接加载全量资产 | 2380 ms | 49.09 MB | 250 | ~490 MB |
| 预烘焙预览 + 流式 + 缓存 + 剔除 | **417 ms** | **3.10 MB** | **54** | **~30 MB** |

关键手段：

1. `build_previews.mjs` 预烘焙 512px WebP 贴图预览 + 64×64 DEM 预览
2. 渐进流式加载 + `window.__paperHomeCache` 常驻内存缓存 + 视口剔除
3. 实时 DoF 从 16 tap 全 Retina 降到 12 tap / 1.35× DPR（离线渲染保留全质量）
4. 砍掉 23 个地板开洞与发光竖井（+325 ms 启动、掉 8 fps），改为整块实心地面

**这条教训对 everycitymap 直接适用**：一旦首页/城市列表要展示 3D 缩略图，绝不能加载全量资产。

---

## 2. everycitymap 现状对照

### 2.1 能力矩阵

| 能力 | everycitymap 现状 | 证据 |
| :--- | :--- | :--- |
| 全球矢量底图 | OpenFreeMap Planet + VersaTiles Shortbread | `src/lib/mapSources.ts:10-18,53-61` |
| 自建瓦片协议 | `relief/vtdense/vtfood/vtpubliclife/contour` | `src/lib/mapProtocols.ts:571-630` |
| 高程数据 | Mapterhorn Terrarium 30 m，`fetchDemGrid` 512² Float32 | `src/lib/tileFetch.ts:10-11,32-77` |
| 晕渲 | `relief://` Imhof 晕渲，6 种主题变体 | `src/lib/mapProtocols.ts:577` |
| 3D 场景 | 唯一 Three.js 组件 `DeconstructView.tsx` | `src/components/DeconstructView.tsx:668-676` |
| 3D 几何 | **平面板材 + CanvasTexture 贴图**，非体块拉伸 | `DeconstructView.tsx:719-771` |
| 地形位移 | 160×120 16-bit DEM 顶点位移（diorama 等） | `src/lib/deconstructEffects.ts:287-290,321-429` |
| 特效 | 10 种：stack/cascade/cutaway/crystal/fan/helix/blueprint/diorama/lightbox/dome | `deconstructEffects.ts:51-69` |
| 相机编排 | 无 OrbitControls、无飞行路径，只有确定性 `poseAndRenderFrame` | `DeconstructView.tsx:1371` |
| 导出 | PNG / ZIP（JSZip）/ 分享卡 / 展开图 | `src/lib/exportEngine.ts:813-1127` |
| 视频 | `MediaRecorder` 6 s 1280×720 + 自研 GIF89a 4 s | `src/lib/deconstructRecorder.ts:88-101` |
| WebCodecs / 音频 | **无** | 全仓 grep 无匹配 |
| 历史数据 | 仅 GHSL 建成区时序 1975–2020（全球） | `src/app/api/ghsl-tile/route.ts:9-10` |
| 历史底图 | **无** | — |
| 专题层 | 10 个，含 `terrain` / `cityGrowth` | `src/lib/thematic/types.ts:13-38` |
| 城市规模 | 65 座策展城市 + 在线反向地理编码兜底 | `src/lib/cities.ts` |
| 测试 / CI | **无测试、无 CI**，仅有 typecheck + lint | `package.json:7-13` |

### 2.2 三个关键事实

1. **everycitymap 已经有地形 3D**，只是以"板材贴图 + 顶点位移"的形式存在，不是 paper-terrain 那种"整块沙盘"。迁移不是从零做 3D，而是**换一种美术语言**。
2. **everycitymap 已经有全球时间维度的数据**：GHSL 1975–2020 建成区时序。这比 USGS 历史图更全球化，只是粒度粗（5 年步长、建成区斑块），没有道路与地名。
3. **everycitymap 的世界观与 paper-terrain 根本不同**：前者是"同一份矢量数据 × 8 套主题 = 无限风格化"，后者是"每地一套预烘焙策展资产"。**这是本次评估的核心矛盾**，后面所有建议都围绕它展开。

---

## 3. 逐项迁移可行性

### 3.1 纸质地台美术 —— P0，强烈建议

**做什么**：在 `deconstructEffects.ts` 新增第 11 种特效 `slab`（纸质沙盘）：

- 方台网格 + 现有 DEM 顶点位移（复用 `demHeightmap.ts` 与 `deconstructEffects.ts:321-429` 的高度解码）
- 18 层纸叠裙边（可从 paper-terrain 的 `buildSkirtGeo` 移植思路，MIT 许可，需保留署名）
- 哑光灰摄影棚地面 + 接触阴影
- 博物馆标签卡 + 地面比例尺
- 移轴景深后处理（可选，先做低 tap 版本）

**为什么值得**：这是 everycitymap 目前最缺的"高级感"。现有 10 种特效偏几何炫技，缺少"博物馆展品"这种克制叙事。

**风险**：极低。纯渲染层，不碰数据、不碰导出、不碰 i18n（仅新增词条）。

**成本**：3–5 天。

### 3.2 确定性视频导出 —— P1，强烈建议

**做什么**：新增 `src/lib/videoExporter.ts`，用 WebCodecs `VideoEncoder`（H.264）+ mp4-muxer 逐帧离线导出，替代 `deconstructRecorder.ts` 的 6 秒 `MediaRecorder` 实时录制。

**为什么值得**：

- 实时录制受帧率与机器负载影响，成片会掉帧；逐帧离线渲染**帧精确**
- 可导出 1440p 长视频，而不是 6 秒 720p 短片
- mp4-muxer 是 MIT，体积 68 KB，无依赖

**注意**：需要能力探测与降级（Safari / 旧浏览器不支持 `VideoEncoder` 时回退到现有 `MediaRecorder`），且必须复用现有分块渲染策略（`deconstructPoster.ts:175`，单块 ≤2000px）。

**成本**：2–3 天。

### 3.3 飞行编排与时间轴叙事 —— P2，建议

**做什么**：

- 新增 `src/lib/flightPath.ts`：Hermite 样条 + 高斯平滑 + 视线净空检测，驱动 `DeconstructView` 的 `poseAndRenderFrame`
- 新增时间轴组件：年代刻度轨 + 播放头 + 字幕同步（paper-terrain 的 `browser_render.js` 里有成熟的 decade-tick 时间轴实现）
- 新增 3D 空间标注（烟熏玻璃面板 + 引线）

**为什么值得**：everycitymap 现在的 3D 是"静态摆拍"，没有时间与镜头叙事。加上这套框架后，`cityGrowth`（GHSL 1975–2020）专题立刻可以变成"城市生长纪录片"——**而且全球可用**。

**成本**：5–8 天。

### 3.4 历史地图数据链 —— P3，高风险，必须试点

**这是全部风险的集中点。**

paper-terrain 的数据链完全建立在美国 USGS 之上：

- 地形：USGS 3DEP Bare-Earth LiDAR（`elevation.nationalmap.gov`）
- 历史图：USGS HTMC（`historical1.arcgis.com`，`Map_Scale ≤ 65000`），**已配准、可直接按 bbox 取图**
- 现代图：US Topo（`basemap.nationalmap.gov`）
- 授权：公有领域（17 U.S.C. §105），无任何商业限制

everycitymap 覆盖全球，USGS 链条**只对美国有效**。全球替代方案与其约束：

| 来源 | 覆盖 | 授权 | 配准 | 可用性 |
| :--- | :--- | :--- | :--- | :--- |
| USGS HTMC + 3DEP | 美国 | 公有领域 | 已配准 | ★★★★★ |
| OpenHistoricalMap | 全球（稀疏） | ODbL | 矢量，天然配准 | ★★★★ 最契合 |
| US Army Map Service L500/L700 | 全球（含中国） | 公有领域 | 需配准 | ★★★★ |
| Library of Congress | 美国为主 | 公有领域 | 需配准 | ★★★ |
| David Rumsey | 全球 | **CC BY-NC-SA，非商用** | 需配准 | ★★ 与商业化冲突 |
| Academia Sinica 台湾百年地图 | 台湾 | 需确认 | 部分已配准 | ★★★ |
| 谭其骧《中国历史地图集》 | 中国 | **有版权** | — | ★ 不可用 |
| Landsat / Sentinel 影像 | 全球 | 开放 | 已配准 | ★★★ 但仅 1972 / 2015 起 |
| Copernicus GLO-30 / AW3D30 | 全球 | 开放署名 | — | ★★★★★ 替代 3DEP |

**结论**：

- **高程不是问题**：已有 Mapterhorn 全球 30 m，必要时换 Copernicus GLO-30。
- **历史矢量是捷径**：OpenHistoricalMap 是 ODbL 矢量，能直接进 everycitymap 现有的样式与专题体系，**不需要配准、不需要栅格资产**。这是最符合"平台化"路线的方案。
- **历史栅格是重资产**：需要逐图配准（GCP 仿射变换）、授权审查、预烘焙、CDN 分发。每城约 4–5 张 2048² WebP ≈ 5 MB，65 城 ≈ 300 MB+。
- **"任意城市"不成立**：只能做策展专辑。

**成本**：管线 5–8 天；此后每城 0.5–1 天（Agent 生产 + 人工核验授权与配准）。

### 3.5 明确不迁移的部分

- 零依赖静态站架构（Node http + 手写 CDP）：与 Next.js 体系冲突，收益为零
- 预烘焙贴图式 3D 渲染管线：会摧毁 everycitymap"一份数据多套主题"的核心优势
- 手写 WebSocket CDP 驱动：无头批量导出可以用 Playwright 或现有工具，不必重造
- 确定性生成式音乐：锦上添花，且涉及音色审美争议，建议最后再评估

---

## 4. 架构落地方案（遵守既有范式）

### 4.1 落地位置

| 新增内容 | 落点 | 复用 |
| :--- | :--- | :--- |
| `slab` 纸质沙盘特效 | `src/lib/deconstructEffects.ts` | `demHeightmap.ts`、现有高度解码 |
| 历史栅格叠加 | 新协议 `histmap://` → `mapProtocols.ts` + `tileFetch.ts` | 现有协议注册与 LRU 缓存 |
| 历史矢量专题 | 新专题 id → `src/lib/thematic/` | `applyThematicLayers`、`buildMapStyle` 注入链 |
| 飞行编排 | `src/lib/flightPath.ts` | `DeconstructView.poseAndRenderFrame` |
| 视频导出 | `src/lib/videoExporter.ts` | 分块渲染策略、导出档位 |
| 地点叙事数据 | `src/lib/places/<slug>.ts` 或 `public/places/<slug>/story.json` | `cities.ts` 结构、URL hash 编解码 |
| 资产生产 Skill | `.claude/skills/ecm-place/` 或仓库内 `skills/` | 改写自 paper-terrain SKILL.md |
| 授权登记 | `src/lib/sources.json` + 构建期校验 | — |

### 4.2 必须遵守的既有约定

- 3D 只在 `DeconstructView.tsx` 内，不引入第二套 Three.js 场景管理
- 一切网络请求走 `tileFetch.ts` / 现有 API 路由，禁止裸 `fetch`
- i18n 新增词条必须补齐 8 语言字典（`src/lib/i18n/`）
- 分层归属只认 `prefix`，新增图层不改渲染代码
- 新增特效/主题需同步 `THEME_SHORT_NAMES` 等派生表

### 4.3 建议先补的门禁（shackles_constitution）

当前**无测试、无 CI**。在引入配准、导出、叙事这类复杂管线之前，建议先落地：

1. `vitest` 单测骨架 + 一个导出冒烟测试
2. CI：`typecheck + lint + test`（`npm run check` 已存在，扩一条即可）
3. **数据源授权门禁**：`sources.json` 登记每个数据源的名称、授权、署名要求；构建期校验资产清单中每个来源都已登记，未登记直接失败。这条把"版权合规"从口头规则变成机器裁决。

---

## 5. 风险清单

| 风险 | 等级 | 缓解 |
| :--- | :--- | :--- |
| 版权：非公有领域扫描件（David Rumsey NC、谭其骧） | **高** | 只用公有领域 / ODbL；授权登记门禁 |
| 配准精度：历史图与现代坐标偏差导致穿帮 | **高** | 只做策展城市；每城人工核验；提供"错位"视觉容忍（纸张边框裁切） |
| 产品定位稀释：重资产策展内容拖慢主链路 | 中 | 独立路由与独立入口，不进 Studio 主流程；预烘焙预览 |
| 资产体积：65 城 × 5 MB | 中 | CDN + 按需加载 + 512px 预览（照搬其性能教训） |
| 无测试安全网 | 中 | 先补门禁再上复杂管线 |
| 浏览器能力：WebCodecs 支持面 | 低 | 能力探测 + 回退 `MediaRecorder` |
| 3D 性能：低端设备 DoF / 200² 网格 | 低 | 档位降级，复用现有分块与像素比策略 |

---

## 6. 分阶段路线图

**P0 · 纸质沙盘（3–5 天）**
新增 `slab` 特效：方台 + 纸叠裙边 + 摄影棚地面 + 标签卡 + 比例尺。零数据风险，纯美术升级。可直接进 Studio 特效列表。

**P1 · 确定性视频导出（2–3 天）**
`videoExporter.ts`（WebCodecs + mp4-muxer），支持 1440p 长视频，带 `MediaRecorder` 回退。

**P2 · 时间与镜头叙事（5–8 天）**
`flightPath.ts` + 时间轴 + 3D 标注。立刻可与 `cityGrowth`（GHSL 1975–2020，全球）组合出"城市生长纪录片"。

**P3 · 历史图层试点（5–8 天 + 每城 0.5–1 天）**
先做 1 座美国城市（USGS 公有领域，验证管线），再评估 OpenHistoricalMap 矢量路线。**先不承诺全球覆盖。**

**P4 · 资产生产 Skill（3–5 天）**
把 paper-terrain 的 SKILL.md 改写为 everycitymap 版：尺度标准、事实核验、叙事语气、预览烘焙。

---

## 7. 需要哥拍板的问题

1. **定位**：历史 3D 做成 Studio 内的一个新专题/特效（轻），还是独立子站/独立产品线（重）？
2. **优先级**：先做 P0+P1（纯能力升级，零数据风险），还是直接冲 P3 历史数据试点？
3. **商业化边界**：everycitymap 是否有付费计划？若有，David Rumsey 这类 NC 授权必须永久排除。
4. **策展规模**：历史专辑覆盖 5 城、20 城还是 65 城？这直接决定资产体积与人工核验成本。

---

## 附：信息来源

- 微信原文：《百年前的纸质地图，被 AI 变成了 3D 世界！GitHub 这个开源项目有点意思》
- 仓库：`https://github.com/alexanderchen/paper-terrain`（README / SKILL.md / PROCESS_LOG.md / PERFORMANCE_LOG.md / FUTURE_PLACES.md / `skills/paper-terrain/resources/*` / `scripts/*` / `docs/places/westport-ma/*`）
- 在线预览：`https://alexanderchen.github.io/paper-terrain/`
- everycitymap 现状：仓库源码实测（见第 2 节文件行号）
