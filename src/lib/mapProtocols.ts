'use client';

import * as maplibregl from 'maplibre-gl';

/**
 * Custom MapLibre GL v6 protocols providing:
 * 1. `relief://{variant}/{z}/{x}/{y}` — real 3D multi-directional Swiss/Imhof shaded relief
 *    computed client-side from global Mapterhorn Terrarium 30m DEM WebP tiles with 100% pure
 *    transparent flat plains (alpha = 0 where slope ≈ 0), zero WebGL hillshade stencil bugs,
 *    and theme-calibrated shadow/highlight palettes across all 8 light & dark themes.
 * 2. `vtdense://{z}/{x}/{y}` — dense real OSM urban zone vector tiles from VersaTiles
 *    (Shortbread 1.1, CORS *, zero API key). Passes z >= 10 tiles through directly and
 *    stitches 2×2 z10 `land` polygon tiles into crisp 4096-extent MVT v2 tiles at z === 9
 *    so metropolitan overviews (like Beijing at z9.15) reveal 1,500–2,500+ real OSM zones!
 */

const MAPTERHORN_TILE_URL = (z: number, x: number, y: number) =>
  `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;

const VERSATILES_TILE_URL = (z: number, x: number, y: number) =>
  `https://tiles.versatiles.org/tiles/osm-vector/${z}/${x}/${y}`;

const RELIEF_SIZE = 512;

export type ReliefVariant =
  | 'light'
  | 'warm'
  | 'dark'
  | 'topo'
  | 'topo-warm'
  | 'topo-dark';

interface ReliefPreset {
  shadowRgb: [number, number, number];
  highlightRgb: [number, number, number];
  maxShadowAlpha: number;
  maxHighlightAlpha: number;
  ambientStrength: number;
  zBoost: number;
}

const RELIEF_PRESETS: Record<ReliefVariant, ReliefPreset> = {
  // Live Studio light themes (Atlas, Ink, Watercolor, Wash, Metro) — sits above forest/landcover
  // so mountain ridges pop in sculptural 3D without tinting flat urban plains at all.
  light: {
    shadowRgb: [42, 50, 60],
    highlightRgb: [255, 255, 250],
    maxShadowAlpha: 0.34,
    maxHighlightAlpha: 0.24,
    ambientStrength: 0.12,
    zBoost: 1.0,
  },
  // Live Studio Paper parchment theme
  warm: {
    shadowRgb: [104, 84, 60],
    highlightRgb: [255, 250, 238],
    maxShadowAlpha: 0.40,
    maxHighlightAlpha: 0.22,
    ambientStrength: 0.14,
    zBoost: 1.0,
  },
  // Live Studio dark themes (Blueprint & Night)
  dark: {
    shadowRgb: [2, 6, 14],
    highlightRgb: [130, 178, 226],
    maxShadowAlpha: 0.56,
    maxHighlightAlpha: 0.30,
    ambientStrength: 0.12,
    zBoost: 1.05,
  },
  // 01 Topography plate & isolated Terrain mode (Atlas, Ink, Watercolor, Wash, Metro)
  // Crisp pure white flat plain + refined sculptural warm-taupe NW-lit mountain relief
  topo: {
    shadowRgb: [134, 125, 113],
    highlightRgb: [255, 254, 249],
    maxShadowAlpha: 0.46,
    maxHighlightAlpha: 0.16,
    ambientStrength: 0.18,
    zBoost: 1.12,
  },
  // 01 Topography plate on Paper theme
  'topo-warm': {
    shadowRgb: [122, 102, 78],
    highlightRgb: [255, 250, 240],
    maxShadowAlpha: 0.48,
    maxHighlightAlpha: 0.16,
    ambientStrength: 0.18,
    zBoost: 1.12,
  },
  // 01 Topography plate on Blueprint & Night dark themes
  'topo-dark': {
    shadowRgb: [2, 6, 14],
    highlightRgb: [138, 192, 242],
    maxShadowAlpha: 0.64,
    maxHighlightAlpha: 0.38,
    ambientStrength: 0.14,
    zBoost: 1.15,
  },
};

// Bounded LRU caches so repeated theme switches / Deconstruct captures are instantaneous
const demCache = new Map<string, Float32Array | null>();
const demInFlight = new Map<string, Promise<Float32Array | null>>();
const reliefPngCache = new Map<string, ArrayBuffer>();
const vtRawCache = new Map<string, ArrayBuffer>();
const vtRawInFlight = new Map<string, Promise<ArrayBuffer | null>>();

function lruSet<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

let cachedBlankPng: ArrayBuffer | null = null;

async function getBlankPng(): Promise<ArrayBuffer> {
  if (cachedBlankPng) return cachedBlankPng.slice(0);
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  cachedBlankPng = blob ? await blob.arrayBuffer() : new ArrayBuffer(0);
  return cachedBlankPng.slice(0);
}

async function fetchDemGrid(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`;
  if (demCache.has(key)) return demCache.get(key) ?? null;

  const existing = demInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(MAPTERHORN_TILE_URL(z, x, y), {
        mode: 'cors',
        credentials: 'omit',
      });
      if (!res.ok) {
        lruSet(demCache, key, null, 72);
        return null;
      }
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);

      const canvas = document.createElement('canvas');
      canvas.width = RELIEF_SIZE;
      canvas.height = RELIEF_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        bmp.close();
        return null;
      }
      ctx.drawImage(bmp, 0, 0, RELIEF_SIZE, RELIEF_SIZE);
      bmp.close();

      const imgData = ctx.getImageData(0, 0, RELIEF_SIZE, RELIEF_SIZE).data;
      const grid = new Float32Array(RELIEF_SIZE * RELIEF_SIZE);
      for (let i = 0, p = 0; i < grid.length; i++, p += 4) {
        // Terrarium encoding: meters = R * 256 + G + B / 256 - 32768
        grid[i] =
          imgData[p] * 256 +
          imgData[p + 1] +
          imgData[p + 2] / 256 -
          32768;
      }

      lruSet(demCache, key, grid, 72);
      return grid;
    } catch {
      return null;
    } finally {
      demInFlight.delete(key);
    }
  })();

  demInFlight.set(key, promise);
  return promise;
}

// Multi-directional Swiss/Imhof sun vectors in East-North-Up (E, N, U)
function sunVec(azimuthDeg: number, altitudeDeg: number): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180;
  const alt = (altitudeDeg * Math.PI) / 180;
  const cosAlt = Math.cos(alt);
  return [cosAlt * Math.sin(az), cosAlt * Math.cos(az), Math.sin(alt)];
}

const SUN_KEY = sunVec(315, 43); // NW primary key light
const SUN_FILL = sunVec(280, 35); // WNW secondary grazing fill
const SUN_RIM = sunVec(355, 48); // N subtle ridge rim
const FLAT_DOT = 0.72 * SUN_KEY[2] + 0.18 * SUN_FILL[2] + 0.10 * SUN_RIM[2];

async function renderReliefTilePng(
  variant: ReliefVariant,
  z: number,
  x: number,
  y: number
): Promise<ArrayBuffer> {
  const cacheKey = `${variant}/${z}/${x}/${y}`;
  const cached = reliefPngCache.get(cacheKey);
  if (cached) return cached.slice(0);

  const grid = await fetchDemGrid(z, x, y);
  if (!grid) return getBlankPng();

  const preset = RELIEF_PRESETS[variant] ?? RELIEF_PRESETS.topo;
  const S = RELIEF_SIZE;

  // Real-world horizontal spacing (meters/pixel) at tile center latitude
  const mercN = Math.PI - (2 * Math.PI * (y + 0.5)) / Math.pow(2, z);
  const latRad = Math.atan(Math.sinh(mercN));
  const cellSize = Math.max(
    1,
    (40075016.686 * Math.cos(latRad)) / (Math.pow(2, z) * S)
  );
  const inv8Cell = 1 / (8 * cellSize);

  // Calibrated vertical exaggeration so regional mountain ranges sculpt clearly
  // at metropolitan overview zooms (z8–z10) without over-darkening close valleys.
  const baseZFactor =
    z <= 8 ? 2.55 : z === 9 ? 2.25 : z === 10 ? 1.85 : z === 11 ? 1.5 : 1.25;
  const zFactor = baseZFactor * preset.zBoost;

  const out = new Uint8ClampedArray(S * S * 4);
  const [shR, shG, shB] = preset.shadowRgb;
  const [hiR, hiG, hiB] = preset.highlightRgb;
  const maxShA = preset.maxShadowAlpha;
  const maxHiA = preset.maxHighlightAlpha;
  const ambStr = preset.ambientStrength;

  const [kX, kY, kZ] = SUN_KEY;
  const [fX, fY, fZ] = SUN_FILL;
  const [rX, rY, rZ] = SUN_RIM;

  for (let py = 0; py < S; py++) {
    const ym = py > 0 ? py - 1 : 0;
    const yp = py < S - 1 ? py + 1 : S - 1;
    const rowM = ym * S;
    const rowC = py * S;
    const rowP = yp * S;

    for (let px = 0; px < S; px++) {
      const xm = px > 0 ? px - 1 : 0;
      const xp = px < S - 1 ? px + 1 : S - 1;

      const eTL = grid[rowM + xm];
      const eT = grid[rowM + px];
      const eTR = grid[rowM + xp];
      const eL = grid[rowC + xm];
      const eR = grid[rowC + xp];
      const eBL = grid[rowP + xm];
      const eB = grid[rowP + px];
      const eBR = grid[rowP + xp];

      // Horn's 3×3 weighted finite-difference gradient in (East, North)
      const dE = (eTR + 2 * eR + eBR - (eTL + 2 * eL + eBL)) * inv8Cell;
      const dN = (eTL + 2 * eT + eTR - (eBL + 2 * eB + eBR)) * inv8Cell;

      const gradMag = Math.hypot(dE, dN) * zFactor;
      // Deadzone keeps flat plains (e.g. Beijing urban plain) 100% pure transparent (alpha = 0)
      if (gradMag <= 0.032) continue;

      let slopeMask = (gradMag - 0.032) / 0.16;
      if (slopeMask > 1) slopeMask = 1;
      slopeMask = slopeMask * slopeMask * (3 - 2 * slopeMask); // smoothstep

      const nx = -dE * zFactor;
      const ny = -dN * zFactor;
      const invLen = 1 / Math.hypot(nx, ny, 1);
      const ux = nx * invLen;
      const uy = ny * invLen;
      const uz = invLen;

      const dot =
        0.72 * (ux * kX + uy * kY + uz * kZ) +
        0.18 * (ux * fX + uy * fY + uz * fZ) +
        0.10 * (ux * rX + uy * rY + uz * rZ);

      const delta = dot - FLAT_DOT;
      const slopeNorm = Math.min(1, gradMag / 1.35);

      const idx = (rowC + px) * 4;
      if (delta < 0) {
        // Shadowed SE/E/S slope face + subtle ambient canyon crease
        const shade = Math.min(1, (-delta * 1.85 + slopeNorm * ambStr) * slopeMask);
        const alpha = Math.min(maxShA, shade * maxShA);
        if (alpha > 0.004) {
          out[idx] = shR;
          out[idx + 1] = shG;
          out[idx + 2] = shB;
          out[idx + 3] = Math.round(alpha * 255);
        }
      } else {
        // Sunlit NW slope face — gentle sunlit crest + faint ambient relief on steep faces
        const lit = Math.min(1, delta * 1.65 * slopeMask);
        const amb = slopeNorm * ambStr * 0.45 * slopeMask;
        if (lit > amb) {
          const alpha = Math.min(maxHiA, (lit - amb) * maxHiA);
          if (alpha > 0.004) {
            out[idx] = hiR;
            out[idx + 1] = hiG;
            out[idx + 2] = hiB;
            out[idx + 3] = Math.round(alpha * 255);
          }
        } else if (amb > 0.01) {
          const alpha = Math.min(maxShA * 0.5, amb * maxShA);
          out[idx] = shR;
          out[idx + 1] = shG;
          out[idx + 2] = shB;
          out[idx + 3] = Math.round(alpha * 255);
        }
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return getBlankPng();
  ctx.putImageData(new ImageData(out, S, S), 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) return getBlankPng();
  const buf = await blob.arrayBuffer();
  lruSet(reliefPngCache, cacheKey, buf, 128);
  return buf.slice(0);
}

// ============================================================================
// Protocol 2: Dense Real OSM Urban Zones (`vtdense://{z}/{x}/{y}`)
// ============================================================================

const URBAN_ZONE_KINDS = new Set([
  'commercial',
  'retail',
  'industrial',
  'brownfield',
  'railway',
  'garages',
  'quarry',
  'construction',
  'landfill',
]);

async function fetchVersaTileRaw(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<ArrayBuffer | null> {
  const key = `${z}/${x}/${y}`;
  const cached = vtRawCache.get(key);
  if (cached) return cached;

  const existing = vtRawInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(VERSATILES_TILE_URL(z, x, y), {
        mode: 'cors',
        credentials: 'omit',
        signal,
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 0) {
        lruSet(vtRawCache, key, buf, 96);
      }
      return buf;
    } catch {
      return null;
    } finally {
      vtRawInFlight.delete(key);
    }
  })();

  vtRawInFlight.set(key, promise);
  return promise;
}

// Minimal zero-dependency MVT v2 protobuf reader/writer specialized for stitching
// 2×2 z10 VersaTiles `land` urban-zone polygon tiles into one crisp z9 MVT tile.

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

function readVarint(buf: Uint8Array, pos: { i: number }): number {
  let result = 0;
  let shift = 0;
  while (pos.i < buf.length) {
    const b = buf[pos.i++];
    result += (b & 0x7f) * Math.pow(2, shift);
    if ((b & 0x80) === 0) return result;
    shift += 7;
  }
  return result;
}

function skipField(buf: Uint8Array, pos: { i: number }, wireType: number) {
  if (wireType === 0) {
    readVarint(buf, pos);
  } else if (wireType === 1) {
    pos.i += 8;
  } else if (wireType === 2) {
    const len = readVarint(buf, pos);
    pos.i += len;
  } else if (wireType === 5) {
    pos.i += 4;
  } else {
    pos.i = buf.length;
  }
}

function unzigzag(n: number): number {
  return (n >>> 1) ^ -(n & 1);
}

function zigzag(n: number): number {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

function writeVarint(out: number[], v: number) {
  let n = v >>> 0;
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
}

function writeBytesField(out: number[], fieldNum: number, payload: Uint8Array | number[]) {
  writeVarint(out, (fieldNum << 3) | 2);
  writeVarint(out, payload.length);
  for (let i = 0; i < payload.length; i++) out.push(payload[i]);
}

interface ExtractedZoneFeature {
  kind: string;
  geometry: number[]; // already rescaled MVT geometry commands for parent 4096 tile
}

function extractRescaledLandZones(
  rawBuf: ArrayBuffer,
  dx: number,
  dy: number
): ExtractedZoneFeature[] {
  const buf = new Uint8Array(rawBuf);
  const pos = { i: 0 };
  const results: ExtractedZoneFeature[] = [];

  while (pos.i < buf.length) {
    const tag = readVarint(buf, pos);
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn === 3 && wt === 2) {
      const len = readVarint(buf, pos);
      const end = pos.i + len;
      const layerChunk = buf.subarray(pos.i, end);
      pos.i = end;

      // Parse layer
      let name = '';
      let extent = 4096;
      const keys: string[] = [];
      const values: (string | null)[] = [];
      const rawFeatures: Uint8Array[] = [];

      const lp = { i: 0 };
      while (lp.i < layerChunk.length) {
        const lt = readVarint(layerChunk, lp);
        const lfn = lt >>> 3;
        const lwt = lt & 7;
        if (lfn === 1 && lwt === 2) {
          const sl = readVarint(layerChunk, lp);
          name = textDecoder.decode(layerChunk.subarray(lp.i, lp.i + sl));
          lp.i += sl;
        } else if (lfn === 5 && lwt === 0) {
          extent = readVarint(layerChunk, lp);
        } else if (lfn === 3 && lwt === 2) {
          const kl = readVarint(layerChunk, lp);
          keys.push(textDecoder.decode(layerChunk.subarray(lp.i, lp.i + kl)));
          lp.i += kl;
        } else if (lfn === 4 && lwt === 2) {
          const vl = readVarint(layerChunk, lp);
          const vChunk = layerChunk.subarray(lp.i, lp.i + vl);
          lp.i += vl;
          let strVal: string | null = null;
          const vp = { i: 0 };
          while (vp.i < vChunk.length) {
            const vt = readVarint(vChunk, vp);
            const vfn = vt >>> 3;
            const vwt = vt & 7;
            if (vfn === 1 && vwt === 2) {
              const svl = readVarint(vChunk, vp);
              strVal = textDecoder.decode(vChunk.subarray(vp.i, vp.i + svl));
              vp.i += svl;
            } else {
              skipField(vChunk, vp, vwt);
            }
          }
          values.push(strVal);
        } else if (lfn === 2 && lwt === 2) {
          const fl = readVarint(layerChunk, lp);
          rawFeatures.push(layerChunk.subarray(lp.i, lp.i + fl));
          lp.i += fl;
        } else {
          skipField(layerChunk, lp, lwt);
        }
      }

      if (name !== 'land') continue;
      const kindKeyIdx = keys.indexOf('kind');
      if (kindKeyIdx < 0) continue;

      const offsetX = dx * 2048;
      const offsetY = dy * 2048;
      const scale = 2048 / Math.max(1, extent);

      for (let fi = 0; fi < rawFeatures.length; fi++) {
        const fChunk = rawFeatures[fi];
        const fp = { i: 0 };
        let fType = 0;
        let kindVal: string | null = null;
        let geomBytes: Uint8Array | null = null;

        while (fp.i < fChunk.length) {
          const ft = readVarint(fChunk, fp);
          const ffn = ft >>> 3;
          const fwt = ft & 7;
          if (ffn === 3 && fwt === 0) {
            fType = readVarint(fChunk, fp);
          } else if (ffn === 2 && fwt === 2) {
            const tl = readVarint(fChunk, fp);
            const tEnd = fp.i + tl;
            while (fp.i < tEnd) {
              const kIdx = readVarint(fChunk, fp);
              const vIdx = readVarint(fChunk, fp);
              if (kIdx === kindKeyIdx && vIdx < values.length) {
                kindVal = values[vIdx];
              }
            }
          } else if (ffn === 4 && fwt === 2) {
            const gl = readVarint(fChunk, fp);
            geomBytes = fChunk.subarray(fp.i, fp.i + gl);
            fp.i += gl;
          } else {
            skipField(fChunk, fp, fwt);
          }
        }

        if (fType !== 3 || !kindVal || !URBAN_ZONE_KINDS.has(kindVal) || !geomBytes) {
          continue;
        }

        // Rescale polygon geometry commands into parent 4096-extent tile quadrant
        const gp = { i: 0 };
        let cx = 0;
        let cy = 0;
        let ox = 0;
        let oy = 0;
        const outGeom: number[] = [];

        while (gp.i < geomBytes.length) {
          const cmdInt = readVarint(geomBytes, gp);
          const cmd = cmdInt & 7;
          const count = cmdInt >>> 3;
          outGeom.push(cmdInt);
          if (cmd === 1 || cmd === 2) {
            for (let c = 0; c < count; c++) {
              cx += unzigzag(readVarint(geomBytes, gp));
              cy += unzigzag(readVarint(geomBytes, gp));
              const px = Math.round(cx * scale) + offsetX;
              const py = Math.round(cy * scale) + offsetY;
              outGeom.push(zigzag(px - ox));
              outGeom.push(zigzag(py - oy));
              ox = px;
              oy = py;
            }
          }
        }

        if (outGeom.length > 0) {
          results.push({ kind: kindVal, geometry: outGeom });
        }
      }
    } else {
      skipField(buf, pos, wt);
    }
  }

  return results;
}

function encodeLandLayerMvt(features: ExtractedZoneFeature[]): ArrayBuffer {
  if (features.length === 0) return new ArrayBuffer(0);

  const kindToIdx = new Map<string, number>();
  const kindList: string[] = [];
  for (const f of features) {
    if (!kindToIdx.has(f.kind)) {
      kindToIdx.set(f.kind, kindList.length);
      kindList.push(f.kind);
    }
  }

  const layerBytes: number[] = [];
  // field 15: version = 2
  writeVarint(layerBytes, (15 << 3) | 0);
  writeVarint(layerBytes, 2);
  // field 1: name = "land"
  writeBytesField(layerBytes, 1, textEncoder.encode('land'));
  // field 5: extent = 4096
  writeVarint(layerBytes, (5 << 3) | 0);
  writeVarint(layerBytes, 4096);
  // field 3: keys = ["kind"]
  writeBytesField(layerBytes, 3, textEncoder.encode('kind'));

  // field 4: values (Value messages with field 1 = string)
  for (const k of kindList) {
    const valMsg: number[] = [];
    writeBytesField(valMsg, 1, textEncoder.encode(k));
    writeBytesField(layerBytes, 4, valMsg);
  }

  // field 2: features
  for (const f of features) {
    const featMsg: number[] = [];
    // field 2: packed tags [0, valIdx]
    const tagsPacked: number[] = [];
    writeVarint(tagsPacked, 0);
    writeVarint(tagsPacked, kindToIdx.get(f.kind)!);
    writeBytesField(featMsg, 2, tagsPacked);

    // field 3: type = 3 (POLYGON)
    writeVarint(featMsg, (3 << 3) | 0);
    writeVarint(featMsg, 3);

    // field 4: packed geometry varints
    const geomPacked: number[] = [];
    for (let i = 0; i < f.geometry.length; i++) {
      writeVarint(geomPacked, f.geometry[i]);
    }
    writeBytesField(featMsg, 4, geomPacked);

    writeBytesField(layerBytes, 2, featMsg);
  }

  // Wrap in Tile message (field 3 = Layer)
  const tileBytes: number[] = [];
  writeBytesField(tileBytes, 3, layerBytes);
  return new Uint8Array(tileBytes).buffer;
}

async function fetchDenseZonesTile(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  if (z >= 10) {
    const buf = await fetchVersaTileRaw(z, x, y, signal);
    return buf ? buf.slice(0) : new ArrayBuffer(0);
  }

  if (z === 9) {
    const children: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ];
    const settled = await Promise.all(
      children.map(async ([dx, dy]) => {
        const raw = await fetchVersaTileRaw(10, x * 2 + dx, y * 2 + dy, signal);
        if (!raw || raw.byteLength === 0) return [] as ExtractedZoneFeature[];
        return extractRescaledLandZones(raw, dx, dy);
      })
    );
    const merged: ExtractedZoneFeature[] = [];
    for (const part of settled) {
      for (let i = 0; i < part.length; i++) merged.push(part[i]);
    }
    return encodeLandLayerMvt(merged);
  }

  return new ArrayBuffer(0);
}

// ============================================================================
// Idempotent Protocol Registration
// ============================================================================

let protocolsRegistered = false;

export function ensureMapProtocols(): void {
  if (typeof window === 'undefined' || protocolsRegistered) return;
  protocolsRegistered = true;

  maplibregl.addProtocol('relief', async (params) => {
    const match = params.url.match(/^relief:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/);
    if (!match) return { data: await getBlankPng() };
    const variant = match[1] as ReliefVariant;
    const z = Number(match[2]);
    const x = Number(match[3]);
    const y = Number(match[4]);
    const data = await renderReliefTilePng(variant, z, x, y);
    return { data };
  });

  maplibregl.addProtocol('vtdense', async (params, abortController) => {
    const match = params.url.match(/^vtdense:\/\/(\d+)\/(\d+)\/(\d+)/);
    if (!match) return { data: new ArrayBuffer(0) };
    const z = Number(match[1]);
    const x = Number(match[2]);
    const y = Number(match[3]);
    const data = await fetchDenseZonesTile(z, x, y, abortController.signal);
    return { data };
  });
}
