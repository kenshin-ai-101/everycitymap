# lib/
> L2 | 父级: /CLAUDE.md

成员清单
types.ts: 全局领域类型（ThemeId、LayerGroupId/DeconstructLayerId、City、StudioState、SavedMap 等），所有层的共同语言
themes.ts: 8 套主题调色板 + 6 图层元数据 DECONSTRUCT_LAYERS + MapLibre style 构建；主题/图层的英文 name 仅供引擎与海报使用，UI 名称走 i18n
cities.ts: 65 座策展城市、首页精选与 CuratedViews 静态数据，getCityBySlug 查询
atmosphere.ts: 城市时钟、太阳位置/日照计算、天气选项；formatCityDate 按界面语言格式化当地日期（解析恒用 en-GB，展示随 locale）
exportEngine.ts: 离屏 MapLibre 渲染引擎——六层拆解截图、高清分块海报导出；onProgress 百分比是对 UI 的契约
deconstructPoster.ts: 3D 堆叠/层叠/展开六页海报的分块合成与 ZIP 打包
exportPresets.ts: 社交/打印/壁纸导出尺寸预设与纸张规格
holidayFrames.ts: 节日卡片画框主题、礼物标记与 Canvas 合成器
artworkz.ts: StudioState 的 URL hash 编解码与本地收藏持久化
gpx.ts: GPX 解析、路线统计与示例路线
reverseGeocode.ts: 客户端反向地理编码（调用 /api/reverse-geocode，失败回退策展城市/坐标），haversine 与 slug 工具
mapProtocols.ts: MapLibre 自定义协议（地形 relief、vtdense 密集分区瓦片）注册
qrcode.ts: 零依赖 QR 矩阵生成与 Canvas 绘制
i18n/: 多语言字典与运行时，见 i18n/CLAUDE.md

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
