import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/forms/form-field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { EpisodeLinkSelect } from '@/features/patient-access/public';
import { useVisitBilling, type VisitBillingValue } from '../hooks/use-visit-billing';
import { localName } from '../utils/display';

export function VisitBillingFields({
  patientId,
  value,
  onChange,
  showErrors,
}: {
  patientId: string | null;
  value: VisitBillingValue;
  onChange: (next: VisitBillingValue) => void;
  showErrors: boolean;
}) {
  const { t, i18n } = useTranslation();
  const billing = useVisitBilling(value);
  const set = (patch: Partial<VisitBillingValue>) => {
    onChange({ ...value, ...patch });
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="visit-billing">
      <FormField label={t('outpatient.billing.contractClient')} required>
        <NativeSelect
          data-testid="contract-client"
          value={billing.contractClientId ?? ''}
          onChange={(e) => {
            set({ contractClientId: e.target.value });
          }}
        >
          {(billing.ref?.contractClients ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {localName(c, i18n.language)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label={t('outpatient.billing.priceTier')} required>
        <NativeSelect
          data-testid="price-tier"
          value={billing.priceTierId ?? ''}
          onChange={(e) => {
            set({ priceTierId: e.target.value });
          }}
        >
          {(billing.ref?.priceTiers ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {localName(p, i18n.language)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {billing.needsPayerName ? (
        <FormField
          label={t('outpatient.billing.payerName')}
          required
          error={
            showErrors && billing.payerNameMissing ? t('patients.validation.required') : undefined
          }
        >
          <Input
            data-testid="visit-payer-name"
            value={value.payerName}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => {
              set({ payerName: e.target.value });
            }}
          />
        </FormField>
      ) : null}
      <EpisodeLinkSelect
        patientId={patientId}
        value={value.episode}
        onChange={(episode) => {
          set({ episode });
        }}
      />
    </div>
  );
}
