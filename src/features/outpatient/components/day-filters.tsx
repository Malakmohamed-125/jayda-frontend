import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { addDays, formatDate, formatTime, hospitalDate } from '@/lib/dates/format';
import type { Clinic, Doctor } from '../types/outpatient.types';
import { doctorName, localName } from '../utils/display';

export function DateNavigator({
  date,
  onChange,
}: {
  date: string;
  onChange: (date: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{t('outpatient.common.date')}</Label>
      <div className="mt-1 flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('outpatient.common.previousDay')}
          onClick={() => {
            onChange(addDays(date, -1));
          }}
        >
          <ChevronRight className="ltr:hidden rtl:inline" aria-hidden="true" />
          <ChevronLeft className="ltr:inline rtl:hidden" aria-hidden="true" />
        </Button>
        <Input
          id={id}
          type="date"
          dir="ltr"
          className="w-40"
          value={date}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('outpatient.common.nextDay')}
          onClick={() => {
            onChange(addDays(date, 1));
          }}
        >
          <ChevronLeft className="ltr:hidden rtl:inline" aria-hidden="true" />
          <ChevronRight className="ltr:inline rtl:hidden" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={date === hospitalDate()}
          onClick={() => {
            onChange(hospitalDate());
          }}
        >
          {t('outpatient.common.today')}
        </Button>
      </div>
      {/* Unambiguous echo of the selected day: the native picker may show MM/DD. */}
      <p className="mt-1 text-xs text-slate-600" data-testid="selected-day">
        {formatDate(date, i18n.language)}
      </p>
    </div>
  );
}

export function ClinicDoctorSelects({
  clinics,
  doctors,
  clinicId,
  doctorId,
  onChange,
}: {
  clinics: Clinic[];
  doctors: Doctor[];
  clinicId: string;
  doctorId: string;
  onChange: (next: { clinicId: string; doctorId: string }) => void;
}) {
  const { t, i18n } = useTranslation();
  const ids = { clinic: useId(), doctor: useId() };
  const visibleDoctors = doctors.filter((d) => !clinicId || d.clinicIds.includes(clinicId));
  return (
    <>
      <div>
        <Label htmlFor={ids.clinic}>{t('outpatient.common.clinic')}</Label>
        <NativeSelect
          id={ids.clinic}
          className="mt-1"
          value={clinicId}
          onChange={(e) => {
            onChange({ clinicId: e.target.value, doctorId: '' });
          }}
        >
          <option value="">{t('outpatient.common.allClinics')}</option>
          {clinics.map((c) => (
            <option key={c.id} value={c.id}>
              {localName(c, i18n.language)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor={ids.doctor}>{t('outpatient.common.doctor')}</Label>
        <NativeSelect
          id={ids.doctor}
          className="mt-1"
          value={doctorId}
          onChange={(e) => {
            onChange({ clinicId, doctorId: e.target.value });
          }}
        >
          <option value="">{t('outpatient.common.allDoctors')}</option>
          {visibleDoctors.map((d) => (
            <option key={d.id} value={d.id}>
              {doctorName(d, i18n.language)}
            </option>
          ))}
        </NativeSelect>
      </div>
    </>
  );
}

/**
 * Freshness indicator for polled data (ARCH 18): shows the last successful update and a
 * warning when refreshing fails, while keeping the last known data visible.
 */
export function FreshnessBar({
  updatedAt,
  failed,
  fetching,
  onRefresh,
}: {
  updatedAt: number;
  failed: boolean;
  fetching: boolean;
  onRefresh: () => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-2 text-xs text-slate-500">
        {updatedAt > 0 ? (
          <span data-testid="updated-at">
            {t('outpatient.common.updatedAt', {
              time: formatTime(new Date(updatedAt).toISOString(), i18n.language),
            })}
          </span>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={onRefresh} disabled={fetching}>
          <RotateCw className={fetching ? 'animate-spin' : undefined} aria-hidden="true" />
          {t('outpatient.common.refresh')}
        </Button>
      </div>
      {failed ? <InlineAlert tone="warning" title={t('outpatient.common.stale')} /> : null}
    </div>
  );
}
