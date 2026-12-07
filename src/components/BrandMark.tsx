'use client';

export function BrandIcon({
  size = 22,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Isometric layered map diamond mark */}
      <path
        d="M14 2.5L24.5 9.2L14 15.9L3.5 9.2L14 2.5Z"
        fill="currentColor"
      />
      <path
        d="M4.5 13.8L14 19.8L23.5 13.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
      />
      <path
        d="M6.2 18.6L14 23.6L21.8 18.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.44"
      />
    </svg>
  );
}

export function BrandLockup({
  inverted = false,
  size = 'md',
}: {
  inverted?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-semibold tracking-tight select-none ${
        inverted ? 'text-white' : 'text-neutral-950'
      } ${size === 'sm' ? 'text-sm' : 'text-[15px]'}`}
    >
      <BrandIcon size={size === 'sm' ? 19 : 22} />
      <span>EveryCityMap</span>
    </span>
  );
}
