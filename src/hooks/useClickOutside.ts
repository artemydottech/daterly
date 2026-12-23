import { RefObject, useEffect } from 'react';

export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  handler: () => void,
  excludeRefs: ReadonlyArray<RefObject<HTMLElement | null>> = [],
  closeOnFocusOutside = false,
) {
  useEffect(() => {
    function listener(e: MouseEvent | FocusEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target)) return;
      if (excludeRefs.some((r) => r.current?.contains(target))) return;
      handler();
    }
    document.addEventListener('mousedown', listener);
    if (closeOnFocusOutside) document.addEventListener('focusin', listener, true);
    return () => {
      document.removeEventListener('mousedown', listener);
      document.removeEventListener('focusin', listener, true);
    };
  }, [ref, handler, excludeRefs, closeOnFocusOutside]);
}
