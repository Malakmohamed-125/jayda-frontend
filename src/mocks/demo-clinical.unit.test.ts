import { afterEach, describe, expect, it } from 'vitest';
import { payloadHash } from '@/lib/clinical/canonical-hash';
import { db, resetMockDb } from './db';
import { PROTO_FORMS } from './fixtures/demo-clinical';

describe("browser demo: the prototype's Module 2 records", () => {
  afterEach(() => resetMockDb('test'));
  const encounterOf = (patientId: string) =>
    db.clinical.encounters.find((e) => e.patientId === patientId)!.id;

  it('loads the histories, notes and vital signs as written', () => {
    resetMockDb('demo');
    const c = db.clinical;
    expect(c.history.map((h) => [h.patientId, h.regularMedication])).toEqual([
      ['pat-49901', 'لا يوجد'],
      ['pat-49833', 'Concor 5mg يومياً'],
    ]);
    expect(c.history[1]?.conditions).toMatchObject({ hypertension: true, anemia: true });
    const alaa = encounterOf('pat-49901');
    expect(c.notes.filter((n) => n.encounterId === alaa).map((n) => n.noteType)).toEqual([
      'doctor',
      'nursing',
      'nursing',
    ]);
    expect(c.notes[0]?.authorNameAr).toBe('د/ هبة النجار');
    expect(c.notes[0]?.body).toContain('Anti-D');
    expect(c.vitals.map((v) => [v.context, v.pulse, v.urineMl])).toEqual([
      ['ward', 82, null],
      ['pacu', 86, 200],
      ['ward', 80, 350],
    ]);
  });

  it('loads the ward medication chart, results, cases, recovery, deliveries and forms', () => {
    resetMockDb('demo');
    const c = db.clinical;
    expect(c.medicationOrders.map((o) => [o.itemCode, o.dose, o.frequencyCode])).toEqual([
      ['CEFU-1G', 1, 'Q12H'],
      ['SYNTO', 20, 'STAT'],
      ['KETOLAC', 2, 'Q8H'],
      ['PCA', 1, 'CONT'],
    ]);
    expect(c.administrations.filter((a) => a.status === 'given').map((a) => a.batchRef)).toEqual([
      'CEF-2611',
      'SYN-884',
      null,
    ]);
    expect(
      c.orders.map((o) => [o.testCode, o.result?.critical, o.result?.acknowledgedAt !== null]),
    ).toEqual([
      ['CBC', true, true],
      ['INR', false, false],
      ['US-PELVIS', false, true],
    ]);
    expect(c.cases.map((k) => [k.procedureText, k.orRoom, k.status])).toEqual([
      ['ولادة قيصرية (Cesarean Section)', 1, 'done'],
      ['استئصال أورام ليفية بالرحم (Myomectomy)', 2, 'in_or'],
      ['نقل أجنة (IVF ET — بدون تخدير)', 3, 'planned'],
    ]);
    expect(c.cases[0]?.sterilityIndicatorLot).toBe('AXSDC5-2026/03');
    expect(c.cases[1]?.pacuHandover?.notes).toBe('درنقة حوضية + قسطرة فولي 16');
    expect(c.counts[c.cases[0]!.id]?.lines).toHaveLength(3);
    expect(c.counts[c.cases[0]!.id]?.signOff?.verifiedByNameAr).toBe('م/ علياء سعيد');
    expect(c.pacu.map((p) => [p.total, p.painIntervention])).toEqual([
      [9, 'تفعيل PCA'],
      [10, 'مستقرة — خروج للقسم'],
    ]);
    expect(
      c.deliveries.map((d) => [d.patientId, d.mode, d.robsonGroup, d.newborns[0]?.weightG]),
    ).toEqual([
      ['pat-49901', 'cs_emergency', 2, 3150],
      ['pat-49920', 'svd', 3, 3350],
    ]);
    expect(c.forms.map((f) => [f.templateCode, f.status])).toEqual([
      ['admission_rules', 'signed'],
      ['consent_surgical', 'partially_signed'],
      ['pre_anesthesia', 'signed'],
      ['preop_checklist', 'signed'],
      ['preop_checklist', 'signed'],
    ]);
  });

  it("binds each seeded form's signatures to the hash of its content", async () => {
    for (const f of PROTO_FORMS) expect(f.payloadHash).toBe(await payloadHash(f.payload));
  });
});
