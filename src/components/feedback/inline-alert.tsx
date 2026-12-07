import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

type Tone = 'info' | 'success' | 'warning' | 'danger';

const toneStyles: Record<Tone, string> = {
  info: 'border-sky-200 bg-info-soft text-info',
  success: 'border-emerald-200 bg-success-soft text-success',
  warning: 'border-amber-200 bg-warning-soft text-warning',
  danger: 'border-rose-200 bg-danger-soft text-danger',
};
const toneIcons = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle };

/** Inline feedback. Always icon + text, never colour alone (CHK 11). */
export function InlineAlert({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: Tone;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const Icon = toneIcons[tone];
  const isUrgent = tone === 'danger' || tone === 'warning';
  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-lg border p-3 text-sm', toneStyles[tone], className)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-1 text-slate-700">{children}</div> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
