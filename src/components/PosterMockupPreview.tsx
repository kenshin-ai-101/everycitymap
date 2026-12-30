/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/posterMockupRenderer、@/lib/exportPackaging 与 ./I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 MockupSceneId、FrameFinishId 与 PosterMockupPreview 组件（原图 + 客厅墙面 / 博物馆画廊 / 书桌摆台 3 套实景装裱预览、3 款画框材质切换与一键高清效果图 PNG 下载）
 * [POS]: components 的导出 Step 2 实景装裱预览器，挂载于共享壳层 ExportTierPanel（ExportStep2ModalShell），同时服务平面海报与 3D 剖面海报预览
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useState } from 'react';
import { Download, Frame, Image as ImageIcon, LampDesk, Loader2, Sofa } from 'lucide-react';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import {
  FRAME_STYLES,
  renderPosterMockupPngBlob,
  type FrameFinishId,
  type MockupSceneId,
} from '@/lib/posterMockupRenderer';
import { useI18n } from './I18nProvider';

export type { FrameFinishId, MockupSceneId };

export interface PosterMockupPreviewProps {
  previewUrl: string;
  previewAlt: string;
  heading: string;
  presetName: string;
}

export function PosterMockupPreview({
  previewUrl,
  previewAlt,
  heading,
  presetName,
}: PosterMockupPreviewProps) {
  const { m } = useI18n();
  const [scene, setScene] = useState<MockupSceneId>('flat');
  const [finish, setFinish] = useState<FrameFinishId>('black');
  const [savingMockup, setSavingMockup] = useState(false);

  const frame = FRAME_STYLES[finish];

  const handleDownloadMockup = async () => {
    if (scene === 'flat' || savingMockup) return;
    setSavingMockup(true);
    try {
      const blob = await renderPosterMockupPngBlob({
        previewUrl,
        scene,
        finish,
        heading,
        presetName,
      });
      const slug = heading
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'poster';
      triggerBlobDownload(blob, `everycitymap-${slug}-mockup-${scene}-${finish}.png`);
    } finally {
      setSavingMockup(false);
    }
  };

  const sceneButtons: Array<{
    id: MockupSceneId;
    label: string;
    icon: typeof ImageIcon;
  }> = [
    { id: 'flat', label: m.export.mockupFlat, icon: ImageIcon },
    { id: 'living', label: m.export.mockupLiving, icon: Sofa },
    { id: 'gallery', label: m.export.mockupGallery, icon: Frame },
    { id: 'desk', label: m.export.mockupDesk, icon: LampDesk },
  ];

  const frameButtons: Array<{ id: FrameFinishId; label: string }> = [
    { id: 'black', label: m.export.frameBlack },
    { id: 'oak', label: m.export.frameOak },
    { id: 'walnut', label: m.export.frameWalnut },
  ];

  const renderFramedPoster = (maxHeightClass: string, shadowCss: string) => (
    <div
      className="relative inline-flex transition-all duration-300"
      style={{
        padding: '9px',
        background: `linear-gradient(145deg, ${frame.outerBorder} 0%, ${frame.innerBevel} 100%)`,
        borderRadius: '3px',
        boxShadow: shadowCss,
      }}
    >
      {/* Cotton passe-partout museum mat */}
      <div
        className="relative overflow-hidden"
        style={{
          padding: '10px',
          backgroundColor: frame.matBg,
          boxShadow: 'inset 0 1px 3px rgba(15,23,42,0.16)',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={previewUrl}
          alt={previewAlt}
          className={`block ${maxHeightClass} w-auto max-w-full object-contain`}
          style={{ boxShadow: '0 0 0 1px rgba(15,23,42,0.08)' }}
        />
        {/* Subtle glazed museum acrylic diagonal sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.05) 32%, rgba(255,255,255,0) 56%)',
          }}
        />
      </div>
    </div>
  );

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {/* Scene Stage */}
      {scene === 'flat' && (
        <div
          data-testid="mockup-stage-flat"
          className="flex min-h-[300px] w-full items-center justify-center py-1"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={previewAlt}
            className="max-h-[48vh] max-w-full rounded-[3px] object-contain shadow-[0_12px_36px_rgba(15,23,42,0.14)] ring-1 ring-black/6"
          />
        </div>
      )}

      {scene === 'living' && (
        <div
          data-testid="mockup-stage-living"
          className="relative flex min-h-[330px] w-full flex-col items-center justify-between overflow-hidden rounded-xl border border-black/8 px-6 pt-7 pb-0"
          style={{
            background:
              'linear-gradient(158deg, #f0ebe2 0%, #e4ddd1 54%, #d5ccb9 100%)',
          }}
        >
          {/* Warm window daylight diagonal wash */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(118deg, rgba(255,251,240,0.48) 0%, rgba(255,251,240,0.10) 44%, rgba(55,44,32,0.09) 100%)',
            }}
          />
          {/* Subtle botanical leaf shadow in top-right */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="pointer-events-none absolute -right-4 -top-4 h-36 w-36 opacity-[0.09]"
          >
            <path d="M165,0 C130,38 108,82 88,150 C118,125 148,88 180,52 Z" fill="#2c241b" />
            <path d="M132,0 C104,30 78,60 44,96 C82,82 114,56 150,24 Z" fill="#2c241b" />
          </svg>

          <div className="relative z-10 flex flex-1 items-center justify-center pb-5">
            {renderFramedPoster(
              'max-h-[210px]',
              '0 18px 34px -8px rgba(38,28,18,0.34), 0 6px 14px -4px rgba(38,28,18,0.20)'
            )}
          </div>

          {/* Minimalist walnut credenza & ceramic silhouette */}
          <div className="relative z-10 flex w-full flex-col items-center">
            <div className="flex w-4/5 items-end justify-between px-4">
              <div className="h-7 w-4 rounded-t-full bg-[#c9baa6] shadow-xs" />
              <div className="flex items-end gap-1.5">
                <div className="h-3 w-9 rounded-t-[2px] bg-[#6e5a47]/80" />
                <div className="h-5 w-3.5 rounded-t-full bg-[#ece7de] shadow-xs" />
              </div>
            </div>
            <div
              className="h-11 w-[88%] rounded-t-[3px] border-t border-white/25"
              style={{
                background: 'linear-gradient(180deg, #745136 0%, #5b3e28 100%)',
                boxShadow: '0 -4px 12px rgba(38,28,18,0.12)',
              }}
            />
          </div>
        </div>
      )}

      {scene === 'gallery' && (
        <div
          data-testid="mockup-stage-gallery"
          className="relative flex min-h-[330px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-black/8 px-6 py-8"
          style={{
            background:
              'radial-gradient(ellipse 68% 72% at 50% 16%, #ffffff 0%, #f4f3ef 58%, #e4e2dc 100%)',
          }}
        >
          {/* Overhead museum track light rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 flex -translate-x-1/2 items-center gap-6"
          >
            <div className="h-1.5 w-28 rounded-b-full bg-neutral-800/85 shadow-sm" />
          </div>
          {/* Soft track spotlight beam cone */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 50% 58% at 50% 6%, rgba(255,244,218,0.62) 0%, rgba(255,244,218,0) 72%)',
            }}
          />

          <div className="relative z-10 flex items-end gap-3.5">
            {renderFramedPoster(
              'max-h-[225px]',
              '0 24px 44px -10px rgba(15,23,42,0.28), 0 8px 16px -6px rgba(15,23,42,0.16)'
            )}
            {/* Museum wall exhibition placard */}
            <div className="hidden w-16 rounded-[2px] border border-black/10 bg-white/95 p-1.5 text-[7px] leading-tight text-neutral-600 shadow-xs sm:block">
              <div className="truncate font-semibold text-neutral-900">{heading}</div>
              <div className="mt-0.5 truncate text-[6px] text-neutral-400">{presetName}</div>
              <div className="mt-1 h-px w-5 bg-neutral-200" />
              <div className="mt-0.5 text-[6px] text-neutral-400">Archival Print</div>
            </div>
          </div>

          {/* Subtle gallery floor baseboard */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-5 border-t border-black/6 bg-[#dddad2]/70"
          />
        </div>
      )}

      {scene === 'desk' && (
        <div
          data-testid="mockup-stage-desk"
          className="relative flex min-h-[330px] w-full flex-col items-center justify-end overflow-hidden rounded-xl border border-black/8 pt-7"
          style={{
            background:
              'linear-gradient(180deg, #ede9e2 0%, #e4dfd6 68%, #d2c8ba 100%)',
          }}
        >
          {/* Framed print resting slightly back on sunlit desk */}
          <div className="relative z-10 mb-[-6px] flex items-end justify-center">
            {renderFramedPoster(
              'max-h-[212px]',
              '0 14px 20px -4px rgba(40,28,16,0.34), 0 4px 8px rgba(40,28,16,0.20)'
            )}
          </div>

          {/* Warm oak desktop plane + contact shadow */}
          <div
            className="relative z-0 flex h-16 w-full items-center justify-between border-t border-[#b89266]/60 px-6"
            style={{
              background:
                'linear-gradient(180deg, #d7b68a 0%, #c79f6d 55%, #b68c58 100%)',
            }}
          >
            {/* Contact shadow under frame base */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 h-3 w-48 -translate-x-1/2 rounded-full bg-black/22 blur-sm"
            />
            <div className="h-2.5 w-16 rounded-[2px] bg-[#f7f4ee]/90 shadow-xs" />
            <div className="h-4 w-4 rounded-full border-2 border-[#f7f4ee]/85 bg-[#4a3525]/85 shadow-xs" />
          </div>
        </div>
      )}

      {/* Scene & Frame Finish Controls */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-neutral-100/90 p-0.5">
          {sceneButtons.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-testid={`mockup-scene-${id}`}
              onClick={() => setScene(id)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                scene === id
                  ? 'bg-neutral-950 text-white shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {scene !== 'flat' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1">
              {frameButtons.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`mockup-frame-${id}`}
                  onClick={() => setFinish(id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                    finish === id
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-black/12 bg-white text-neutral-600 hover:border-black/28'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: FRAME_STYLES[id].swatch }}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={savingMockup}
              data-testid="download-mockup-png-btn"
              onClick={() => void handleDownloadMockup()}
              className="inline-flex items-center gap-1 rounded-full border border-neutral-950/15 bg-neutral-950 px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {savingMockup ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Download className="h-2.5 w-2.5" />
              )}
              <span>{savingMockup ? m.export.downloadingMockup : m.export.downloadMockup}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
