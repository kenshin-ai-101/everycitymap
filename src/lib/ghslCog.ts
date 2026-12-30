/**
 * [INPUT]: 依赖 geotiff 的 fromUrl（远程 COG 按需 range 读取）与 node:zlib 的 deflateSync
 * [OUTPUT]: 提供 GHSL_COG_YEARS、renderGhslCogTile（EPSG:3857 瓦片渲染为 PNG 字节）与 probeGhslCog（数据源可用性）
 * [POS]: app/api/ghsl-tile 的唯一数据源实现；GHSL 建成区十年帧由 AWS Open Data 的 COG 按需渲染，仅在服务端运行
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { fromUrl, type GeoTIFF } from 'geotiff';
import { deflateSync } from 'node:zlib';

type GeoTiffImage = Awaited<ReturnType<GeoTIFF['getImage']>>;

/** AWS Open Data：JRC GHS-BUILT-S R2023A，WGS84 3 角秒（约 100 m）COG */
const BUCKET = 'https://jrc-ghsl.s3.amazonaws.com/ghs-built-s/r2023a/4326/3asec';
const WEB_MERCATOR_RADIUS = 6378137;
const DEFAULT_TILE_SIZE = 256;
const MIN_OUT_DIM = 64;
const MAX_OUT_DIM = 1104;
/** 单次读取的源像素上限；超出时降级到 COG 内置 overview */
const MAX_SOURCE_PIXELS = 600_000;
const NODATA = 65535;
const RAMP_MAX = 10_000;
const RENDER_CACHE_LIMIT = 512;
const PROBE_TTL_MS = 5 * 60 * 1000;
const PROBE_TIMEOUT_MS = 30_000;

export const GHSL_COG_YEARS = [
  1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020,
] as const;

export type GhslSourceStatus = 'ok' | 'unavailable';

interface RampStop {
  quantity: number;
  rgb: readonly [number, number, number];
  alpha: number;
}

/** 100 m 栅格色带：建成面积（m²/像元）→ 颜色与不透明度，与既有专题配色一致 */
const RAMP_STOPS: readonly RampStop[] = [
  { quantity: 0, rgb: [0xd8, 0xea, 0xd9], alpha: 0 },
  { quantity: 10, rgb: [0xc4, 0xdf, 0xcc], alpha: 0.55 },
  { quantity: 500, rgb: [0x83, 0xbe, 0xa8], alpha: 0.68 },
  { quantity: 2500, rgb: [0x42, 0x8f, 0x83], alpha: 0.76 },
  { quantity: 6000, rgb: [0x28, 0x66, 0x79], alpha: 0.84 },
  { quantity: 10_000, rgb: [0x19, 0x3e, 0x5a], alpha: 0.9 },
];

const RAMP_LUT = buildRampLut();

function buildRampLut(): Uint8Array {
  const lut = new Uint8Array((RAMP_MAX + 1) * 4);
  for (let value = 0; value <= RAMP_MAX; value++) {
    let low = RAMP_STOPS[0];
    let high = RAMP_STOPS[RAMP_STOPS.length - 1];
    for (let i = 0; i < RAMP_STOPS.length - 1; i++) {
      if (value >= RAMP_STOPS[i].quantity && value <= RAMP_STOPS[i + 1].quantity) {
        low = RAMP_STOPS[i];
        high = RAMP_STOPS[i + 1];
        break;
      }
    }
    const span = high.quantity - low.quantity;
    const t = span === 0 ? 0 : (value - low.quantity) / span;
    const offset = value * 4;
    lut[offset] = Math.round(low.rgb[0] + (high.rgb[0] - low.rgb[0]) * t);
    lut[offset + 1] = Math.round(low.rgb[1] + (high.rgb[1] - low.rgb[1]) * t);
    lut[offset + 2] = Math.round(low.rgb[2] + (high.rgb[2] - low.rgb[2]) * t);
    lut[offset + 3] = Math.round((low.alpha + (high.alpha - low.alpha) * t) * 255);
  }
  return lut;
}

const tiffCache = new Map<number, Promise<GeoTIFF>>();
const renderCache = new Map<string, Uint8Array<ArrayBuffer>>();
const probeCache = new Map<number, { at: number; status: GhslSourceStatus }>();

function loadTiff(year: number): Promise<GeoTIFF> {
  const cached = tiffCache.get(year);
  if (cached) return cached;
  const url = `${BUCKET}/${year}/GHS_BUILT_S_E${year}_GLOBE_R2023A_4326_3ss_V1_0.tif`;
  const pending = fromUrl(url, { allowFullFile: false }).catch((error) => {
    tiffCache.delete(year);
    throw error;
  });
  tiffCache.set(year, pending);
  return pending;
}

function mercatorYToLatitude(y: number): number {
  return (Math.atan(Math.sinh(y / WEB_MERCATOR_RADIUS)) * 180) / Math.PI;
}

function mercatorXToLongitude(x: number): number {
  return (x / WEB_MERCATOR_RADIUS) * (180 / Math.PI);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, data.length);
  const typeBytes = new TextEncoder().encode(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));
  const chunk = new Uint8Array(4 + body.length + 4);
  chunk.set(length, 0);
  chunk.set(body, 4);
  chunk.set(crc, 4 + body.length);
  return chunk;
}

function encodePng(rgba: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const stride = width * 4 + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const compressed = new Uint8Array(deflateSync(raw));
  const parts = [
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const png = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

/** 读取 COG 窗口并重投影到指定尺寸的 EPSG:3857 图像；窗口为空或全部无数据时返回 null */
async function renderTile(
  year: number,
  bbox: readonly [number, number, number, number],
  outWidth: number,
  outHeight: number
): Promise<Uint8Array<ArrayBuffer> | null> {
  const tiff = await loadTiff(year);
  const base = await tiff.getImage(0);
  const [originX, originY] = base.getOrigin();
  const [resX, resY] = base.getResolution();
  const baseWidth = base.getWidth();
  const [west, south, east, north] = bbox;

  const lonWest = mercatorXToLongitude(west);
  const lonEast = mercatorXToLongitude(east);
  const latNorth = mercatorYToLatitude(north);
  const latSouth = mercatorYToLatitude(south);

  const baseCols = Math.ceil((lonEast - lonWest) / resX);
  const baseRows = Math.ceil((latNorth - latSouth) / -resY);
  const pixels = baseCols * baseRows;

  const count = await tiff.getImageCount();
  let level = 0;
  if (pixels > MAX_SOURCE_PIXELS) {
    level = Math.min(count - 1, Math.ceil(Math.log2(Math.sqrt(pixels / MAX_SOURCE_PIXELS))));
  }
  const image: GeoTiffImage = level === 0 ? base : await tiff.getImage(level);
  const scale = baseWidth / image.getWidth();
  const levelResX = resX * scale;
  const levelResY = resY * scale;

  const col0 = Math.max(0, Math.floor((lonWest - originX) / levelResX));
  const col1 = Math.min(image.getWidth(), Math.ceil((lonEast - originX) / levelResX));
  const row0 = Math.max(0, Math.floor((originY - latNorth) / -levelResY));
  const row1 = Math.min(image.getHeight(), Math.ceil((originY - latSouth) / -levelResY));
  if (col1 <= col0 || row1 <= row0) return null;

  const rasters = await image.readRasters({ window: [col0, row0, col1, row1] });
  const raster = rasters[0] as ArrayLike<number>;
  const width = col1 - col0;
  const height = row1 - row0;

  const columnIndex = new Int32Array(outWidth);
  for (let i = 0; i < outWidth; i++) {
    const x = west + ((i + 0.5) / outWidth) * (east - west);
    columnIndex[i] = Math.floor((mercatorXToLongitude(x) - originX) / levelResX) - col0;
  }

  const rgba = new Uint8Array(outWidth * outHeight * 4);
  let inked = 0;
  for (let j = 0; j < outHeight; j++) {
    const y = north - ((j + 0.5) / outHeight) * (north - south);
    const row = Math.floor((originY - mercatorYToLatitude(y)) / -levelResY) - row0;
    if (row < 0 || row >= height) continue;
    for (let i = 0; i < outWidth; i++) {
      const column = columnIndex[i];
      if (column < 0 || column >= width) continue;
      const value = raster[row * width + column];
      if (value <= 0 || value >= NODATA) continue;
      const lut = Math.min(value, RAMP_MAX) * 4;
      const offset = (j * outWidth + i) * 4;
      rgba[offset] = RAMP_LUT[lut];
      rgba[offset + 1] = RAMP_LUT[lut + 1];
      rgba[offset + 2] = RAMP_LUT[lut + 2];
      rgba[offset + 3] = RAMP_LUT[lut + 3];
      inked++;
    }
  }
  if (inked === 0) return null;
  return encodePng(rgba, outWidth, outHeight);
}

/** 渲染一张 GHSL 建成区图像（PNG 字节，支持自定义输出宽高供生长胶片一次整帧抓取）；无数据时返回 null */
export async function renderGhslCogTile(
  year: number,
  bbox: readonly [number, number, number, number],
  width = DEFAULT_TILE_SIZE,
  height = DEFAULT_TILE_SIZE
): Promise<Uint8Array<ArrayBuffer> | null> {
  const outWidth = Math.max(MIN_OUT_DIM, Math.min(MAX_OUT_DIM, Math.round(width)));
  const outHeight = Math.max(MIN_OUT_DIM, Math.min(MAX_OUT_DIM, Math.round(height)));
  const key = `${year}:${outWidth}x${outHeight}:${bbox.join(',')}`;
  const cached = renderCache.get(key);
  if (cached) return cached;
  const png = await renderTile(year, bbox, outWidth, outHeight);
  if (png) {
    if (renderCache.size >= RENDER_CACHE_LIMIT) {
      const oldest = renderCache.keys().next().value;
      if (oldest !== undefined) renderCache.delete(oldest);
    }
    renderCache.set(key, png);
  }
  return png;
}

/** 探测某年份 COG 是否可用（读文件头并预热缓存，不读像素）；结果缓存 5 分钟 */
export async function probeGhslCog(year?: number): Promise<GhslSourceStatus> {
  const target = year ?? GHSL_COG_YEARS[GHSL_COG_YEARS.length - 1];
  const cached = probeCache.get(target);
  if (cached && Date.now() - cached.at < PROBE_TTL_MS) return cached.status;
  let status: GhslSourceStatus = 'unavailable';
  try {
    await Promise.race([
      loadTiff(target),
      new Promise((_, reject) => setTimeout(() => reject(new Error('probe timeout')), PROBE_TIMEOUT_MS)),
    ]);
    status = 'ok';
  } catch {
    status = 'unavailable';
  }
  probeCache.set(target, { at: Date.now(), status });
  return status;
}
