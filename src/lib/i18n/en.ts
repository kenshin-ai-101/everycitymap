/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/en.core、./locales/en.catalog 分片
 * [OUTPUT]: 对外提供 en 完整英文字典
 * [POS]: i18n 的 en 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { enCore } from './locales/en.core';
import { enCatalog } from './locales/en.catalog';

export const en: Messages = {
  ...enCore,
  ...enCatalog,
};
