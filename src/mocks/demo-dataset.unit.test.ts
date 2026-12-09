import { afterEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from './db';
import { clinicalStaff } from './fixtures/clinical-reference';

describe('browser demo dataset (the prototype data, nothing added)', () => {
  afterEach(() => resetMockDb('test'));

  it('holds exactly the prototype patients, couple and spouses', () => {
    resetMockDb('demo');
    expect(db.patients.map((p) => p.mrn).sort()).toEqual(
      ['49629', '49630', '49833', '49880', '49901', '49915', '49920', '49958'].sort(),
    );
    expect(db.relatedPersons).toHaveLength(3);
    expect(db.atd.couples).toEqual([
      expect.objectContaining({ wifeMrn: '49629', husbandMrn: '49630', status: 'active' }),
    ]);
  });

  it("puts the prototype's appointments on today's schedule and checks APT-1001 in", () => {
    resetMockDb('demo');
    expect(db.appointments.map((a) => [a.patientMrn, a.doctorId, a.status])).toEqual([
      ['49958', 'doc-3', 'arrived'],
      ['49833', 'doc-1', 'booked'],
      ['49920', 'doc-2', 'booked'],
      ['49630', 'doc-5', 'booked'],
    ]);
    expect(db.queue).toHaveLength(1);
  });

  it('admits the seven inpatients to their prototype beds', () => {
    resetMockDb('demo');
    const beds = Object.fromEntries(
      db.atd.admissions
        .filter((a) => a.status === 'admitted')
        .map((a) => [a.patientId, a.currentBed?.bedId]),
    );
    expect(beds).toEqual({
      'pat-49901': 'bed-301',
      'pat-49833': 'bed-201',
      'pat-49629': 'bed-202',
      'pat-49915': 'bed-204',
      'pat-49920': 'bed-302',
      'pat-49880': 'bed-203-A',
      'pat-49958': 'bed-N1-1',
    });
  });

  it("uses the prototype's clinical staff only", () => {
    expect(clinicalStaff.map((s) => s.nameAr)).toEqual(
      expect.arrayContaining(['د/ عمرو حلايس', 'م/ إيمان محمود', 'م/ ياسمين محمد']),
    );
  });
});
