/**
 * [INPUT]: 依赖 @vercel/analytics 的 track
 * [OUTPUT]: 对外提供 ExportTelemetry、parseExportFilenameTelemetry、trackEvent、trackPosterDownloadFromFilename 与 trackShareLinkCopied（零 Cookie 轻量转化漏斗埋点）
 * [POS]: lib 的统一产品分析与转化埋点层，收口全部导出下载与工坊分享链接事件，供 exportPackaging 与四大工坊复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { track } from '@vercel/analytics';

export type TelemetryPayload = Record<string, string | number | boolean>;

export interface ExportTelemetry {
  format: 'png' | 'pdf' | 'svg' | 'zip' | 'mp4' | 'webm' | 'gif' | 'json' | 'other';
  workshop: 'flat' | 'mockup' | 'ribbon' | 'triptych' | 'compare' | 'deconstruct' | 'share' | 'project';
  bleed: boolean;
}

/** 从标准化导出文件名解析格式、工坊类型与 3mm 出血标记，零侵入覆盖全站下载漏斗 */
export function parseExportFilenameTelemetry(filename: string): ExportTelemetry {
  const lower = filename.trim().toLowerCase();
  const extMatch = lower.match(/\.([a-z0-9]+)$/);
  const ext = extMatch?.[1] ?? '';
  const format: ExportTelemetry['format'] =
    ext === 'png' ||
    ext === 'pdf' ||
    ext === 'svg' ||
    ext === 'zip' ||
    ext === 'mp4' ||
    ext === 'webm' ||
    ext === 'gif' ||
    ext === 'json'
      ? ext
      : 'other';

  let workshop: ExportTelemetry['workshop'] = 'flat';
  if (lower.endsWith('.everycitymap.json') || lower.includes('-theme-')) {
    workshop = 'project';
  } else if (lower.includes('triptych')) {
    workshop = 'triptych';
  } else if (lower.includes('ribbon')) {
    workshop = 'ribbon';
  } else if (lower.includes('compare')) {
    workshop = 'compare';
  } else if (lower.includes('mockup')) {
    workshop = 'mockup';
  } else if (
    lower.includes('3d') ||
    lower.includes('deconstruct') ||
    lower.includes('-layers.zip') ||
    lower.includes('unfolded')
  ) {
    workshop = 'deconstruct';
  } else if (lower.includes('share') || lower.includes('postcard')) {
    workshop = 'share';
  }

  return {
    format,
    workshop,
    bleed: lower.includes('print-bleed'),
  };
}

/** 安全发送自定义漏斗事件（自动屏蔽 SSR 与广告拦截器异常，绝不阻塞主流程） */
export function trackEvent(name: string, payload?: TelemetryPayload): void {
  if (typeof window === 'undefined') return;
  try {
    track(name, payload);
  } catch {
    // ignore analytics errors in offline/privacy-blocked environments
  }
}

export function trackPosterDownloadFromFilename(filename: string): void {
  const info = parseExportFilenameTelemetry(filename);
  trackEvent('poster_exported', {
    format: info.format,
    workshop: info.workshop,
    bleed: info.bleed,
  });
}

export function trackShareLinkCopied(
  workshop: 'studio' | 'compare' | 'triptych' | 'ribbon' | 'deconstruct',
  citySlug: string
): void {
  trackEvent('share_link_copied', {
    workshop,
    city: citySlug.slice(0, 48),
  });
}
