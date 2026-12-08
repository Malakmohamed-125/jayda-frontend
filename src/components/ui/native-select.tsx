import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';
import { inputClassName } from './input';

/**
 * Native <select>: best keyboard, screen-reader and tablet (OS picker) behaviour for short lists.
 * Use the Radix-based Combobox pattern only for long searchable lists.
 */
export const NativeSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(inputClassName, 'pe-8', className)} {...props}>
      {children}
    </select>
  ),
);
NativeSelect.displayName = 'NativeSelect';
