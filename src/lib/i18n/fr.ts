/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/fr.core、./locales/fr.catalog 分片
 * [OUTPUT]: 对外提供 fr 完整法文字典
 * [POS]: i18n 的 fr 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { frCore } from './locales/fr.core';
import { frCatalog } from './locales/fr.catalog';

export const fr: Messages = {
  ...frCore,
  ...frCatalog,
};
