/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/de.core、./locales/de.catalog 分片
 * [OUTPUT]: 对外提供 de 完整德文字典
 * [POS]: i18n 的 de 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { deCore } from './locales/de.core';
import { deCatalog } from './locales/de.catalog';

export const de: Messages = {
  ...deCore,
  ...deCatalog,
};
