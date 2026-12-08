import { describe, expect, it } from 'vitest';
import { canonicalJson, payloadHash } from './canonical-hash';
import { robsonGroup, type RobsonInput } from './robson';
import { aldreteTotal, eddFromLmp, gestationalWeeks } from './scores';
import { vitalFlag, vitalFlags } from './vitals';

const base: RobsonInput = {
  parity: 0,
  previousCsCount: 0,
  fetusCount: 1,
  presentation: 'cephalic',
  gestationalWeeks: 39,
  laborOnset: 'spontaneous',
};

describe('Robson ten-group classification', () => {
  it.each<[Partial<RobsonInput>, number]>([
    [{}, 1],
    [{ laborOnset: 'induced' }, 2],
    [{ laborOnset: 'pre_labor_cs' }, 2],
    [{ parity: 2 }, 3],
    [{ parity: 1, laborOnset: 'induced' }, 4],
    [{ parity: 1, laborOnset: 'pre_labor_cs' }, 4],
    [{ parity: 1, previousCsCount: 1 }, 5],
    [{ presentation: 'breech' }, 6],
    [{ parity: 1, presentation: 'breech', previousCsCount: 1 }, 7],
    [{ fetusCount: 2, presentation: 'breech' }, 8],
    [{ presentation: 'transverse_oblique', previousCsCount: 2 }, 9],
    [{ gestationalWeeks: 34, previousCsCount: 1 }, 10],
  ])('%o -> group %i', (change, group) => {
    expect(robsonGroup({ ...base, ...change })).toBe(group);
  });
});

describe('scores and dates', () => {
  it('sums the Aldrete items', () => {
    expect(
      aldreteTotal({
        activity: 2,
        respiration: 2,
        circulation: 1,
        consciousness: 1,
        oxygenSaturation: 2,
      }),
    ).toBe(8);
  });
  it('derives the EDD by Naegele and the gestational age', () => {
    expect(eddFromLmp('2026-03-01')).toBe('2026-12-06');
    expect(gestationalWeeks('2026-03-01', '2026-12-06')).toBe(40);
    expect(gestationalWeeks('2026-12-10', '2026-12-06')).toBe(0);
  });
});

describe('vital sign flags (highlight only)', () => {
  const ranges = [
    { measure: 'pulse' as const, low: 50, high: 110, unit: '/min' },
    { measure: 'spo2' as const, low: 94, high: null, unit: '%' },
  ];
  it('flags low and high values and ignores empty or unknown measures', () => {
    expect(vitalFlag('pulse', 120, ranges)).toBe('high');
    expect(vitalFlag('pulse', 40, ranges)).toBe('low');
    expect(vitalFlag('pulse', 80, ranges)).toBeNull();
    expect(vitalFlag('spo2', 99, ranges)).toBeNull();
    expect(vitalFlag('tempC', 39, ranges)).toBeNull();
    expect(vitalFlag('pulse', null, ranges)).toBeNull();
    expect(vitalFlags({ pulse: 130, spo2: 90, tempC: null }, ranges)).toEqual({
      pulse: 'high',
      spo2: 'low',
    });
  });
});

describe('canonical payload hash', () => {
  it('ignores key order and undefined values', async () => {
    expect(canonicalJson({ b: 1, a: [true, null], c: undefined })).toBe('{"a":[true,null],"b":1}');
    const one = await payloadHash({ x: 1, y: { b: 2, a: 'z' } });
    const two = await payloadHash({ y: { a: 'z', b: 2 }, x: 1 });
    expect(one).toBe(two);
    expect(one).toMatch(/^[0-9a-f]{64}$/);
    expect(await payloadHash({ x: 2 })).not.toBe(one);
  });
});
