/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/customThemeJson、@/lib/themes、@/lib/exportPackaging 的 triggerBlobDownload、@/lib/types 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ThemeJsonModal 组件，支持当前主题 JSON 导出/复制/链接分享与自定义 JSON（含 maptoposter 格式）导入校验生效
 * [POS]: components 的自定义 JSON 主题导入导出弹窗，由 StudioWorkspace 主题面板打开
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, Code2, Copy, Download, Link2, Upload, X } from 'lucide-react';
import {
  buildThemeShareUrl,
  exportThemeToJson,
  parseCustomThemeJson,
} from '@/lib/customThemeJson';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import type { ThemeColorTriplet, ThemeId } from '@/lib/types';
import { useI18n } from './I18nProvider';

export interface ThemeJsonModalProps {
  open: boolean;
  onClose: () => void;
  themeId: ThemeId;
  activeColors: ThemeColorTriplet;
  isDarkUi: boolean;
  shareBaseUrl: string;
  onApplyImportedTheme: (baseTheme: ThemeId, colors: ThemeColorTriplet, name: string) => void;
}

export function ThemeJsonModal({
  open,
  onClose,
  themeId,
  activeColors,
  isDarkUi,
  shareBaseUrl,
  onApplyImportedTheme,
}: ThemeJsonModalProps) {
  const { m, fmt } = useI18n();
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [customName, setCustomName] = useState('');
  const [importText, setImportText] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exportedJson = useMemo(
    () => exportThemeToJson(themeId, activeColors, customName || undefined),
    [themeId, activeColors, customName]
  );

  const parsedImport = useMemo(
    () => (importText.trim() ? parseCustomThemeJson(importText) : null),
    [importText]
  );

  if (!open) return null;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleCopyShareLink = async () => {
    const url = buildThemeShareUrl(shareBaseUrl, themeId, activeColors);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportedJson], { type: 'application/json;charset=utf-8' });
    const slug = (customName.trim() || themeId).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    triggerBlobDownload(blob, `everycitymap-theme-${slug}.json`);
  };

  const handleUploadFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportText(reader.result);
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={m.studio.themeJsonTitle}
        data-testid="theme-json-modal"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl ${
          isDarkUi
            ? 'border-white/15 bg-[#12161f] text-white'
            : 'border-black/10 bg-white text-neutral-950'
        }`}
      >
        <div className="flex items-center justify-between border-b border-current/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Code2 className="h-4 w-4 opacity-75" />
            <span>{m.studio.themeJsonTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 opacity-60 hover:bg-current/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-3.5">
          <div
            className={`grid grid-cols-2 gap-1 rounded-xl p-1 text-xs ${
              isDarkUi ? 'bg-white/8' : 'bg-neutral-100'
            }`}
          >
            <button
              type="button"
              data-testid="theme-json-tab-export"
              onClick={() => setTab('export')}
              className={`rounded-lg py-1.5 font-semibold transition ${
                tab === 'export'
                  ? isDarkUi
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-950 text-white'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {m.studio.themeJsonExportTab}
            </button>
            <button
              type="button"
              data-testid="theme-json-tab-import"
              onClick={() => setTab('import')}
              className={`rounded-lg py-1.5 font-semibold transition ${
                tab === 'import'
                  ? isDarkUi
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-950 text-white'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {m.studio.themeJsonImportTab}
            </button>
          </div>
        </div>

        {tab === 'export' ? (
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="flex items-center gap-1">
                  {activeColors.map((hex, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-full ring-1 ring-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <span className="font-semibold">{m.themes[themeId].name}</span>
              </div>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={`${m.themes[themeId].name} Custom`}
                maxLength={40}
                className={`w-44 rounded-lg border px-2.5 py-1 text-xs outline-none ${
                  isDarkUi
                    ? 'border-white/15 bg-white/6 text-white placeholder:text-white/40'
                    : 'border-black/12 bg-neutral-50 text-neutral-950'
                }`}
              />
            </div>

            <pre
              data-testid="theme-json-output"
              className={`max-h-52 overflow-auto rounded-xl border p-3 font-mono text-[11px] leading-relaxed ${
                isDarkUi
                  ? 'border-white/10 bg-black/40 text-emerald-200'
                  : 'border-black/10 bg-neutral-50 text-neutral-800'
              }`}
            >
              {exportedJson}
            </pre>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="theme-json-copy-btn"
                onClick={() => void handleCopyJson()}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                {copiedJson ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedJson ? m.studio.themeJsonCopied : m.studio.themeJsonCopy}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                  isDarkUi
                    ? 'border-white/15 hover:bg-white/10'
                    : 'border-black/14 hover:bg-neutral-100'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{m.studio.themeJsonDownload}</span>
              </button>
              <button
                type="button"
                data-testid="theme-json-share-link-btn"
                onClick={() => void handleCopyShareLink()}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                  isDarkUi
                    ? 'border-white/15 hover:bg-white/10'
                    : 'border-black/14 hover:bg-neutral-100'
                }`}
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>
                  {copiedLink ? m.studio.themeJsonLinkCopied : m.studio.themeJsonCopyLink}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-2 text-[11px] opacity-70">
              <span>{m.studio.themeJsonFormatHint}</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-current/20 px-2.5 py-1 font-medium hover:bg-current/10"
              >
                <Upload className="h-3 w-3" />
                <span>{m.studio.themeJsonUploadFile}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleUploadFile(e.target.files?.[0])}
              />
            </div>

            <textarea
              data-testid="theme-json-import-input"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={7}
              placeholder={m.studio.themeJsonPastePlaceholder}
              className={`w-full rounded-xl border p-3 font-mono text-[11px] leading-relaxed outline-none ${
                isDarkUi
                  ? 'border-white/15 bg-black/35 text-white placeholder:text-white/35 focus:border-white/40'
                  : 'border-black/12 bg-neutral-50 text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950'
              }`}
            />

            {parsedImport && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  parsedImport.ok
                    ? isDarkUi
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-emerald-500/35 bg-emerald-50 text-emerald-900'
                    : isDarkUi
                      ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                      : 'border-rose-500/35 bg-rose-50 text-rose-900'
                }`}
              >
                {parsedImport.ok ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        {parsedImport.colors.map((hex, idx) => (
                          <span
                            key={idx}
                            className="h-3.5 w-3.5 rounded-full ring-1 ring-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="font-semibold">{parsedImport.name}</span>
                      <span className="opacity-70">
                        · {m.themes[parsedImport.baseTheme].shortName}
                      </span>
                    </div>
                    <span className="rounded-full bg-current/12 px-2 py-0.5 font-mono text-[10px]">
                      {parsedImport.format}
                    </span>
                  </div>
                ) : (
                  <span>{fmt(m.studio.themeJsonInvalid, { reason: parsedImport.error })}</span>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-3.5 py-2 text-xs font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
              >
                {m.common.cancel}
              </button>
              <button
                type="button"
                data-testid="theme-json-apply-btn"
                disabled={!parsedImport?.ok}
                onClick={() => {
                  if (!parsedImport?.ok) return;
                  onApplyImportedTheme(
                    parsedImport.baseTheme,
                    parsedImport.colors,
                    parsedImport.name
                  );
                  onClose();
                }}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                  isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                {m.studio.themeJsonApply}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
