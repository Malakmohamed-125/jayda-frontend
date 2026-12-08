export function JaydaLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="10" fill="#0f766e" />
      <path
        d="M24 9v14.5a7 7 0 0 1-12.2 4.7"
        fill="none"
        stroke="#fff"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="24" cy="9" r="2.2" fill="#99f6e4" />
    </svg>
  );
}
