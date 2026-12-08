import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * Wide tables scroll horizontally on tablets. Pass `scrollLabel` for tables that can overflow:
 * the scroll container then becomes a named, keyboard-focusable region (WCAG 2.1.1).
 */
export function Table({
  className,
  scrollLabel,
  ...props
}: HTMLAttributes<HTMLTableElement> & { scrollLabel?: string }) {
  return (
    <div
      className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:outline-none"
      {...(scrollLabel ? { role: 'region', 'aria-label': scrollLabel, tabIndex: 0 } : {})}
    >
      <table className={cn('w-full text-start text-sm', className)} {...props} />
    </div>
  );
}
export function THead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="border-b border-slate-200 bg-slate-50 text-slate-600" {...props} />;
}
export function TBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="divide-y divide-slate-100" {...props} />;
}
export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('hover:bg-slate-50/80', className)} {...props} />;
}
export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th scope="col" className={cn('px-4 py-3 text-start font-semibold', className)} {...props} />
  );
}
export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-4 py-3 align-top', className)} {...props} />;
}
