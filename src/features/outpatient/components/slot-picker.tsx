import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { addDays, formatDate, formatTime, HOSPITAL_TIME_ZONE } from '@/lib/dates/format';
import { cn } from '@/lib/utils/cn';
import { useSlots } from '../hooks/use-outpatient-queries';
import type { Slot } from '../types/outpatient.types';

export interface SlotChoice {
  slot: Slot;
  overbook: boolean;
}

function slotDay(slot: Slot): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: HOSPITAL_TIME_ZONE }).format(
    new Date(slot.startsAt),
  );
}

/**
 * Week view of a doctor's slots (FAP Module 8 scheduling). Full slots are selectable only as an
 * overbook, and only when the user may overbook (A-14). Past slots are never offered.
 */
export function SlotPicker({
  clinicId,
  doctorId,
  from,
  onFromChange,
  minDate,
  selectedId,
  onSelect,
  canOverbook,
  excludeSlotId,
}: {
  clinicId: string;
  doctorId: string;
  from: string;
  onFromChange: (date: string) => void;
  minDate: string;
  selectedId: string | null;
  onSelect: (choice: SlotChoice) => void;
  canOverbook: boolean;
  excludeSlotId?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const to = addDays(from, 6);
  const query = useSlots({ clinicId, doctorId, from, to }, clinicId !== '' && doctorId !== '');
  const now = new Date().toISOString();
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const slots = (query.data ?? []).filter((s) => s.startsAt > now && s.id !== excludeSlotId);

  return (
    <div className="space-y-3" data-testid="slot-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={from <= minDate}
          onClick={() => {
            onFromChange(addDays(from, -7) < minDate ? minDate : addDays(from, -7));
          }}
        >
          <ChevronRight className="ltr:hidden rtl:inline" aria-hidden="true" />
          <ChevronLeft className="ltr:inline rtl:hidden" aria-hidden="true" />
          {t('outpatient.book.previousWeek')}
        </Button>
        <p className="text-sm font-semibold text-slate-700" aria-live="polite">
          {t('outpatient.book.week', { from: formatDate(from, lang), to: formatDate(to, lang) })}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onFromChange(addDays(from, 7));
          }}
        >
          {t('outpatient.book.nextWeek')}
          <ChevronLeft className="ltr:hidden rtl:inline" aria-hidden="true" />
          <ChevronRight className="ltr:inline rtl:hidden" aria-hidden="true" />
        </Button>
      </div>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Skeleton className="h-40" />
      ) : slots.length === 0 ? (
        <EmptyState title={t('outpatient.book.noSlots')} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy={query.isFetching}>
          {days.map((day) => {
            const daySlots = slots.filter((s) => slotDay(s) === day);
            if (daySlots.length === 0) return null;
            const dayLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
              timeZone: HOSPITAL_TIME_ZONE,
            }).format(new Date(`${day}T12:00:00Z`));
            return (
              <fieldset key={day} className="rounded-lg border border-slate-200 p-2">
                <legend className="px-1 text-sm font-semibold text-slate-700">{dayLabel}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {daySlots.map((slot) => {
                    const full = slot.status !== 'open' || slot.bookedCount >= slot.capacity;
                    const overbookable =
                      full &&
                      slot.status !== 'blocked' &&
                      canOverbook &&
                      slot.overbookRemaining > 0;
                    const selectable = !full || overbookable;
                    const time = formatTime(slot.startsAt, lang);
                    const state = !full
                      ? t('outpatient.book.slotFree')
                      : overbookable
                        ? t('outpatient.book.slotOverbook', { count: slot.overbookRemaining })
                        : t('outpatient.book.slotFull');
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={!selectable}
                        aria-pressed={selectedId === slot.id}
                        aria-label={t('outpatient.book.slotLabel', { day: dayLabel, time, state })}
                        data-slot-id={slot.id}
                        data-slot-state={!full ? 'open' : overbookable ? 'overbook' : 'full'}
                        onClick={() => {
                          onSelect({ slot, overbook: full });
                        }}
                        className={cn(
                          'min-h-touch tabular rounded-md border px-2.5 text-sm font-semibold',
                          selectedId === slot.id
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : !full
                              ? 'border-primary-border hover:bg-primary-soft bg-white text-teal-800'
                              : overbookable
                                ? 'bg-warning-soft text-warning border-amber-300'
                                : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through',
                        )}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      )}
    </div>
  );
}
