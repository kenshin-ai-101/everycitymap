/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/zh-TW.core、./locales/zh-TW.catalog 分片
 * [OUTPUT]: 对外提供 zhTW 完整繁体中文字典
 * [POS]: i18n 的 zh-TW 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { zhTWCore } from './locales/zh-TW.core';
import { zhTWCatalog } from './locales/zh-TW.catalog';

export const zhTW: Messages = {
  ...zhTWCore,
  ...zhTWCatalog,
};
