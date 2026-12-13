import { BellRing, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Schemas } from '@/lib/api/schema';
import { useClinicalReference } from '../hooks/use-clinical-queries';
import { useNow } from '../hooks/use-now';
import { usePacuDue } from '../hooks/use-pacu-due';
import { pacuMinutesUntilDue } from '../utils/clinical-rules';
import { patientName } from '../utils/display';

type Case = Schemas['SurgicalCase'];

/** Small badge on an OR board card for a case in recovery (13 Dec, requirement 8). */
export function PacuDueBadge({ record }: { record: Case }) {
  const { t } = useTranslation();
  const due = usePacuDue(record);
  if (due === null) return null;
  return due <= 0 ? (
    <Badge tone="danger" data-testid="pacu-due-badge" data-overdue="true">
      <BellRing aria-hidden="true" className="size-3" />
      {t('clinical.pacu.overdueShort', { minutes: -due })}
    </Badge>
  ) : (
    <Badge tone="neutral" data-testid="pacu-due-badge" data-overdue="false">
      <Clock aria-hidden="true" className="size-3" />
      {t('clinical.pacu.nextShort', { minutes: due })}
    </Badge>
  );
}

/** Banner on the case page outside the PACU tab, with a link to record the assessment. */
export function PacuOverdueBanner({ record, onOpen }: { record: Case; onOpen: () => void }) {
  const { t } = useTranslation();
  const due = usePacuDue(record);
  if (due === null || due > 0) return null;
  return (
    <div data-testid="pacu-overdue-banner">
      <InlineAlert
        tone="warning"
        title={t('clinical.pacu.overdue', { minutes: -due })}
        action={
          <Button size="sm" variant="secondary" onClick={onOpen}>
            {t('clinical.pacu.record')}
          </Button>
        }
      />
    </div>
  );
}

function OverdueRow({ record }: { record: Case }) {
  const { t, i18n } = useTranslation();
  const due = usePacuDue(record);
  if (due === null || due > 0) return null;
  return (
    <li data-testid="pacu-overdue-item">
      <Link
        to={`/clinical/surgery/${record.id}?tab=pacu`}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:outline-none"
      >
        <span className="font-medium">{patientName(record, i18n.language)}</span>
        <span className="text-slate-600">
          {t('clinical.surgery.roomN', { n: record.orRoom })} · {record.procedureText}
        </span>
        <span className="font-semibold text-amber-900">
          {t('clinical.pacu.overdueShort', { minutes: -due })}
        </span>
      </Link>
    </li>
  );
}

/**
 * Overdue PACU assessments for the home page: one line per patient, nothing when none.
 * In-app only; no external notification is sent.
 */
export function PacuOverdueList({ cases }: { cases: Case[] }) {
  const { t } = useTranslation();
  const reference = useClinicalReference();
  const now = useNow();
  const interval = reference.data?.pacuIntervalMinutes ?? 15;
  const overdue = cases.filter((c) => {
    const due = pacuMinutesUntilDue(c, interval, now);
    return due !== null && due <= 0;
  });
  if (!overdue.length) return null;
  return (
    <section className="space-y-2" data-testid="pacu-overdue-list" aria-live="polite">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <BellRing aria-hidden="true" className="size-4" />
        {t('clinical.pacu.overdueTitle', { n: overdue.length })}
      </h3>
      <ul className="space-y-1">
        {overdue.map((c) => (
          <OverdueRow key={c.id} record={c} />
        ))}
      </ul>
    </section>
  );
}
