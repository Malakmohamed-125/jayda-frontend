import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import type { Patient } from '../types/patient.types';

const STATUS_TONE: Record<Patient['status'], BadgeTone> = {
  active: 'success',
  merged: 'neutral',
  deceased: 'danger',
};

/** Record status + identity verification, always shown together so neither is missed. */
export function PatientStatusBadges({
  status,
  verificationStatus,
}: Pick<Patient, 'status' | 'verificationStatus'>) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={STATUS_TONE[status]}>{t(`patients.status.${status}`)}</Badge>
      {verificationStatus === 'verified' ? (
        <Badge tone="primary">
          <ShieldCheck aria-hidden="true" />
          {t('patients.verification.verified')}
        </Badge>
      ) : (
        <Badge tone="warning">
          <ShieldAlert aria-hidden="true" />
          {t('patients.verification.unverified')}
        </Badge>
      )}
    </span>
  );
}
