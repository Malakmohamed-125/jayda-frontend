import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authActions } from './auth-store';
import { useIdleSignOut } from './use-idle-sign-out';

describe('useIdleSignOut (A-09 provisional timeout)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('signs out after the inactivity period', () => {
    const signOut = vi.spyOn(authActions, 'signOut').mockResolvedValue();
    renderHook(() => {
      useIdleSignOut(15);
    });
    vi.advanceTimersByTime(15 * 60_000 - 1);
    expect(signOut).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(signOut).toHaveBeenCalledWith('idle');
  });

  it('restarts the timer on user activity and stops on unmount', () => {
    const signOut = vi.spyOn(authActions, 'signOut').mockResolvedValue();
    const { unmount } = renderHook(() => {
      useIdleSignOut(1);
    });
    vi.advanceTimersByTime(50_000);
    window.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(50_000);
    expect(signOut).not.toHaveBeenCalled();
    unmount();
    vi.advanceTimersByTime(120_000);
    expect(signOut).not.toHaveBeenCalled();
  });
});
