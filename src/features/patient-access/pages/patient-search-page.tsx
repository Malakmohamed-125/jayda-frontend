import { Search, UserPlus } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Can } from '@/lib/auth/can';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { ageInYears } from '@/lib/dates/format';
import { PatientStatusBadges } from '../components/patient-status-badges';
import { usePatientSearch } from '../hooks/use-patient-queries';
import type { PatientSearchParams } from '../types/patient.types';
import { maskNationalId, patientDisplayName } from '../utils/display';

const STATUSES = ['active', 'deceased'] as const;
const SEXES = ['female', 'male'] as const;
const SORTS = ['created_desc', 'created_asc', 'name_asc', 'name_desc'] as const;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return allowed.find((v) => v === value);
}

/** Search state lives in the URL so results survive refresh, back/forward and can be shared. */
function useSearchState() {
  const [params, setParams] = useSearchParams();
  const state: PatientSearchParams = {
    q: params.get('q') ?? undefined,
    status: pick(params.get('status'), STATUSES),
    sex: pick(params.get('sex'), SEXES),
    sort: pick(params.get('sort'), SORTS),
  };
  const update = (patch: Partial<PatientSearchParams>) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, String(value));
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  };
  return [state, update] as const;
}

/** Profile tabs the sidebar can preselect (?tab=…), with the sidebar label that names them. */
const PROFILE_SECTIONS = {
  related: 'common.nav.items.related',
  visits: 'common.nav.items.visits',
} as const;
type ProfileSection = keyof typeof PROFILE_SECTIONS;

export function PatientSearchPage() {
  const { t, i18n } = useTranslation();
  const [state, update] = useSearchState();
  const [urlParams] = useSearchParams();
  const requestedTab = urlParams.get('tab');
  const section: ProfileSection | null =
    requestedTab && requestedTab in PROFILE_SECTIONS ? (requestedTab as ProfileSection) : null;
  const [text, setText] = useState(state.q ?? '');
  const ids = { q: useId(), status: useId(), sex: useId(), sort: useId() };
  const typingTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(typingTimer.current), []);

  /** Push the query to the URL once typing settles (one history entry, fewer requests). */
  const onTextChange = (value: string) => {
    setText(value);
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => {
      update({ q: value.trim() || undefined });
    }, 300);
  };

  const tooShort = text.trim().length === 1;
  const search = usePatientSearch(state);
  const rows = search.data?.pages.flatMap((p) => p.items) ?? [];
  const total = search.data?.pages[0]?.total ?? 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('patients.search.title')}
        description={t('patients.search.description')}
        actions={
          <Can permission={PERMISSIONS.patientRegister}>
            <Button asChild>
              <Link to="/patients/new">
                <UserPlus aria-hidden="true" />
                {t('patients.search.registerNew')}
              </Link>
            </Button>
          </Can>
        }
      />
      {section ? (
        <div className="mb-4" data-testid="pick-patient-notice">
          <InlineAlert
            tone="info"
            title={t('common.nav.pickPatient', { section: t(PROFILE_SECTIONS[section]) })}
          />
        </div>
      ) : null}
      <Card className="mb-4 grid gap-3 p-4 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <Label htmlFor={ids.q}>{t('patients.search.label')}</Label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              id={ids.q}
              type="search"
              className="ps-9"
              value={text}
              placeholder={t('patients.search.placeholder')}
              onChange={(e) => {
                onTextChange(e.target.value);
              }}
              aria-describedby={tooShort ? `${ids.q}-hint` : undefined}
              autoComplete="off"
            />
          </div>
          {tooShort ? (
            <p id={`${ids.q}-hint`} className="mt-1 text-xs text-slate-500">
              {t('patients.search.minChars')}
            </p>
          ) : null}
        </div>
        <div>
          <Label htmlFor={ids.status}>{t('patients.search.status')}</Label>
          <NativeSelect
            id={ids.status}
            className="mt-1"
            value={state.status ?? ''}
            onChange={(e) => {
              update({ status: pick(e.target.value, STATUSES) });
            }}
          >
            <option value="">{t('patients.search.all')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`patients.status.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor={ids.sex}>{t('patients.search.sex')}</Label>
          <NativeSelect
            id={ids.sex}
            className="mt-1"
            value={state.sex ?? ''}
            onChange={(e) => {
              update({ sex: pick(e.target.value, SEXES) });
            }}
          >
            <option value="">{t('patients.search.all')}</option>
            {SEXES.map((s) => (
              <option key={s} value={s}>
                {t(`patients.sex.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor={ids.sort}>{t('patients.search.sort')}</Label>
          <NativeSelect
            id={ids.sort}
            className="mt-1"
            value={state.sort ?? 'created_desc'}
            onChange={(e) => {
              update({ sort: pick(e.target.value, SORTS) });
            }}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`patients.search.sorts.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </Card>

      {search.isError ? (
        <ErrorState error={search.error} onRetry={() => void search.refetch()} />
      ) : search.isPending ? (
        <Card className="space-y-2 p-4" aria-busy="true">
          <span className="sr-only">{t('common.states.loading')}</span>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title={t('patients.search.noResults')}
            description={t('patients.search.noResultsHint')}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <p role="status" className="border-b border-slate-200 px-4 py-2 text-sm text-slate-600">
            {t('patients.search.results', { shown: rows.length, total })}
          </p>
          <div className="overflow-x-auto">
            <Table data-testid="patient-results">
              <THead>
                <Tr>
                  <Th>{t('patients.search.columns.mrn')}</Th>
                  <Th>{t('patients.search.columns.name')}</Th>
                  <Th>{t('patients.search.columns.nationalId')}</Th>
                  <Th>{t('patients.search.columns.age')}</Th>
                  <Th>{t('patients.search.columns.phone')}</Th>
                  <Th>{t('patients.search.columns.status')}</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <Ltr>{p.mrn}</Ltr>
                    </Td>
                    <Td>
                      <Link
                        to={`/patients/${p.id}${section ? `?tab=${section}` : ''}`}
                        className="font-semibold text-teal-800 hover:underline"
                      >
                        {patientDisplayName(p, i18n.language)}
                      </Link>
                    </Td>
                    <Td>
                      <Ltr className="text-slate-600">
                        {maskNationalId(p.nationalIdLast4) ?? '—'}
                      </Ltr>
                    </Td>
                    <Td>{t('patients.search.ageYears', { age: ageInYears(p.birthDate) })}</Td>
                    <Td>
                      <Ltr>{p.phone}</Ltr>
                    </Td>
                    <Td>
                      <PatientStatusBadges
                        status={p.status}
                        verificationStatus={p.verificationStatus}
                      />
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
          {search.hasNextPage ? (
            <div className="border-t border-slate-200 p-3 text-center">
              <Button
                variant="secondary"
                onClick={() => void search.fetchNextPage()}
                disabled={search.isFetchingNextPage}
              >
                {search.isFetchingNextPage
                  ? t('common.states.loading')
                  : t('common.actions.loadMore')}
              </Button>
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}
