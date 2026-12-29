export function NexoraLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
    >
      <rect width="128" height="128" rx="28" fill="#172740" />
      <path
        d="M36 92V36L92 92V36"
        stroke="#BAE0FD"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="92" cy="36" r="6" fill="#3B82F6" />
    </svg>
  );
}
