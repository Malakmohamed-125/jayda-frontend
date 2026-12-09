import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/feedback/page-header';
import { BillingToday, InpatientToday } from '@/features/admissions/public';
import { ClinicalToday } from '@/features/clinical-care/public';
import { DoctorToday, FrontDeskToday } from '@/features/outpatient/public';
import { PatientFrontDoor } from '@/features/patient-access/public';
import { useSession } from '@/lib/auth/auth-store';
import { hasPermission, PERMISSIONS } from '@/lib/auth/permissions';

/**
 * Today page (UX-01): the start page for every role. It shows the user's live work lists in
 * patient-journey order (find patient → front desk → doctor → in-patients → clinical → billing)
 * and at most a few primary actions per area. Sections are chosen by permission; hiding a
 * section is presentation only, the server authorizes every request.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  if (!session) return null;
  const name = i18n.language === 'ar' ? session.user.displayNameAr : session.user.displayNameEn;
  const can = (p: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => hasPermission(session, p);
  return (
    <>
      <PageHeader
        title={t('common.home.title', { name })}
        description={t('common.home.description')}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {can(PERMISSIONS.patientRead) ? (
          <div className="xl:col-span-2">
            <PatientFrontDoor />
          </div>
        ) : null}
        {can(PERMISSIONS.appointmentRead) &&
        can(PERMISSIONS.queueRead) &&
        (can(PERMISSIONS.appointmentBook) || can(PERMISSIONS.queueCheckIn)) ? (
          <FrontDeskToday />
        ) : null}
        {can(PERMISSIONS.doctorDayRead) ? <DoctorToday /> : null}
        {can(PERMISSIONS.admissionRead) ? <InpatientToday /> : null}
        {can(PERMISSIONS.clinicalRead) ? <ClinicalToday /> : null}
        {can(PERMISSIONS.financialClearanceSimulate) && can(PERMISSIONS.admissionRead) ? (
          <BillingToday />
        ) : null}
      </div>
    </>
  );
}
