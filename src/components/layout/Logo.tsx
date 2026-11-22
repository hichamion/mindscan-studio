export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="ms-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1fe0c8" />
          <stop offset="1" stopColor="#0e7490" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#ms-logo)" />
      <circle cx="32" cy="32" r="7" fill="#fff" />
      <g stroke="#fff" strokeWidth="3" strokeLinecap="round"><path d="M32 25V14M32 39v11M25 32H14M39 32h11" /></g>
      <g fill="#fff"><circle cx="32" cy="12" r="4" /><circle cx="32" cy="52" r="4" /><circle cx="12" cy="32" r="4" /><circle cx="52" cy="32" r="4" /></g>
    </svg>
  )
}
