/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/es.core、./locales/es.catalog 分片
 * [OUTPUT]: 对外提供 es 完整西班牙文字典
 * [POS]: i18n 的 es 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { esCore } from './locales/es.core';
import { esCatalog } from './locales/es.catalog';

export const es: Messages = {
  ...esCore,
  ...esCatalog,
};
