/**
 * [INPUT]: 依赖 next/og 的 ImageResponse
 * [OUTPUT]: 导出 size、contentType 与默认 Icon()，程序化生成 512×512 PNG 品牌应用图标（/icon）
 * [POS]: app 原生应用图标路由，自动注入 <head> 并供 manifest.webmanifest 桌面安装消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { ImageResponse } from 'next/og';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#11151d',
          borderRadius: 108,
        }}
      >
        <svg width="368" height="368" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          {/* Bottom geological plate */}
          <polygon
            points="60,72 104,88 60,104 16,88"
            fill="#2b3648"
            stroke="#51627c"
            strokeWidth="2.5"
          />
          {/* Mid water/park plate */}
          <polygon
            points="60,46 104,62 60,78 16,62"
            fill="#4d82a8"
            fillOpacity="0.92"
            stroke="#93c5fd"
            strokeWidth="2.2"
          />
          {/* Top editorial paper & street grid plate */}
          <polygon
            points="60,18 104,34 60,50 16,34"
            fill="#faf8f4"
            stroke="#ffffff"
            strokeWidth="2.5"
          />
          <path
            d="M34,34 Q60,26 86,34"
            fill="none"
            stroke="#c85a32"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M48,25 L72,43"
            fill="none"
            stroke="#151922"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
