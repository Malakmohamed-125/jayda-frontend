import type { Schemas } from '@/lib/api/schema';

/**
 * PROVISIONAL permission codes (assumption A-05). The server returns the user's permissions in
 * the session; the UI only uses them to hide/disable actions. Hidden UI is NOT authorization:
 * every operation is authorized by the backend (and returns 403 in the mock when denied).
 */
export const PERMISSIONS = {
  patientRead: 'patient.read',
  patientRegister: 'patient.register',
  patientUpdate: 'patient.update',
  patientRelatedWrite: 'patient.related.write',
  appointmentRead: 'appointment.read',
  appointmentBook: 'appointment.book',
  appointmentReschedule: 'appointment.reschedule',
  appointmentCancel: 'appointment.cancel',
  appointmentOverbook: 'appointment.overbook',
  queueRead: 'queue.read',
  queueCheckIn: 'queue.checkin',
  queueTransition: 'queue.transition',
  doctorDayRead: 'doctor.daylist.read',
  // Module 1 admissions, beds, couples, merge. PROVISIONAL (J-01, J-xx).
  patientMerge: 'patient.merge',
  coupleWrite: 'patient.couple.write',
  newbornRegister: 'patient.newborn.register',
  admissionRead: 'admission.read',
  admissionManage: 'admission.manage',
  bedStatusManage: 'bed.status.manage',
  financialClearanceSimulate: 'billing.clearance.simulate',
  integrationEventsRead: 'integration.events.read',
  // Clinical Care (Module 2). PROVISIONAL split (assumption C-05).
  clinicalRead: 'clinical.read',
  encounterManage: 'clinical.encounter.manage',
  doctorNoteWrite: 'clinical.note.write',
  nursingWrite: 'clinical.nursing.write',
  historyWrite: 'clinical.history.write',
  allergyWrite: 'clinical.allergy.write',
  problemWrite: 'clinical.problem.write',
  orderWrite: 'clinical.order.write',
  resultWrite: 'clinical.result.write',
  resultAcknowledge: 'clinical.result.acknowledge',
  medicationOrder: 'clinical.medication.order',
  medicationAdminister: 'clinical.medication.administer',
  surgeryManage: 'clinical.surgery.manage',
  periopWrite: 'clinical.periop.write',
  obstetricsWrite: 'clinical.obstetrics.write',
  formWrite: 'clinical.form.write',
  usageWrite: 'clinical.usage.write',
  dischargeWrite: 'clinical.discharge.write',
  clearanceWrite: 'clinical.clearance.write',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export type Session = Schemas['Session'];

export function hasPermission(session: Session | null, permission: Permission): boolean {
  return session?.permissions.includes(permission) ?? false;
}
