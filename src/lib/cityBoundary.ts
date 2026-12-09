/**
 * [INPUT]: Nominatim 返回的城市行政区 Polygon / MultiPolygon GeoJSON
 * [OUTPUT]: 对外提供城市边界类型与“城市外部遮罩” GeoJSON 构造函数
 * [POS]: 供城市扩张专题将 GHSL 像元裁切到所选行政区并绘制边界
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
export type CityBoundaryPosition = number[];

export type CityBoundaryGeometry =
  | { type: 'Polygon'; coordinates: CityBoundaryPosition[][] }
  | { type: 'MultiPolygon'; coordinates: CityBoundaryPosition[][][] };

export interface CityBoundaryResponse {
  geometry: CityBoundaryGeometry;
  osmId: number;
  osmType: 'relation' | 'way';
}

function signedArea(ring: CityBoundaryPosition[]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area / 2;
}

function asClockwiseHole(ring: CityBoundaryPosition[]): CityBoundaryPosition[] {
  return signedArea(ring) > 0 ? [...ring].reverse() : ring;
}

/** GeoJSON mask that covers the world outside the city's outer rings. */
export function buildOutsideCityMask(geometry: CityBoundaryGeometry) {
  const world: CityBoundaryPosition[] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const cityOuters = polygons
    .map((polygon) => polygon[0])
    .filter((ring): ring is CityBoundaryPosition[] => Array.isArray(ring) && ring.length >= 4)
    .map(asClockwiseHole);

  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Polygon' as const,
      coordinates: [world, ...cityOuters],
    },
  };
}
