import type { Schemas } from '@/lib/api/schema';

/**
 * Clinics from FAP Module 8 ("Pediatrics and Neonatology, Gynecology, Andrology"). Clinic names,
 * rooms and doctor names follow the AI Studio prototype (change log CL-06); the test dataset's
 * schedules are SYNTHETIC and PROVISIONAL (A-12). The browser demo uses the prototype's grid. Clinic eligibility follows CL-07.
 */
export const specialties: Schemas['Specialty'][] = [
  {
    id: 'spec-peds',
    code: 'PEDS',
    nameAr: 'الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics & Neonatology',
  },
  { id: 'spec-gyn', code: 'GYN', nameAr: 'النساء والتوليد', nameEn: 'Gynecology & Obstetrics' },
  { id: 'spec-andro', code: 'ANDRO', nameAr: 'الذكورة', nameEn: 'Andrology' },
];

export const clinics: Schemas['Clinic'][] = [
  {
    id: 'cl-peds',
    specialtyId: 'spec-peds',
    nameAr: 'عيادة الأطفال وحديثي الولادة',
    nameEn: 'Pediatric and Neonatal',
    location: 'الدور الأرضي — عيادة 1',
    defaultSlotMinutes: 15,
    eligibility: { sex: null, maxAgeYears: 15 },
  },
  {
    id: 'cl-gyn',
    specialtyId: 'spec-gyn',
    nameAr: 'عيادة النساء والتوليد',
    nameEn: 'Gynecology',
    location: 'الدور الأرضي — عيادة 2',
    defaultSlotMinutes: 20,
    eligibility: { sex: 'female', maxAgeYears: null },
  },
  {
    id: 'cl-andro',
    specialtyId: 'spec-andro',
    nameAr: 'عيادة الذكورة والعقم',
    nameEn: 'Andrology',
    location: 'الدور الأرضي — عيادة 3',
    defaultSlotMinutes: 20,
    eligibility: { sex: 'male', maxAgeYears: null },
  },
];

export const doctors: Schemas['Doctor'][] = [
  {
    id: 'doc-1',
    displayNameAr: 'د/ أسامه القاضي',
    displayNameEn: 'Dr. Osama El-Kady',
    title: 'استشاري',
    clinicIds: ['cl-gyn'],
  },
  {
    id: 'doc-2',
    displayNameAr: 'د/ هبة النجار',
    displayNameEn: 'Dr. Heba El-Naggar',
    title: 'أخصائي',
    clinicIds: ['cl-gyn'],
  },
  {
    id: 'doc-3',
    displayNameAr: 'د/ محمد صلاح',
    displayNameEn: 'Dr. Mohamed Salah',
    title: 'استشاري',
    clinicIds: ['cl-peds'],
  },
  {
    id: 'doc-4',
    displayNameAr: 'د/ مظهر عطية أحمد عوض',
    displayNameEn: 'Dr. Mazhar Attia',
    title: 'استشاري',
    clinicIds: ['cl-andro'],
  },
  {
    id: 'doc-5',
    displayNameAr: 'د/ كريم فؤاد',
    displayNameEn: 'Dr. Karim Fouad',
    title: 'أخصائي',
    clinicIds: ['cl-andro'],
  },
];

export const appointmentTypes: Schemas['AppointmentType'][] = [
  {
    id: 'type-new',
    code: 'NEW',
    nameAr: 'كشف جديد',
    nameEn: 'New consultation',
    durationMinutes: 20,
  },
  {
    id: 'type-fu',
    code: 'FOLLOW_UP',
    nameAr: 'استشارة / متابعة',
    nameEn: 'Follow-up',
    durationMinutes: 15,
  },
  {
    id: 'type-scan',
    code: 'SCAN',
    nameAr: 'كشف + سونار',
    nameEn: 'Consultation + ultrasound',
    durationMinutes: 20,
  },
];

export interface ScheduleTemplate {
  doctorId: string;
  clinicId: string;
  /** 0 = Sunday ... 6 = Saturday (hospital local) */
  weekdays: number[];
  start: string; // HH:mm Africa/Cairo
  end: string;
  slotMinutes: number;
  maxOverbook: number;
}

export const scheduleTemplates: ScheduleTemplate[] = [
  {
    doctorId: 'doc-1',
    clinicId: 'cl-gyn',
    weekdays: [0, 1, 2, 3, 4, 6],
    start: '10:00',
    end: '14:00',
    slotMinutes: 20,
    maxOverbook: 2,
  },
  {
    doctorId: 'doc-2',
    clinicId: 'cl-gyn',
    weekdays: [0, 2, 4],
    start: '16:00',
    end: '20:00',
    slotMinutes: 20,
    maxOverbook: 2,
  },
  {
    doctorId: 'doc-3',
    clinicId: 'cl-peds',
    weekdays: [0, 1, 2, 3, 4, 6],
    start: '11:00',
    end: '15:00',
    slotMinutes: 15,
    maxOverbook: 2,
  },
  {
    doctorId: 'doc-4',
    clinicId: 'cl-andro',
    weekdays: [1, 3, 6],
    start: '17:00',
    end: '20:00',
    slotMinutes: 20,
    maxOverbook: 1,
  },
  {
    doctorId: 'doc-5',
    clinicId: 'cl-andro',
    weekdays: [0, 2, 4],
    start: '17:00',
    end: '20:00',
    slotMinutes: 20,
    maxOverbook: 1,
  },
];
