import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  addDays,
  formatDate,
  formatTime,
  HOSPITAL_TIME_ZONE,
  hospitalDate,
} from '@/lib/dates/format';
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

const isFull = (slot: Slot) => slot.status !== 'open' || slot.bookedCount >= slot.capacity;

/**
 * A doctor's slots, one day at a time as in the prototype's booking grid (10 Dec): a strip of
 * the week's days (today always listed, with its count of free slots), then the chosen day's
 * slots. Slots that have already started are never shown. Booked slots stay visible but crossed
 * out, as in the prototype; they are selectable only as an overbook, and only when the user may
 * overbook (A-14).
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
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const to = addDays(from, 6);
  const query = useSlots({ clinicId, doctorId, from, to }, clinicId !== '' && doctorId !== '');
  const now = new Date().toISOString();
  const today = hospitalDate();
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const slots = (query.data ?? []).filter((s) => s.startsAt > now && s.id !== excludeSlotId);
  const freeOn = (day: string) => slots.filter((s) => slotDay(s) === day && !isFull(s)).length;
  const selectedDay = query.data?.find((s) => s.id === selectedId);
  // The day shown: the user's pick, else the chosen slot's day, else today when it still has a
  // free slot, else the first day of the week with one.
  const day =
    pickedDay !== null && days.includes(pickedDay)
      ? pickedDay
      : selectedDay && days.includes(slotDay(selectedDay))
        ? slotDay(selectedDay)
        : (days.find((d) => freeOn(d) > 0) ?? (days.includes(today) ? today : from));
  const dayName = (d: string, weekday: 'long' | 'short') =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      weekday,
      day: 'numeric',
      month: 'short',
      timeZone: HOSPITAL_TIME_ZONE,
    }).format(new Date(`${d}T12:00:00Z`));
  const daySlots = slots.filter((s) => slotDay(s) === day);
  const dayLabel = dayName(day, 'long');

  return (
    <div className="space-y-3" data-testid="slot-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={from <= minDate}
          onClick={() => {
            setPickedDay(null);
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
            setPickedDay(null);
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
        <div className="space-y-3" aria-busy={query.isFetching}>
          <div
            className="flex gap-1.5 overflow-x-auto pb-1"
            role="group"
            aria-label={t('outpatient.book.chooseDay')}
          >
            {days.map((d) => {
              const free = freeOn(d);
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === day}
                  disabled={free === 0 && !isToday}
                  data-testid={`slot-day-${d}`}
                  onClick={() => {
                    setPickedDay(d);
                  }}
                  className={cn(
                    'min-h-touch flex min-w-[92px] shrink-0 flex-col items-center justify-center rounded-lg border px-2 py-1 text-xs',
                    d === day
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : free === 0
                        ? 'border-slate-200 bg-slate-50 text-slate-400'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500',
                  )}
                >
                  <span className="font-semibold">
                    {isToday ? t('outpatient.book.today') : dayName(d, 'short')}
                  </span>
                  {isToday ? <span>{dayName(d, 'short')}</span> : null}
                  <span>{t('outpatient.book.freeCount', { count: free })}</span>
                </button>
              );
            })}
          </div>
          <fieldset className="rounded-lg border border-slate-200 p-2">
            <legend className="px-1 text-sm font-semibold text-slate-700">{dayLabel}</legend>
            {daySlots.length === 0 ? (
              <p className="p-2 text-sm text-slate-500" data-testid="slot-day-empty">
                {day === today ? t('outpatient.book.todayOver') : t('outpatient.book.noSlotsDay')}
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
                {daySlots.map((slot) => {
                  const full = isFull(slot);
                  const overbookable =
                    full && slot.status !== 'blocked' && canOverbook && slot.overbookRemaining > 0;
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
                        'min-h-touch tabular rounded-md border px-2 text-sm font-semibold',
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
            )}
          </fieldset>
        </div>
      )}
    </div>
  );
}
