/**
 * [INPUT]: 依赖 ./themes 的 DECONSTRUCT_LAYERS（层数）
 * [OUTPUT]: 对外提供 SECTION_CENTER、SECTION_GAP_SCALE、STACK/CASCADE_CAMERA_DISTANCE、CASCADE_PLATE_SCALE、chooseSectionGrid
 * [POS]: lib 的城市剖面几何：3D 堆叠/层叠常量（DeconstructView）与展开网格（deconstructPoster、exportEngine 图集）；
 *        所有量都由层数推导，增删分层无需再改 3D 代码
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { DECONSTRUCT_LAYERS } from './themes';

const N = DECONSTRUCT_LAYERS.length;

/** 堆叠中心索引：板 i 的垂直位置 = (i - SECTION_CENTER) × gap */
export const SECTION_CENTER = (N - 1) / 2;

/**
 * 层间距压缩系数（以 6 层为基准 = 1）。取平方根而非线性 5/(N-1)：
 * 层数增加时总高度按 √ 增长而非线性，既不让相机被迫拉得太远，也保留足够的层间呼吸感
 */
export const SECTION_GAP_SCALE = Math.sqrt(5 / Math.max(1, N - 1));

/** 相机距离随剖面总高度增长（6 层时分别为 8.65 / 8.9） */
const HEIGHT_GROWTH = ((N - 1) * SECTION_GAP_SCALE) / 5;
export const STACK_CAMERA_DISTANCE = 8.65 * (0.72 + 0.28 * HEIGHT_GROWTH);
export const CASCADE_CAMERA_DISTANCE = 8.9 * (0.72 + 0.28 * HEIGHT_GROWTH);

/** 层叠（cascade）模式下单板缩放：层数越多板越小，避免横向溢出 */
export const CASCADE_PLATE_SCALE = 0.78 * Math.min(1, Math.sqrt(6 / N));

/* ========================================================================
 * 展开（Unfold）网格：枚举列数打分，取最优；末行居中
 * 分数 = |ln(网格宽高比 / 画幅宽高比)|（图板为 4:3） + 0.1 × 空格数 + 末行不足半行时 0.5
 * 层数变化时无需改规则
 * ======================================================================== */
export interface SectionGrid {
  cols: number;
  rows: number;
  /** 第 i 张图板所在列（末行不满时整体居中，可为小数） */
  colOf: (i: number) => number;
  rowOf: (i: number) => number;
}

const PLATE_ASPECT = 4 / 3;

export function chooseSectionGrid(count: number, aspect: number): SectionGrid {
  const n = Math.max(1, count);
  let cols = 1;
  let best = Infinity;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    const empty = c * r - n;
    const lastRow = n - (r - 1) * c;
    const score =
      Math.abs(Math.log((c * PLATE_ASPECT) / r / Math.max(0.1, aspect))) +
      0.1 * empty +
      (lastRow < c / 2 ? 0.5 : 0);
    if (score < best - 1e-9) {
      best = score;
      cols = c;
    }
  }
  const rows = Math.ceil(n / cols);
  const lastRowOffset = (cols - (n - (rows - 1) * cols)) / 2;
  return {
    cols,
    rows,
    rowOf: (i) => Math.floor(i / cols),
    colOf: (i) => (Math.floor(i / cols) === rows - 1 ? (i % cols) + lastRowOffset : i % cols),
  };
}
