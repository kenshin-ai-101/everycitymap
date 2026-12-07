/**
 * [INPUT]: 无外部依赖，纯 TypedArray 运算
 * [OUTPUT]: 对外提供 protobuf 原语（readVarint/skipField/zigzag/unzigzag/writeVarint/writeBytesField）、
 *           decodeMvtLayer（读取单个图层的要素与属性）、encodeMvtLayer（编码点/线/面要素）、MvtFeature 类型
 * [POS]: lib 的零依赖 MVT v2 编解码器；mapProtocols 的 vtdense 拼接与 thematic 的 food/contour 协议共用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export function readVarint(buf: Uint8Array, pos: { i: number }): number {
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

export function skipField(buf: Uint8Array, pos: { i: number }, wireType: number) {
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

export function unzigzag(n: number): number {
  return (n >>> 1) ^ -(n & 1);
}

export function zigzag(n: number): number {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

export function writeVarint(out: number[], v: number) {
  let n = v >>> 0;
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
}

export function writeBytesField(out: number[], fieldNum: number, payload: Uint8Array | number[]) {
  writeVarint(out, (fieldNum << 3) | 2);
  writeVarint(out, payload.length);
  for (let i = 0; i < payload.length; i++) out.push(payload[i]);
}

/* ========================================================================
 * 通用图层编解码
 * 只覆盖本项目需要的子集：字符串/数值属性 + 原始 geometry 命令流。
 * geometry 保持 MVT 命令编码（MoveTo/LineTo/ClosePath + zigzag 增量），
 * 由调用方用 decodePointGeometry / encodeLineGeometry 等辅助函数解释。
 * ======================================================================== */

export type MvtValue = string | number;

export interface MvtFeature {
  /** 1 = Point, 2 = LineString, 3 = Polygon */
  type: 1 | 2 | 3;
  geometry: number[];
  props: Record<string, MvtValue>;
}

export interface DecodedMvtLayer {
  extent: number;
  features: MvtFeature[];
}

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

function readValue(buf: Uint8Array): MvtValue {
  const pos = { i: 0 };
  while (pos.i < buf.length) {
    const tag = readVarint(buf, pos);
    const field = tag >> 3;
    const wt = tag & 7;
    if (field === 1 && wt === 2) {
      const len = readVarint(buf, pos);
      const s = textDecoder.decode(buf.subarray(pos.i, pos.i + len));
      pos.i += len;
      return s;
    }
    if (field === 2 && wt === 5) {
      const v = new DataView(buf.buffer, buf.byteOffset + pos.i, 4).getFloat32(0, true);
      pos.i += 4;
      return v;
    }
    if (field === 3 && wt === 1) {
      const v = new DataView(buf.buffer, buf.byteOffset + pos.i, 8).getFloat64(0, true);
      pos.i += 8;
      return v;
    }
    if ((field === 4 || field === 5) && wt === 0) return readVarint(buf, pos);
    if (field === 6 && wt === 0) return unzigzag(readVarint(buf, pos));
    if (field === 7 && wt === 0) return readVarint(buf, pos);
    skipField(buf, pos, wt);
  }
  return '';
}

function readPacked(buf: Uint8Array, pos: { i: number }): number[] {
  const len = readVarint(buf, pos);
  const end = pos.i + len;
  const out: number[] = [];
  while (pos.i < end) out.push(readVarint(buf, pos));
  return out;
}

/** 读取瓦片中名为 layerName 的图层；不存在时返回 null */
export function decodeMvtLayer(tile: ArrayBuffer, layerName: string): DecodedMvtLayer | null {
  const buf = new Uint8Array(tile);
  const pos = { i: 0 };
  while (pos.i < buf.length) {
    const tag = readVarint(buf, pos);
    if (tag >> 3 !== 3 || (tag & 7) !== 2) {
      skipField(buf, pos, tag & 7);
      continue;
    }
    const len = readVarint(buf, pos);
    const layer = buf.subarray(pos.i, pos.i + len);
    pos.i += len;

    // 先扫一遍拿到 name / keys / values / extent，再解析要素
    const lp = { i: 0 };
    let name = '';
    let extent = 4096;
    const keys: string[] = [];
    const values: MvtValue[] = [];
    const rawFeatures: Uint8Array[] = [];
    while (lp.i < layer.length) {
      const t = readVarint(layer, lp);
      const f = t >> 3;
      const wt = t & 7;
      if (wt === 2) {
        const l = readVarint(layer, lp);
        const chunk = layer.subarray(lp.i, lp.i + l);
        lp.i += l;
        if (f === 1) name = textDecoder.decode(chunk);
        else if (f === 2) rawFeatures.push(chunk);
        else if (f === 3) keys.push(textDecoder.decode(chunk));
        else if (f === 4) values.push(readValue(chunk));
      } else if (f === 5 && wt === 0) {
        extent = readVarint(layer, lp);
      } else {
        skipField(layer, lp, wt);
      }
    }
    if (name !== layerName) continue;

    const features: MvtFeature[] = [];
    for (const fb of rawFeatures) {
      const fp = { i: 0 };
      let type: 1 | 2 | 3 = 1;
      let tags: number[] = [];
      let geometry: number[] = [];
      while (fp.i < fb.length) {
        const t = readVarint(fb, fp);
        const f = t >> 3;
        const wt = t & 7;
        if (f === 2 && wt === 2) tags = readPacked(fb, fp);
        else if (f === 3 && wt === 0) type = readVarint(fb, fp) as 1 | 2 | 3;
        else if (f === 4 && wt === 2) geometry = readPacked(fb, fp);
        else skipField(fb, fp, wt);
      }
      const props: Record<string, MvtValue> = {};
      for (let k = 0; k + 1 < tags.length; k += 2) {
        const key = keys[tags[k]];
        const val = values[tags[k + 1]];
        if (key !== undefined && val !== undefined) props[key] = val;
      }
      features.push({ type, geometry, props });
    }
    return { extent, features };
  }
  return null;
}

/** 把点要素的 geometry 命令流解码为 [x, y] 列表（MultiPoint 亦适用） */
export function decodePointGeometry(geometry: number[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let x = 0;
  let y = 0;
  let i = 0;
  while (i < geometry.length) {
    const cmd = geometry[i] & 7;
    const count = geometry[i] >> 3;
    i++;
    if (cmd === 1 || cmd === 2) {
      for (let c = 0; c < count && i + 1 < geometry.length; c++) {
        x += unzigzag(geometry[i]);
        y += unzigzag(geometry[i + 1]);
        i += 2;
        if (cmd === 1) pts.push([x, y]);
      }
    }
  }
  return pts;
}

export function encodePointGeometry(x: number, y: number): number[] {
  return [(1 & 7) | (1 << 3), zigzag(Math.round(x)), zigzag(Math.round(y))];
}

/** 折线 → MoveTo + LineTo 命令流（坐标需已在 extent 空间内，自动去除零长度增量） */
export function encodeLineGeometry(points: Array<[number, number]>): number[] {
  if (points.length < 2) return [];
  const out: number[] = [];
  let cx = Math.round(points[0][0]);
  let cy = Math.round(points[0][1]);
  out.push((1 & 7) | (1 << 3), zigzag(cx), zigzag(cy));
  const deltas: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const nx = Math.round(points[i][0]);
    const ny = Math.round(points[i][1]);
    const dx = nx - cx;
    const dy = ny - cy;
    if (dx === 0 && dy === 0) continue;
    deltas.push(zigzag(dx), zigzag(dy));
    cx = nx;
    cy = ny;
  }
  if (deltas.length === 0) return [];
  out.push((2 & 7) | ((deltas.length / 2) << 3), ...deltas);
  return out;
}

/** 编码单图层瓦片；属性值按类型写入 string_value / double_value */
export function encodeMvtLayer(
  layerName: string,
  features: MvtFeature[],
  extent = 4096
): ArrayBuffer {
  if (features.length === 0) return new ArrayBuffer(0);

  const keyIdx = new Map<string, number>();
  const keys: string[] = [];
  const valIdx = new Map<string, number>();
  const values: MvtValue[] = [];
  const idxOfKey = (k: string) => {
    let i = keyIdx.get(k);
    if (i === undefined) {
      i = keys.length;
      keys.push(k);
      keyIdx.set(k, i);
    }
    return i;
  };
  const idxOfVal = (v: MvtValue) => {
    const id = `${typeof v}:${v}`;
    let i = valIdx.get(id);
    if (i === undefined) {
      i = values.length;
      values.push(v);
      valIdx.set(id, i);
    }
    return i;
  };

  const featureMsgs: number[][] = [];
  for (const f of features) {
    if (f.geometry.length === 0) continue;
    const msg: number[] = [];
    const tags: number[] = [];
    for (const [k, v] of Object.entries(f.props)) {
      writeVarint(tags, idxOfKey(k));
      writeVarint(tags, idxOfVal(v));
    }
    if (tags.length) writeBytesField(msg, 2, tags);
    writeVarint(msg, (3 << 3) | 0);
    writeVarint(msg, f.type);
    const geom: number[] = [];
    for (const g of f.geometry) writeVarint(geom, g);
    writeBytesField(msg, 4, geom);
    featureMsgs.push(msg);
  }
  if (featureMsgs.length === 0) return new ArrayBuffer(0);

  const layer: number[] = [];
  writeVarint(layer, (15 << 3) | 0);
  writeVarint(layer, 2);
  writeBytesField(layer, 1, textEncoder.encode(layerName));
  writeVarint(layer, (5 << 3) | 0);
  writeVarint(layer, extent);
  for (const msg of featureMsgs) writeBytesField(layer, 2, msg);
  for (const k of keys) writeBytesField(layer, 3, textEncoder.encode(k));
  for (const v of values) {
    const vm: number[] = [];
    if (typeof v === 'string') {
      writeBytesField(vm, 1, textEncoder.encode(v));
    } else {
      writeVarint(vm, (3 << 3) | 1);
      const b = new Uint8Array(8);
      new DataView(b.buffer).setFloat64(0, v, true);
      for (const byte of b) vm.push(byte);
    }
    writeBytesField(layer, 4, vm);
  }

  const tile: number[] = [];
  writeBytesField(tile, 3, layer);
  return new Uint8Array(tile).buffer;
}
