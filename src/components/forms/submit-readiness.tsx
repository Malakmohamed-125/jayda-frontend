import { Loader2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

/**
 * Submit button that is greyed out until the form is ready, with a short hint saying how many
 * fields are left (CL-16). It is deliberately NOT disabled: a click still runs validation, shows
 * each error and moves focus to the first one, and the hint is its accessible description, so
 * keyboard and screen-reader users hear why it is grey. `disabled` is for real blocks (pending).
 */
export function SubmitButton({
  ready,
  missing,
  pending = false,
  pendingLabel,
  icon,
  children,
  className,
  disabled,
  ...props
}: Omit<ButtonProps, 'type'> & {
  ready: boolean;
  missing: number;
  pending?: boolean;
  pendingLabel?: ReactNode;
  icon?: ReactNode;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        {...props}
        type="submit"
        disabled={disabled}
        aria-busy={pending || undefined}
        aria-describedby={ready ? undefined : hintId}
        data-ready={ready}
        className={cn(!ready && 'bg-slate-300 text-slate-700 hover:bg-slate-300', className)}
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : icon}
        {pending && pendingLabel ? pendingLabel : children}
      </Button>
      {ready ? null : (
        <p id={hintId} className="text-xs text-slate-600" data-testid="submit-hint">
          {t('common.submitHint', { count: missing })}
        </p>
      )}
    </div>
  );
}
