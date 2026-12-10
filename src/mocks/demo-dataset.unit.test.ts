import { afterEach, describe, expect, it } from 'vitest';
import { hospitalDate } from '@/lib/dates/format';
import { cairoLocalToUtcIso, mockClock } from './clock';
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
  });

  it("shows the prototype's outpatient queue as it is", () => {
    resetMockDb('demo');
    expect(db.queue.map((q) => [q.queueNo, q.patientNameAr, q.doctorId, q.state])).toEqual([
      [1, 'همس محمد كمال منشاوي', 'doc-3', 'waiting'],
      [2, 'حواء محمد يسري بن خيزير', 'doc-3', 'in_consultation'],
      [3, 'روعة محمود يعقوب', 'doc-1', 'waiting'],
      [4, 'سالم حامد أحمد', 'doc-4', 'waiting'],
      [5, 'عزيزة إبراهيم الحبيشي', 'doc-2', 'done'],
    ]);
    expect(db.appointments[0]?.queueEntryId).toBe(db.queue[1]?.id);
  });

  it('books around the clock: 00:00 to 23:30 every 30 minutes, one patient each', () => {
    resetMockDb('demo');
    const today = db.slots.filter(
      (s) => s.doctorId === 'doc-1' && hospitalDate(new Date(s.startsAt)) === mockClock.today(),
    );
    expect(today).toHaveLength(48);
    expect(today[0]?.startsAt).toBe(cairoLocalToUtcIso(mockClock.today(), '00:00'));
    expect(today.at(-1)?.startsAt).toBe(cairoLocalToUtcIso(mockClock.today(), '23:30'));
    expect(today.every((s) => s.capacity === 1 && s.maxOverbook === 0)).toBe(true);
  });

  it("uses the prototype's rooms and admits the seven inpatients to their beds", () => {
    resetMockDb('demo');
    expect(db.atd.beds.map((b) => [b.code, b.status])).toEqual([
      ['102', 'occupied'],
      ['103', 'occupied'],
      ['104', 'vacant'],
      ['105', 'awaiting_exit'],
      ['106', 'cleaning'],
      ['201', 'vacant'],
      ['202', 'occupied'],
      ['205-1', 'occupied'],
      ['205-2', 'vacant'],
      ['205-3', 'vacant'],
      ['208', 'occupied'],
      ['209', 'out_of_service'],
      ['حضانة 1', 'occupied'],
      ['حضانة 2', 'vacant'],
    ]);
    const stays = Object.fromEntries(
      db.atd.admissions.map((a) => [a.admissionNo, [a.patientId, a.currentBed?.bedCode, a.status]]),
    );
    expect(stays).toEqual({
      '29220': ['pat-49901', '208', 'admitted'],
      '29198': ['pat-49833', '102', 'discharge_pending'],
      '29059': ['pat-49629', '103', 'admitted'],
      '29210': ['pat-49915', '105', 'discharge_pending'],
      '29201': ['pat-49920', '202', 'admitted'],
      '29205': ['pat-49880', '205-1', 'admitted'],
      '29158': ['pat-49958', 'حضانة 1', 'admitted'],
    });
    expect(db.atd.admissions.find((a) => a.admissionNo === '29205')).toMatchObject({
      contractClientId: 'cc-co-b',
      payerName: 'نقابة المهندسين',
    });
    expect(
      db.atd.admissions.find((a) => a.admissionNo === '29220')?.companions[0]?.fullNameAr,
    ).toBe('أحمد عبد الستار بدر');
  });

  it("uses the prototype's clinical staff only", () => {
    expect(clinicalStaff.map((s) => s.nameAr)).toEqual(
      expect.arrayContaining(['د/ عمرو حلايس', 'م/ إيمان محمود', 'م/ ياسمين محمد']),
    );
  });
});
