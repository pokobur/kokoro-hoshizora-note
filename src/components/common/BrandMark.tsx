interface BrandMarkProps {
  size?: number;
}

/**
 * Quiet, understated 4-point star accent used alongside the app title.
 */
export function BrandMark({ size = 14 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block' }}
    >
      <path
        d="M12 2 L14.1 9.9 L22 12 L14.1 14.1 L12 22 L9.9 14.1 L2 12 L9.9 9.9 Z"
        fill="#7ea88e"
      />
    </svg>
  );
}
