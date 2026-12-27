import { useSyncExternalStore } from 'react';

/** Whether a CSS media query matches, kept up to date (false where there is no `matchMedia`). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined;
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => (typeof window !== 'undefined' ? (window.matchMedia?.(query).matches ?? false) : false),
    () => false,
  );
}

/** Wide screens, where the Inspector floats over the viewport instead of narrowing it. */
export const WIDE = '(min-width: 1280px)';

/** Phones: the library and the inspector are sheets below the viewport. */
export const NARROW = '(max-width: 767px)';
