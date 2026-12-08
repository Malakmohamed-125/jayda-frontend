import { describe, expect, it } from 'vitest';
import { readPreference, writePreference } from './preferences';

describe('preference storage', () => {
  it('stores only whitelisted non-sensitive keys', () => {
    writePreference('language', 'en');
    expect(readPreference('language')).toBe('en');
    writePreference('patientId' as 'language', 'pat-1');
    expect(localStorage.getItem('jayda.pref.patientId')).toBeNull();
  });
});
