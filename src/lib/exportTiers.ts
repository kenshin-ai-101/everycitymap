/**
 * [INPUT]: 依赖 ./types 的 ExportPreset
 * [OUTPUT]: 对外提供 ExportTier、TIER_HAS_SIGNATURE、computeTierDims
 * [POS]: lib 的导出档位规则（对齐 everycitymap.com），ExportStudioOverlay（平面）与 DeconstructView（3D 剖面）共用；
 *        三档画面内容一致（取景框决定范围），差异只在分辨率与签名水印
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ExportPreset } from './types';

export type ExportTier = '1080p' | 'print' | '8k';

/** 只有免费的社交预览档带 everycitymap.com 签名 */
export const TIER_HAS_SIGNATURE: Record<ExportTier, boolean> = {
  '1080p': true,
  print: false,
  '8k': false,
};

const MAX_EDGE = 8000;

function fitLongEdge(w: number, h: number, longEdge: number) {
  const s = longEdge / Math.max(1, w, h);
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

/**
 * 参考站规则：
 *   社交预览：平面长边 ≤ 1080（只缩不放）；3D 剖面社交预设用原生尺寸，其余长边 1600
 *   单城高清：带 dpi 的印刷预设用原生像素（上限 8000），其余长边 6400
 *   全城通享：长边 8000
 * width/height 为已应用横竖切换的画幅
 */
export function computeTierDims(
  preset: Pick<ExportPreset, 'category' | 'dpi'>,
  width: number,
  height: number,
  surface: 'flat' | 'section'
): Record<ExportTier, { width: number; height: number }> {
  const nativeMax = Math.max(width, height);
  const free =
    surface === 'flat'
      ? fitLongEdge(width, height, Math.min(nativeMax, 1080))
      : preset.category === 'social'
        ? { width, height }
        : fitLongEdge(width, height, 1600);
  const print = preset.dpi
    ? fitLongEdge(width, height, Math.min(nativeMax, MAX_EDGE))
    : fitLongEdge(width, height, 6400);
  return { '1080p': free, print, '8k': fitLongEdge(width, height, MAX_EDGE) };
}
