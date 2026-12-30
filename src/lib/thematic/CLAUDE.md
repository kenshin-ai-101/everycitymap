# thematic/
> L2 | 父级: /src/lib/CLAUDE.md

专题层 = 叠加在城市剖面之上的“城市故事”，一次只激活一个。与剖面分层正交：
地理层回答“城市长什么样”（结构稳定），专题层回答“城市讲什么故事”（可扩展）。

成员清单
types.ts: 契约。ThematicId / ThematicState（含城市扩张年份、功能视图与潮汐时段）/ CityTidePeriod / CuisineGroupId / FoodStats / PublicLifeStats / OrientationStats
index.ts: 门面。applyThematicLayers 按“插入锚点”把专题图层编排进底图样式；传递城市身份、GHSL 年份、城市功能视图与潮汐时段
food.ts: 饮食版图领域层。菜系→11 大类归并表、定性色板、MapLibre 圆点图层、视口统计 summarizeFood；LABELED_CUISINES 与 i18n cuisines 字典一一对应（编译期约束）
publicLife.ts: 公共生活版图领域层。OSM leisure/amenity/tourism 标签归并为公园与公共空间、运动、文化与社区三类；定性色板、专题圆点图层与视口统计
storyLayers.ts: 城市故事方向的底图叠加层；城市移动按时段用热区和分级圆点呈现客流，城市功能切换用地与聚居地热度面，GHSL 使用行政边界遮罩
publicLifeTiles.ts: vtpubliclife:// 瓦片生产者。VersaTiles pois 只在 z14 存在：z14 直接抽取设施点，z13 聚合 2×2 子瓦片；写入 group 属性供颜色与统计复用
publicLifeLegend.ts: 公共生活版图海报图例。与饮食版图同构，导出时就地采集已加载设施点并在地图区右上角绘制图例插页
foodTiles.ts: vtfood:// 瓦片生产者。VersaTiles pois 只在 z14 存在：z14 直接抽取餐饮点，z13 聚合 2×2 子瓦片；预先写入 group 属性，样式只做 match
foodLegend.ts: 饮食版图的海报图例。导出时从海报自身的离屏地图逐视野（含 2×2 分块）累积餐饮点再统计，保证图例数字与画面严格一致；在地图区右上角绘制“图例插页”，文案由 UI 注入
city-tide-sources.md: 城市潮汐数据语义与数据源契约，记录纽约、伦敦、巴黎接入边界及迪拜、北京的字段与接入前提
londonTideData.json: 伦敦 TfL BUSTO 2023–24 峰值小时上车量，优先按 STOPCODE 与 GLA stop_code 连接，唯一同名站点补坐标，附 WGS84 坐标
compass.ts: 街道罗盘。长度加权 36 扇区方位直方图 + 秩序度 φ（熵方法，1=正交网格，0=各向均匀）；roseWedges 是 SVG 卡片与 PNG 海报共用的几何
contours.ts: contour:// 瓦片生产者。DEM 2× 降采样抑制建筑噪点 → marching squares（鞍点按中心均值消歧）→ 按格边编号拼接折线 → 邻瓦片补边保证跨瓦片连续 → DP 抽稀
terrain.ts: 地形样式。color-relief 分层设色、海平面淹没（浴缸模型，独立“淹没蓝”以区别真实水体）、等高线主/次曲线与标注

设计决策
- 统计只读已加载瓦片（querySourceFeatures），在地图 idle 时由 StudioWorkspace 计算，组件保持纯展示。
- 海报图例不复用 Studio 卡片的数字：Step 1 构图与 8K 分块覆盖的范围都不同于屏幕视野，必须由导出引擎就地统计。
- 饮食版图与公共生活版图最低 z13：z12 需 16 块子瓦片（约 4 MB），代价与收益不成比例。
  交互上不向用户暴露“缩放级别”：切到任一专题时若视角过远自动飞到对应 AUTO_ZOOM（街区视角）；用户手动缩小后，统计卡提供“放大到街区视角”按钮。
- 饮食不并入城市剖面：剖面各层是全尺度、全球连续的物理地理分层（3D 拆解默认截取整城/都会尺度，那个尺度没有 POI 数据），饮食是仅 z14 存在、按类别着色、需要图例的语义数据，属于专题层。
- 高程是地表模型（含建筑），等高线与淹没结果都会在高楼处出现伪地形，UI 已如实说明。
- 新增专题：在 types 加 id → 实现 build*Layers（或纯计算）→ index 编排 → i18n thematic 加文案 → Insight 卡加视图。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
