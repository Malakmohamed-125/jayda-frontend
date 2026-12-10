/**
 * The Jayda logo as drawn on the hospital's printed documents
 * (copied from the remix-jayda-his prototype's print templates, 8 Dec, unchanged).
 */
export function PrintLogo({ className = 'w-12 h-12' }: { className?: string }) {
  const stroke = '#0F172A';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="شعار مستشفى جايدا"
    >
      <path
        d="M36 6C48 6 56 16 56 30C56 46 43 58 28 58C20 58 14 54 11 49C18 52 27 50 34 42C41 34 42 20 35 12C33 9.5 31 7.5 36 6Z"
        fill={stroke}
      />
      <circle cx="24" cy="30" r="14" stroke={stroke} strokeWidth="2.5" fill="none" />
      <path
        d="M25 22C21.5 22 19 24.5 19 27.5C19 29.5 20.5 31 22 32C20.5 33.5 20 36 22 37.5C24 39 27.5 38 28.5 35.5C29.5 33 28.5 30 27 28.5C28.5 27.5 29 25.5 28 24C27.2 22.8 26.2 22 25 22Z"
        fill={stroke}
      />
      <circle cx="24.5" cy="25" r="1.8" fill="#FFFFFF" />
    </svg>
  );
}
