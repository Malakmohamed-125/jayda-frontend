import type { Schemas } from '@/lib/api/schema';

export type Specialty = Schemas['Specialty'];
export type Clinic = Schemas['Clinic'];
export type Doctor = Schemas['Doctor'];
export type AppointmentType = Schemas['AppointmentType'];
export type Slot = Schemas['Slot'];
export type Appointment = Schemas['Appointment'];
export type AppointmentDetail = Schemas['AppointmentDetail'];
export type AppointmentStatus = Schemas['AppointmentStatus'];
export type AppointmentCreate = Schemas['AppointmentCreate'];
export type CancelReasonCode = Schemas['CancelReasonCode'];
export type QueueEntry = Schemas['QueueEntry'];
export type QueueState = Schemas['QueueState'];
export type CheckInResult = Schemas['CheckInResult'];
export type DoctorDay = Schemas['DoctorDay'];

export interface AppointmentFilters {
  date: string;
  clinicId?: string | undefined;
  doctorId?: string | undefined;
  status?: AppointmentStatus | undefined;
}

export interface QueueFilters {
  date: string;
  clinicId?: string | undefined;
  doctorId?: string | undefined;
}
