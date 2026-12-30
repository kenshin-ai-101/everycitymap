/**
 * [INPUT]: 依赖 ./types 的 Messages 与 ./locales/zh-CN.core、./locales/zh-CN.catalog 分片
 * [OUTPUT]: 对外提供 zhCN 完整简体中文字典
 * [POS]: i18n 的 zh-CN 聚合入口，由 runtime.ts 按需动态导入（en 为默认静态包）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Messages } from './types';
import { zhCNCore } from './locales/zh-CN.core';
import { zhCNCatalog } from './locales/zh-CN.catalog';

export const zhCN: Messages = {
  ...zhCNCore,
  ...zhCNCatalog,
};
