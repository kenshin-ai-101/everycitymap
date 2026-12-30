/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/ja.core、./locales/ja.catalog 分片
 * [OUTPUT]: 对外提供 ja 完整日文字典
 * [POS]: i18n 的 ja 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { jaCore } from './locales/ja.core';
import { jaCatalog } from './locales/ja.catalog';

export const ja: Messages = {
  ...jaCore,
  ...jaCatalog,
};
