import { BedDouble } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils/cn';
import { useBeds } from '../hooks/use-admission-queries';
import { bedText, bi } from '../utils/display';

/** Radio group of vacant beds, grouped by ward. Nursery beds are offered only for newborns. */
export function BedPicker({
  value,
  onChange,
  excludeBedId,
  includeNursery = true,
  error,
}: {
  value: string;
  onChange: (bedId: string) => void;
  excludeBedId?: string | null;
  includeNursery?: boolean;
  error?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const beds = useBeds();
  if (beds.isPending) return <Skeleton className="h-24" />;
  if (beds.isError) return <ErrorState error={beds.error} onRetry={() => void beds.refetch()} />;
  const vacant = beds.data.filter(
    (b) =>
      b.status === 'vacant' &&
      b.id !== excludeBedId &&
      (includeNursery || b.roomType !== 'nursery'),
  );
  const wards = [...new Set(vacant.map((b) => b.wardId))];
  return (
    <fieldset
      className="space-y-2"
      data-testid="bed-picker"
      aria-describedby={error ? 'bed-picker-error' : undefined}
    >
      <legend className="text-sm font-semibold text-slate-800">
        {t('admissions.beds.pick')}{' '}
        <span aria-hidden="true" className="text-red-700">
          *
        </span>
      </legend>
      {vacant.length === 0 ? (
        <p className="text-sm text-slate-600">{t('admissions.beds.noneVacant')}</p>
      ) : null}
      {wards.map((wardId) => {
        const inWard = vacant.filter((b) => b.wardId === wardId);
        const first = inWard[0];
        if (!first) return null;
        return (
          <div key={wardId}>
            <p className="mb-1 text-xs font-semibold text-slate-600">
              {bi(first.wardNameAr, first.wardNameEn, i18n.language)}
            </p>
            <div className="flex flex-wrap gap-2">
              {inWard.map((b) => (
                <label
                  key={b.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-sky-500',
                    value === b.id
                      ? 'border-teal-600 bg-teal-50 font-semibold'
                      : 'border-slate-300 bg-white',
                  )}
                >
                  <input
                    type="radio"
                    name="bed"
                    className="sr-only"
                    value={b.id}
                    checked={value === b.id}
                    onChange={() => onChange(b.id)}
                  />
                  <BedDouble aria-hidden="true" className="size-4 text-slate-500" />
                  <span>{bedText(b, b.code, i18n.language)}</span>
                  <span className="text-xs text-slate-500">
                    {t(`admissions.beds.roomTypes.${b.roomType}`)}
                  </span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
      {error ? (
        <p id="bed-picker-error" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
