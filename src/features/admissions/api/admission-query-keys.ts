/** Query-key factory for admissions and beds (Module 1). */
export const admissionKeys = {
  all: ['admissions'] as const,
  reference: () => [...admissionKeys.all, 'reference'] as const,
  list: (f: { status?: string; q?: string }) => [...admissionKeys.all, 'list', f] as const,
  detail: (id: string) => [...admissionKeys.all, 'detail', id] as const,
  beds: () => [...admissionKeys.all, 'beds'] as const,
  events: (type?: string) => [...admissionKeys.all, 'events', type ?? 'all'] as const,
  pregnancies: (patientId: string) => [...admissionKeys.all, 'pregnancies', patientId] as const,
};
