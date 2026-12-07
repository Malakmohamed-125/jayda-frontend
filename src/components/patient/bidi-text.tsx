import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * Identifiers (MRN, national ID, phone) stay left-to-right and readable inside Arabic text
 * (ARCH 16, CHK 11 "readable patient identifiers in RTL").
 */
export function Ltr({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={cn('tabular font-mono', className)}>
      {children}
    </bdi>
  );
}
