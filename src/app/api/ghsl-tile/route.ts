/**
 * [INPUT]: 依赖请求中的 GHSL 五年快照年份与 Web Mercator 瓦片边界；服务端请求 JRC GeoServer WMS
 * [OUTPUT]: 提供 PNG 瓦片；上游错误时返回空响应，避免浏览器尝试解码错误文档
 * [POS]: 城市扩张专题的同源栅格代理，限制图层与边界参数，并缓存静态 GHSL 瓦片
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest } from 'next/server';

const WEB_MERCATOR_LIMIT = 20_037_508.342789244;
const GHSL_YEARS = new Set([1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020]);
const TILE_CACHE = 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800';
function parseBbox(value: string | null): [number, number, number, number] | null {
  if (!value) return null;
  const coordinates = value.split(',').map(Number);
  if (coordinates.length !== 4 || !coordinates.every(Number.isFinite)) return null;
  const [west, south, east, north] = coordinates;
  if (
    west < -WEB_MERCATOR_LIMIT || south < -WEB_MERCATOR_LIMIT ||
    east > WEB_MERCATOR_LIMIT || north > WEB_MERCATOR_LIMIT ||
    west >= east || south >= north
  ) return null;
  return [west, south, east, north];
}

function buildSld(layerName: string): string {
  return `<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"><NamedLayer><Name>${layerName}</Name><UserStyle><FeatureTypeStyle><Rule><RasterSymbolizer><ColorMap type="ramp" extended="true"><ColorMapEntry color="#d8ead9" quantity="0" opacity="0"/><ColorMapEntry color="#c4dfcc" quantity="1000" opacity="0.55"/><ColorMapEntry color="#83bea8" quantity="50000" opacity="0.68"/><ColorMapEntry color="#428f83" quantity="250000" opacity="0.76"/><ColorMapEntry color="#286779" quantity="600000" opacity="0.84"/><ColorMapEntry color="#193e5a" quantity="1000000" opacity="0.9"/></ColorMap></RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>`;
}

function emptyTileResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  const year = Number(params.get('year'));
  const bbox = parseBbox(params.get('bbox'));
  if (!GHSL_YEARS.has(year) || !bbox) {
    return new Response('Invalid GHSL tile parameters.', { status: 400 });
  }

  const layerName = year < 2020
    ? `africa_platform:ghsl_builtup_surface_${year}_30ss`
    : 'africa_platform:ghsl_BuiltUpSurface_2020_30ss';
  const upstreamUrl = new URL('https://geospatial.jrc.ec.europa.eu/geoserver/wms');
  const query = upstreamUrl.searchParams;
  query.set('service', 'WMS');
  query.set('version', '1.1.1');
  query.set('request', 'GetMap');
  query.set('layers', layerName);
  query.set('styles', '');
  query.set('srs', 'EPSG:3857');
  query.set('bbox', bbox.join(','));
  query.set('width', '256');
  query.set('height', '256');
  query.set('format', 'image/png');
  query.set('transparent', 'true');
  query.set('exceptions', 'application/vnd.ogc.se_inimage');
  query.set('SLD_BODY', buildSld(layerName));

  try {
    const upstream = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(20_000),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!upstream.ok || !upstream.headers.get('content-type')?.toLowerCase().includes('image/png')) {
      return emptyTileResponse();
    }

    const image = new Uint8Array(await upstream.arrayBuffer());
    const isPng = image.length >= 8 &&
      image[0] === 0x89 && image[1] === 0x50 && image[2] === 0x4e && image[3] === 0x47 &&
      image[4] === 0x0d && image[5] === 0x0a && image[6] === 0x1a && image[7] === 0x0a;
    if (!isPng) return emptyTileResponse();

    return new Response(image, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': TILE_CACHE,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return emptyTileResponse();
  }
}
