/**
 * [INPUT]: 依赖 @/lib/holidayFrames 的 HOLIDAY_THEMES、getGiftMarkSymbol 及画框/礼物标记类型，依赖 @/lib/posterTypography 的脚本感知标题排版
 * [OUTPUT]: 导出 HolidayCardOverlay，渲染节日画框的 DOM 实时预览（作品内容不随界面语言切换）
 * [POS]: components 的节日画框预览覆盖层，被 ExportStudioOverlay 与 DeconstructView 构图步骤共用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  getGiftMarkSymbol,
  HOLIDAY_THEMES,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { isLatinScript, posterTitleText } from '@/lib/posterTypography';

interface HolidayCardOverlayProps {
  frameId: Exclude<HolidayFrameId, 'none'>;
  cityName: string;
  showCityName: boolean;
  greeting: string;
  coordinatesText: string;
  showCoordinates: boolean;
  giftMark: GiftMarkId;
}

function SvgSnowflake({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
      <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5M4.5 9.5L7 12l-2.5 2.5M19.5 9.5L17 12l2.5 2.5" />
    </svg>
  );
}

function SvgFourPointStar({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 1.5L14.2 9.8L22.5 12L14.2 14.2L12 22.5L9.8 14.2L1.5 12L9.8 9.8Z"
        fill={color}
      />
    </svg>
  );
}

function SvgPineTree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 44" className={className} aria-hidden="true">
      <rect x="15.5" y="36" width="5" height="7" rx="1" fill="#8b5a2b" />
      <polygon points="18,17 4,37 32,37" fill="#166534" />
      <polygon points="18,11 7,28 29,28" fill="#15803d" />
      <polygon points="18,5 10,19 26,19" fill="#22c55e" />
      <circle cx="14" cy="24" r="1.7" fill="#ef4444" />
      <circle cx="22" cy="29" r="1.7" fill="#fbbf24" />
      <circle cx="19" cy="17" r="1.4" fill="#ef4444" />
      <path
        d="M18 0.5L19.1 3.6L22.2 4.5L19.1 5.4L18 8.5L16.9 5.4L13.8 4.5L16.9 3.6Z"
        fill="#eab308"
      />
    </svg>
  );
}

function SvgHollySprig({
  className,
  flip,
}: {
  className?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 36 24"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <path
        d="M18 13 C12 4, 4 5, 2 11 C7 14, 12 16, 18 13 Z"
        fill="#15803d"
      />
      <path
        d="M18 13 C24 4, 32 5, 34 11 C29 14, 24 16, 18 13 Z"
        fill="#16a34a"
      />
      <circle cx="18" cy="11.5" r="2.7" fill="#dc2626" />
      <circle cx="15.2" cy="15" r="2.5" fill="#dc2626" />
      <circle cx="20.8" cy="15" r="2.5" fill="#dc2626" />
      <circle cx="17.2" cy="10.7" r="0.7" fill="#ffffff" fillOpacity="0.6" />
    </svg>
  );
}

function SvgRibbonBell({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden="true">
      <path d="M20 12 C12 3, 5 6, 4 12 C10 14, 15 15, 20 12 Z" fill="#15803d" />
      <path d="M20 12 C28 3, 35 6, 36 12 C30 14, 25 15, 20 12 Z" fill="#16a34a" />
      <ellipse cx="14" cy="9" rx="5.5" ry="3.2" transform="rotate(-14 14 9)" fill="#e11d48" />
      <ellipse cx="26" cy="9" rx="5.5" ry="3.2" transform="rotate(14 26 9)" fill="#e11d48" />
      <circle cx="20" cy="18" r="5" fill="#eab308" />
      <circle cx="18.3" cy="16.4" r="1.5" fill="#fef08a" />
      <circle cx="20" cy="9.5" r="2.8" fill="#be123c" />
    </svg>
  );
}

/**
 * Transparent-center Holiday Card Frame overlay mounted directly inside the Step 1 Download
 * framing cutout box so users can drag/rotate/zoom the live 3D city-section stack underneath while
 * previewing Pure Gold / Pine Snow / Berry Bell / Ice Gold card borders in real time.
 */
export function HolidayCardOverlay({
  frameId,
  cityName,
  showCityName,
  greeting,
  coordinatesText,
  showCoordinates,
  giftMark,
}: HolidayCardOverlayProps) {
  const meta = HOLIDAY_THEMES[frameId];
  const markSym = getGiftMarkSymbol(giftMark);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Top mat strip */}
      <div
        className="absolute inset-x-0 top-0 h-[7.2%]"
        style={{ backgroundColor: meta.bgTop }}
      />
      {/* Left mat strip */}
      <div
        className="absolute bottom-[14.5%] left-0 top-[7.2%] w-[6.8%]"
        style={{
          background: `linear-gradient(to bottom, ${meta.bgTop}, ${meta.bgBottom})`,
        }}
      />
      {/* Right mat strip */}
      <div
        className="absolute bottom-[14.5%] right-0 top-[7.2%] w-[6.8%]"
        style={{
          background: `linear-gradient(to bottom, ${meta.bgTop}, ${meta.bgBottom})`,
        }}
      />
      {/* Bottom mat footer strip */}
      <div
        className="absolute inset-x-0 bottom-0 h-[14.5%]"
        style={{ backgroundColor: meta.bgBottom }}
      />

      {/* Crisp inner white frame around the live 3D map window */}
      <div
        className="absolute bottom-[14.5%] left-[6.8%] right-[6.8%] top-[7.2%] border-[3px] border-white shadow-[0_0_0_1px_rgba(0,0,0,0.06)]"
      />

      {/* Outer decorative border line(s) */}
      <div
        className="absolute inset-[2.2%] border-[1.5px]"
        style={{ borderColor: meta.borderOuter }}
      />
      {(frameId === 'pure-gold' || frameId === 'ice-gold') && (
        <div
          className="absolute inset-[3.1%] border"
          style={{ borderColor: meta.borderInner }}
        />
      )}

      {/* Theme-Specific Top Ornaments */}
      {frameId === 'pure-gold' && (
        <>
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute left-[4.4%] top-[2.6%] h-4 w-4"
          />
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute right-[4.4%] top-[2.6%] h-4 w-4"
          />
          <div className="absolute left-1/2 top-[2.2%] flex -translate-x-1/2 items-center gap-6">
            <SvgSnowflake color={meta.snowflakeColor} className="h-2.5 w-2.5 opacity-80" />
            <SvgFourPointStar
              color={meta.accent}
              className="h-5 w-5 drop-shadow-[0_0_6px_rgba(212,166,58,0.6)]"
            />
            <SvgSnowflake color={meta.snowflakeColor} className="h-2.5 w-2.5 opacity-80" />
          </div>
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute bottom-[3.2%] left-[4.4%] h-4 w-4"
          />
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute bottom-[3.2%] right-[4.4%] h-4 w-4"
          />
          <SvgFourPointStar
            color={meta.accent}
            className="absolute bottom-[7.8%] left-[10%] h-3 w-3 opacity-85"
          />
          <SvgFourPointStar
            color={meta.accent}
            className="absolute bottom-[7.8%] right-[10%] h-3 w-3 opacity-85"
          />
        </>
      )}

      {frameId === 'pine-snow' && (
        <>
          {/* Curved festive fairy string lights across top bar */}
          <svg
            viewBox="0 0 400 28"
            preserveAspectRatio="none"
            className="absolute inset-x-[3%] top-[2.2%] h-[5.2%] w-[94%]"
            aria-hidden="true"
          >
            <path
              d="M4 4 Q200 22 396 4"
              fill="none"
              stroke="rgba(22,101,52,0.4)"
              strokeWidth="1.2"
            />
            {[
              [28, 8.5, '#f59e0b'],
              [72, 11.5, '#10b981'],
              [118, 13.5, '#ef4444'],
              [162, 14.5, '#fbbf24'],
              [200, 14.8, '#14b8a6'],
              [238, 14.5, '#f43f5e'],
              [282, 13.5, '#22c55e'],
              [328, 11.5, '#f59e0b'],
              [372, 8.5, '#10b981'],
            ].map(([cx, cy, col], idx) => (
              <g key={idx}>
                <circle cx={cx as number} cy={cy as number} r="6.5" fill={col as string} fillOpacity="0.25" />
                <circle cx={cx as number} cy={cy as number} r="2.8" fill={col as string} />
              </g>
            ))}
          </svg>
          <SvgPineTree className="absolute bottom-[3.0%] left-[4.4%] h-8 w-7" />
          <SvgPineTree className="absolute bottom-[3.0%] right-[4.4%] h-8 w-7" />
        </>
      )}

      {frameId === 'berry-bell' && (
        <>
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute left-[4.8%] top-[2.6%] h-4 w-4"
          />
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute right-[4.8%] top-[2.6%] h-4 w-4"
          />
          <SvgRibbonBell className="absolute left-1/2 top-[1.8%] h-6 w-9 -translate-x-1/2" />
          <SvgHollySprig className="absolute bottom-[3.4%] left-[4.6%] h-5 w-8" />
          <SvgHollySprig flip className="absolute bottom-[3.4%] right-[4.6%] h-5 w-8" />
        </>
      )}

      {frameId === 'ice-gold' && (
        <>
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute left-[4.8%] top-[2.6%] h-4 w-4"
          />
          <SvgSnowflake
            color={meta.snowflakeColor}
            className="absolute right-[4.8%] top-[2.6%] h-4 w-4"
          />
          <div className="absolute left-1/2 top-[2.1%] flex -translate-x-1/2 items-center gap-3">
            <SvgHollySprig className="h-3.5 w-5" />
            <SvgFourPointStar
              color={meta.accent}
              className="h-5 w-5 drop-shadow-[0_0_6px_rgba(234,179,8,0.6)]"
            />
            <SvgHollySprig flip className="h-3.5 w-5" />
          </div>
          <SvgPineTree className="absolute bottom-[3.0%] left-[4.4%] h-7 w-6" />
          <SvgPineTree className="absolute bottom-[3.0%] right-[4.4%] h-7 w-6" />
        </>
      )}

      {/* Live Holiday Card Footer Typography */}
      <div className="absolute inset-x-[12%] bottom-[2.6%] flex flex-col items-center justify-center text-center leading-tight">
        <div className="mb-0.5 flex items-center justify-center">
          {markSym ? (
            <span className="text-[11px]" style={{ color: meta.accent }}>
              {markSym}
            </span>
          ) : (
            <SvgFourPointStar color={meta.accent} className="h-2.5 w-2.5" />
          )}
        </div>
        {showCityName && cityName.trim() && (
          <div
            className={`font-serif text-sm font-bold ${
              isLatinScript(cityName) ? 'tracking-[0.14em] uppercase' : ''
            }`}
            style={{ color: meta.titleColor }}
          >
            {posterTitleText(cityName).text}
          </div>
        )}
        {greeting.trim() && (
          <div
            className="font-serif text-[11px] font-semibold italic"
            style={{ color: meta.greetingColor }}
          >
            {greeting}
          </div>
        )}
        {showCoordinates && coordinatesText && (
          <div
            className="mt-0.5 font-mono text-[8.5px] tracking-wider"
            style={{ color: meta.mutedColor }}
          >
            {coordinatesText}
          </div>
        )}
      </div>
    </div>
  );
}
