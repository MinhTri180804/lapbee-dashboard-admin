import { useLayoutEffect, useRef } from 'react';

function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = String(el.scrollHeight) + 'px';
}

/**
 * Lets a textarea grow with its content instead of scrolling inside itself.
 * Re-measures when the value changes and when the textarea's width changes
 * (a narrower box wraps into more lines).
 */
export function useAutosize<T extends HTMLTextAreaElement>(value: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    if (ref.current) fit(ref.current);
  }, [value]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit(el);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  return ref;
}
