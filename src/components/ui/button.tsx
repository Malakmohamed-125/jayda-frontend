import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        soft: 'border border-primary-border bg-primary-soft text-teal-800 hover:bg-teal-100',
        ghost: 'text-slate-700 hover:bg-slate-100',
        danger: 'bg-danger text-white hover:bg-rose-800',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-touch px-4 py-2',
        sm: 'min-h-touch px-3 py-1.5 text-xs',
        lg: 'min-h-11 px-5 py-2.5 text-base',
        icon: 'size-touch',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? 'button')}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
