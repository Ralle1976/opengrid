import { useEffect, useState } from 'react';

/**
 * Whether the viewport answers a CSS media query now. The top bar is the same component at
 * every width and asks this where the style sheets draw their own breakpoints. A document
 * without matchMedia, as the test DOM, reads as the wide layout.
 */
export const useMediaQuery = (query: string): boolean => {
  const read = () => (typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(read);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const report = () => setMatches(list.matches);
    report();
    list.addEventListener('change', report);
    return () => list.removeEventListener('change', report);
  }, [query]);

  return matches;
};
