/**
 * [INPUT]: 依赖 ./types 的 GpxPoint / GpxRoute
 * [OUTPUT]: 提供 computeRouteStats、parseGpxXml、routeToGeoJson 与示例路线构造
 * [POS]: lib 的 GPX 轨迹解析与统计层，被 StudioWorkspace 与 MapCanvas 轨迹叠加层消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { GpxPoint, GpxRoute } from './types';

function haversineKm(a: GpxPoint, b: GpxPoint): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sin1 = Math.sin(dLat / 2);
  const sin2 = Math.sin(dLng / 2);
  const h =
    sin1 * sin1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sin2 * sin2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeRouteStats(points: GpxPoint[]): {
  distanceKm: number;
  elevationGainM: number;
} {
  let distanceKm = 0;
  let elevationGainM = 0;
  for (let i = 1; i < points.length; i++) {
    distanceKm += haversineKm(points[i - 1], points[i]);
    const prevE = points[i - 1].ele;
    const curE = points[i].ele;
    if (prevE !== undefined && curE !== undefined && curE > prevE) {
      elevationGainM += curE - prevE;
    }
  }
  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    elevationGainM: Math.round(elevationGainM),
  };
}

export function parseGpxXml(xmlText: string, fallbackName = 'Imported GPX Route'): GpxRoute | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const nameNode =
      doc.querySelector('trk > name') ||
      doc.querySelector('rte > name') ||
      doc.querySelector('metadata > name');
    const name = nameNode?.textContent?.trim() || fallbackName;

    const ptNodes = [
      ...Array.from(doc.querySelectorAll('trkpt')),
      ...Array.from(doc.querySelectorAll('rtept')),
    ];
    const points: GpxPoint[] = [];
    for (const n of ptNodes) {
      const lat = parseFloat(n.getAttribute('lat') || '');
      const lng = parseFloat(n.getAttribute('lon') || '');
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      const eleText = n.querySelector('ele')?.textContent;
      const ele = eleText ? parseFloat(eleText) : undefined;
      points.push({ lat, lng, ele: Number.isNaN(ele as number) ? undefined : ele });
    }
    if (points.length < 2) return null;

    const stats = computeRouteStats(points);
    return {
      id: `gpx-${Date.now()}`,
      name,
      points,
      distanceKm: stats.distanceKm,
      elevationGainM: stats.elevationGainM,
      color: '#e14b32',
      width: 4,
    };
  } catch {
    return null;
  }
}

export function getRouteBounds(points: GpxPoint[]): [[number, number], [number, number]] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const p of points) {
    if (p.lng < minLng) minLng = p.lng;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lng > maxLng) maxLng = p.lng;
    if (p.lat > maxLat) maxLat = p.lat;
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

function makeSampleRoute(
  id: string,
  name: string,
  citySlug: string,
  color: string,
  coords: [number, number, number?][]
): GpxRoute {
  const points: GpxPoint[] = coords.map(([lng, lat, ele]) => ({ lng, lat, ele }));
  const stats = computeRouteStats(points);
  return {
    id,
    name,
    citySlug,
    points,
    distanceKm: stats.distanceKm,
    elevationGainM: stats.elevationGainM,
    color,
    width: 4.5,
  };
}

export const SAMPLE_ROUTES: GpxRoute[] = [
  makeSampleRoute('shanghai-bund-loop', 'Huangpu Bund & Lujiazui Run', 'shanghai', '#e14b32', [
    [121.4865, 31.2435, 6],
    [121.4882, 31.2401, 5],
    [121.4903, 31.2368, 5],
    [121.4912, 31.2332, 6],
    [121.4918, 31.2294, 5],
    [121.4935, 31.2255, 7],
    [121.4981, 31.2238, 12],
    [121.5032, 31.2268, 10],
    [121.5048, 31.2314, 8],
    [121.5021, 31.2362, 7],
    [121.4995, 31.2398, 9],
    [121.4962, 31.2428, 11],
    [121.4911, 31.2448, 8],
    [121.4865, 31.2435, 6],
  ]),
  makeSampleRoute('nyc-manhattan-loop', 'Lower Manhattan & Brooklyn Bridge', 'newyork', '#2563eb', [
    [-74.0138, 40.7033, 4],
    [-74.0161, 40.7091, 6],
    [-74.0149, 40.7156, 8],
    [-74.0124, 40.7224, 7],
    [-74.0061, 40.7211, 11],
    [-74.0012, 40.7159, 14],
    [-74.0044, 40.7125, 19],
    [-73.9968, 40.7061, 38],
    [-73.9901, 40.7014, 24],
    [-73.9958, 40.6976, 8],
    [-73.9989, 40.7024, 5],
    [-74.0068, 40.7042, 6],
    [-74.0138, 40.7033, 4],
  ]),
  makeSampleRoute('tokyo-imperial-loop', 'Imperial Palace 5K Classic', 'tokyo', '#d97706', [
    [139.7595, 35.6812, 12],
    [139.7604, 35.6858, 16],
    [139.7582, 35.6904, 22],
    [139.7532, 35.6932, 26],
    [139.7478, 35.6914, 28],
    [139.7445, 35.6865, 29],
    [139.7441, 35.6811, 24],
    [139.7476, 35.6774, 17],
    [139.7535, 35.6768, 13],
    [139.7588, 35.6782, 12],
    [139.7595, 35.6812, 12],
  ]),
  makeSampleRoute('london-thames-bridges', 'Thames Embankment & Bridges Walk', 'london', '#0d9488', [
    [-0.1246, 51.5007, 8],
    [-0.1219, 51.5055, 7],
    [-0.1173, 51.5094, 9],
    [-0.1095, 51.5112, 10],
    [-0.0989, 51.5110, 12],
    [-0.0877, 51.5095, 11],
    [-0.0754, 51.5055, 14],
    [-0.0785, 51.5034, 9],
    [-0.0894, 51.5061, 8],
    [-0.0994, 51.5078, 7],
    [-0.1112, 51.5074, 8],
    [-0.1195, 51.5033, 9],
    [-0.1246, 51.5007, 8],
  ]),
  makeSampleRoute('paris-seine-ride', 'Seine Banks & Île de la Cité Loop', 'paris', '#7c3aed', [
    [2.2945, 48.8584, 34],
    [2.3042, 48.8626, 32],
    [2.3145, 48.8643, 35],
    [2.3264, 48.8628, 36],
    [2.3372, 48.8585, 37],
    [2.3499, 48.8530, 35],
    [2.3575, 48.8508, 34],
    [2.3515, 48.8492, 36],
    [2.3401, 48.8538, 35],
    [2.3274, 48.8589, 34],
    [2.3135, 48.8615, 33],
    [2.3012, 48.8588, 33],
    [2.2945, 48.8584, 34],
  ]),
];
