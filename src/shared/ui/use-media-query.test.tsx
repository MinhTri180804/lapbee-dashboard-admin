import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NARROW_PANEL_QUERY, useMediaQuery, useNarrowPanel } from './use-media-query';

function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const queries: string[] = [];
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    queries.push(query);
    return {
      get matches() {
        return matches;
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });
  return {
    queries,
    listeners,
    set(next: boolean) {
      matches = next;
      for (const fn of listeners) fn();
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useMediaQuery', () => {
  it('follows the media query and unsubscribes on unmount', () => {
    const mq = fakeMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery('(max-width: 600px)'));
    expect(result.current).toBe(false);
    expect(mq.queries).toContain('(max-width: 600px)');
    act(() => {
      mq.set(true);
    });
    expect(result.current).toBe(true);
    unmount();
    expect(mq.listeners.size).toBe(0);
  });

  it('useNarrowPanel reads the panel breakpoint', () => {
    const mq = fakeMatchMedia(true);
    const { result } = renderHook(() => useNarrowPanel());
    expect(result.current).toBe(true);
    expect(NARROW_PANEL_QUERY).toBe('(max-width: 1199px)');
    expect(mq.queries).toContain(NARROW_PANEL_QUERY);
  });
});
