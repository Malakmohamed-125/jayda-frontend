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
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export type Session = Schemas['Session'];

export function hasPermission(session: Session | null, permission: Permission): boolean {
  return session?.permissions.includes(permission) ?? false;
}
