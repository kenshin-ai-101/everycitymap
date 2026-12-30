/**
 * [INPUT]: 零外部依赖，纯 Web Mercator 球面几何数学
 * [OUTPUT]: 对外提供 SCALE_RADIUS_PRESETS_KM、computeEquivalentZoom、estimateViewportSpanKm、computeZoomForRadiusKm 与 formatScaleSpan
 * [POS]: lib 的真实物理尺度换算内核，被双城同比例尺对比（StudioCompareOverlay）与海报半径预设（ExportStudioOverlay）共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

const EQUATOR_METERS_PER_PX_Z0 = 156_543.03392;
const MIN_COS_LAT = 0.08;

/** 源自 maptoposter 经典构图尺度指南的 4 档物理半径预设（公里） */
export const SCALE_RADIUS_PRESETS_KM = [4, 8, 12, 18] as const;

function clampedCosLat(latDeg: number): number {
  const clamped = Math.max(-85, Math.min(85, latDeg));
  return Math.max(MIN_COS_LAT, Math.cos((clamped * Math.PI) / 180));
}

/** 计算给定纬度与缩放下的地表分辨率（米 / 512px-MapLibre CSS 像素） */
export function metersPerPixelAt(latDeg: number, zoom: number): number {
  // MapLibre GL uses 512px tile scale (factor 0.5 vs 256px Web Mercator constant)
  return (EQUATOR_METERS_PER_PX_Z0 * 0.5 * clampedCosLat(latDeg)) / Math.pow(2, zoom);
}

/**
 * 将源城市在 sourceLat / sourceZoom 下的真实物理比例尺，无损换算到 targetLat 的等价缩放级别，
 * 消除 Web Mercator 高低纬度面积畸变，确保双城对比达到真正 1:1 地面尺度。
 */
export function computeEquivalentZoom(
  sourceZoom: number,
  sourceLat: number,
  targetLat: number
): number {
  const ratio = clampedCosLat(targetLat) / clampedCosLat(sourceLat);
  const next = sourceZoom + Math.log2(ratio);
  return Math.max(1, Math.min(19, Number(next.toFixed(3))));
}

/** 估算当前视口横跨的真实地面跨度（公里） */
export function estimateViewportSpanKm(
  latDeg: number,
  zoom: number,
  viewportCssPx = 1200
): number {
  const mpp = metersPerPixelAt(latDeg, zoom);
  return (mpp * Math.max(100, viewportCssPx)) / 1000;
}

/** 反推使视口覆盖指定物理半径（直径 = 2 × radiusKm）所需的 MapLibre 缩放级别 */
export function computeZoomForRadiusKm(
  latDeg: number,
  radiusKm: number,
  viewportCssPx = 1200
): number {
  const targetDiameterMeters = Math.max(500, radiusKm * 2000);
  const targetMpp = targetDiameterMeters / Math.max(100, viewportCssPx);
  const zoom = Math.log2(
    (EQUATOR_METERS_PER_PX_Z0 * 0.5 * clampedCosLat(latDeg)) / targetMpp
  );
  return Math.max(2, Math.min(18, Number(zoom.toFixed(2))));
}

/** 格式化地表跨度标签（如 "850 m"、"4.2 km"、"18 km"） */
export function formatScaleSpan(spanKm: number): string {
  if (!Number.isFinite(spanKm) || spanKm <= 0) return '10 km';
  if (spanKm < 1) return `${Math.round(spanKm * 1000)} m`;
  if (spanKm < 10) return `${spanKm.toFixed(1)} km`;
  return `${Math.round(spanKm)} km`;
}

/** 将屏幕像素拖拽位移按航向旋转并换算为等比例尺经纬度平移（保持缩放不变） */
export function panCoordsByScreenDelta(
  lat: number,
  lng: number,
  zoom: number,
  bearingDeg: number,
  dxPx: number,
  dyPx: number
): { lat: number; lng: number } {
  const mpp = metersPerPixelAt(lat, zoom);
  const rad = (bearingDeg * Math.PI) / 180;
  const cosB = Math.cos(rad);
  const sinB = Math.sin(rad);
  // Dragging cursor right (+dx) moves map center west (-east)
  const eastMeters = (-dxPx * cosB + dyPx * sinB) * mpp;
  const northMeters = (dxPx * sinB + dyPx * cosB) * mpp;
  const nextLat = Math.max(-82, Math.min(82, lat + northMeters / 111_320));
  const rawLng = lng + eastMeters / (111_320 * clampedCosLat(lat));
  const nextLng = ((((rawLng + 180) % 360) + 360) % 360) - 180;
  return {
    lat: Number(nextLat.toFixed(6)),
    lng: Number(nextLng.toFixed(6)),
  };
}
