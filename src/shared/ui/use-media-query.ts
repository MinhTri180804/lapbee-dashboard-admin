import { useCallback, useSyncExternalStore } from 'react';

/** Below this width a detail panel is a dialog instead of a column next to its list. */
export const NARROW_PANEL_QUERY = '(max-width: 1199px)';

function hasMatchMedia(): boolean {
  return typeof window.matchMedia === 'function';
}

/** Whether `query` matches now; re-renders when it changes. `false` without `matchMedia`. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!hasMatchMedia()) return () => undefined;
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => {
        mq.removeEventListener('change', onChange);
      };
    },
    [query],
  );
  const read = () => hasMatchMedia() && window.matchMedia(query).matches;
  return useSyncExternalStore(subscribe, read, () => false);
}

/** True on screens too narrow for a detail panel column (the panel then opens as a dialog). */
export function useNarrowPanel(): boolean {
  return useMediaQuery(NARROW_PANEL_QUERY);
}
