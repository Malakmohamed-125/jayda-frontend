import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils/cn';

export interface TodayStat {
  label: string;
  value: number;
  to: string;
  /** "attention" marks work that is waiting on this desk (shown in amber, never colour only). */
  tone?: 'default' | 'attention';
}

export interface TodayAction {
  label: string;
  to: string;
  primary?: boolean;
}

/**
 * One work-area section of the Today page (UX-01): what is waiting now and the next actions.
 * Presentation only; each feature supplies its own data through its public module.
 */
export function TodayCard({
  title,
  purpose,
  icon: Icon,
  stats,
  actions,
  isPending = false,
  error = null,
  onRetry,
  testId,
  children,
}: {
  title: string;
  purpose: string;
  icon: LucideIcon;
  stats: TodayStat[];
  actions: TodayAction[];
  isPending?: boolean;
  error?: unknown;
  onRetry?: () => void;
  testId?: string;
  children?: ReactNode;
}) {
  const headingId = testId ? `${testId}-title` : undefined;
  return (
    <Card className="flex flex-col gap-4 p-4" data-testid={testId}>
      <section aria-labelledby={headingId} className="flex flex-1 flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="bg-primary-soft text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id={headingId} className="font-semibold text-slate-900">
              {title}
            </h2>
            <p className="text-sm text-slate-600">{purpose}</p>
          </div>
        </div>
        {error ? (
          <ErrorState error={error} {...(onRetry ? { onRetry } : {})} />
        ) : isPending ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-busy="true">
            {stats.map((s) => (
              <Skeleton key={s.label} className="h-16" />
            ))}
          </div>
        ) : stats.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stats.map((s) => (
              <li key={s.label}>
                <Link
                  to={s.to}
                  className={cn(
                    'flex h-full min-h-16 flex-col justify-center rounded-lg border px-3 py-2 hover:bg-slate-50',
                    s.tone === 'attention' && s.value > 0
                      ? 'border-amber-300 bg-amber-50'
                      : 'border-slate-200',
                  )}
                >
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">{s.value}</span>
                  <span className="text-xs text-slate-600">{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
        {actions.length > 0 ? (
          <div className="mt-auto flex flex-wrap gap-2">
            {actions.map((a) => (
              <Link
                key={a.to}
                to={a.to}
                className={buttonVariants({ variant: a.primary ? 'primary' : 'secondary' })}
              >
                {a.label}
              </Link>
            ))}
          </div>
        ) : null}
      </section>
    </Card>
  );
}
