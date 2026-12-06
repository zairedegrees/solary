/** The Solary mark, same drawing as `public/icon.svg`: keep the two in sync. */
export function SolaryMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      className="shrink-0 rounded-[22%] shadow-xs ring-1 ring-[var(--solary-border)]"
    >
      <rect width="128" height="128" rx="28.44" fill="#0f172a" />
      <path
        fill="#f8fafc"
        d="M47.32 36.89L57.07 53.78A0.89 0.89 0 0 1 56.3 55.11L36.8 55.11A0.89 0.89 0 0 1 36.03 53.78L45.78 36.89A0.89 0.89 0 0 1 47.32 36.89ZM33.72 58.67L59.38 58.67A0.89 0.89 0 0 1 60.15 59.11L67.34 71.56A0.89 0.89 0 0 1 66.57 72.89L26.54 72.89A0.89 0.89 0 0 1 25.77 71.56L32.95 59.11A0.89 0.89 0 0 1 33.72 58.67ZM23.46 76.44L69.65 76.44A0.89 0.89 0 0 1 70.42 76.89L75.55 85.78A0.89 0.89 0 0 1 74.78 87.11L18.33 87.11A0.89 0.89 0 0 1 17.56 85.78L22.69 76.89A0.89 0.89 0 0 1 23.46 76.44Z"
      />
      <path
        fill="#3b82f6"
        d="M53.22 37.33L109.67 37.33A0.89 0.89 0 0 1 110.44 38.67L82.22 87.56A0.89 0.89 0 0 1 80.68 87.56L52.45 38.67A0.89 0.89 0 0 1 53.22 37.33Z"
      />
    </svg>
  );
}
