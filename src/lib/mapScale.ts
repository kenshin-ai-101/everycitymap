/**
 * [INPUT]: 零外部依赖，纯 Web Mercator 球面几何与物理打印尺度数学
 * [OUTPUT]: 对外提供 SCALE_RADIUS_PRESETS_KM、computeEquivalentZoom、estimateViewportSpanKm、computeZoomForRadiusKm、formatScaleSpan、panCoordsByScreenDelta、parseCoordinateQuery 与 buildCustomPrintPreset
 * [POS]: lib 的真实物理尺度换算、经纬度坐标解析与自定义打印画幅内核，被双城对比、全球坐标直达搜索与海报导出共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ExportPreset } from './types';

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

function parseSingleCoordToken(
  token: string
): { value: number; hemi: 'N' | 'S' | 'E' | 'W' | null } | null {
  const s = token.trim().toUpperCase();
  if (!s) return null;
  const hemiMatch = s.match(/([NSEW])$/) || s.match(/^([NSEW])/);
  const hemi = (hemiMatch?.[1] as 'N' | 'S' | 'E' | 'W' | undefined) ?? null;
  const cleaned = s.replace(/[NSEW]/g, '').trim();

  // DMS format: 40°46'36.2" or 40 46 36
  const dms = cleaned.match(
    /^([+-]?\d+(?:\.\d+)?)\s*[°d]\s*(\d+(?:\.\d+)?)?\s*['′m]?\s*(\d+(?:\.\d+)?)?\s*["″s]?$/
  );
  if (dms) {
    const deg = Number(dms[1]);
    const min = dms[2] ? Number(dms[2]) : 0;
    const sec = dms[3] ? Number(dms[3]) : 0;
    if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
    if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return null;
    const sign = deg < 0 ? -1 : 1;
    let val = sign * (Math.abs(deg) + min / 60 + sec / 3600);
    if (hemi === 'S' || hemi === 'W') val = -Math.abs(val);
    else if (hemi === 'N' || hemi === 'E') val = Math.abs(val);
    return { value: val, hemi };
  }

  // Plain decimal degrees
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  let val = Number(cleaned);
  if (!Number.isFinite(val)) return null;
  if (hemi === 'S' || hemi === 'W') val = -Math.abs(val);
  else if (hemi === 'N' || hemi === 'E') val = Math.abs(val);
  return { value: val, hemi };
}

/**
 * 解析自由输入的经纬度坐标（源自 maptoposter --latitude/--longitude 与 lat_lon_parser 体验）：
 * 支持十进制度（"35.6762, 139.6503" / "48.8566 2.3522"）、带半球后缀（"40.7767° N, 73.9713° W"）
 * 与度分秒（"40°46'36\"N 73°58'16\"W"）。
 */
export function parseCoordinateQuery(raw: string): { lat: number; lng: number } | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  const parts = trimmed.includes(',')
    ? trimmed.split(',').map((p) => p.trim()).filter(Boolean)
    : trimmed.split(/\s+(?=[+-]?\d|[NSEW])/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2) return null;

  const first = parseSingleCoordToken(parts[0]);
  const second = parseSingleCoordToken(parts[1]);
  if (!first || !second) return null;

  let lat = first.value;
  let lng = second.value;
  if (
    (first.hemi === 'E' || first.hemi === 'W') &&
    (second.hemi === 'N' || second.hemi === 'S')
  ) {
    lng = first.value;
    lat = second.value;
  } else if (
    (first.hemi === 'N' || first.hemi === 'S') &&
    (second.hemi === 'N' || second.hemi === 'S')
  ) {
    return null;
  } else if (
    (first.hemi === 'E' || first.hemi === 'W') &&
    (second.hemi === 'E' || second.hemi === 'W')
  ) {
    return null;
  }

  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) return null;
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export type PhysicalPrintUnit = 'in' | 'cm';

/**
 * 按物理打印尺寸（英寸 4–36" 或厘米 10–90cm）构造 300 DPI 自定义海报预设，
 * 长边自动安全收敛至 8000 px 以内，并保留准确物理尺寸与 DPI 元数据供 PNG/PDF/SVG 共用。
 */
export function buildCustomPrintPreset(
  rawW: number,
  rawH: number,
  unit: PhysicalPrintUnit
): ExportPreset {
  const minVal = unit === 'in' ? 4 : 10;
  const maxVal = unit === 'in' ? 36 : 90;
  const wVal = Number(Math.max(minVal, Math.min(maxVal, Number.isFinite(rawW) ? rawW : 16)).toFixed(1));
  const hVal = Number(Math.max(minVal, Math.min(maxVal, Number.isFinite(rawH) ? rawH : 20)).toFixed(1));
  const wIn = unit === 'in' ? wVal : wVal / 2.54;
  const hIn = unit === 'in' ? hVal : hVal / 2.54;
  const idealW = Math.round(wIn * 300);
  const idealH = Math.round(hIn * 300);
  const scale = Math.min(1, 8000 / Math.max(idealW, idealH));
  const width = Math.max(600, Math.round(idealW * scale));
  const height = Math.max(600, Math.round(idealH * scale));
  const effectiveDpi = Math.max(150, Math.round(300 * scale));
  const dimLabel = unit === 'in' ? `${wVal} × ${hVal} in` : `${wVal} × ${hVal} cm`;
  return {
    id: 'print-custom',
    category: 'print',
    name: `Custom ${dimLabel}`,
    subtitle: `${width} × ${height} px (${effectiveDpi} DPI)`,
    width,
    height,
    printLabel: dimLabel,
    dpi: effectiveDpi,
  };
}
