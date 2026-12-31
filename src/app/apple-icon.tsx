/**
 * [INPUT]: 依赖 next/og 的 ImageResponse
 * [OUTPUT]: 导出 size、contentType 与默认 AppleIcon()，程序化生成 180×180 PNG iOS 主屏幕图标（/apple-icon）
 * [POS]: app 原生 Apple Touch Icon 路由，自动注入 <link rel="apple-touch-icon">
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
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
        }}
      >
        <svg width="136" height="136" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <polygon
            points="60,72 104,88 60,104 16,88"
            fill="#2b3648"
            stroke="#51627c"
            strokeWidth="2.8"
          />
          <polygon
            points="60,46 104,62 60,78 16,62"
            fill="#4d82a8"
            fillOpacity="0.92"
            stroke="#93c5fd"
            strokeWidth="2.5"
          />
          <polygon
            points="60,18 104,34 60,50 16,34"
            fill="#faf8f4"
            stroke="#ffffff"
            strokeWidth="2.8"
          />
          <path
            d="M34,34 Q60,26 86,34"
            fill="none"
            stroke="#c85a32"
            strokeWidth="4.6"
            strokeLinecap="round"
          />
          <path
            d="M48,25 L72,43"
            fill="none"
            stroke="#151922"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
