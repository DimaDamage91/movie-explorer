import { useEffect, useRef, useState } from 'react';

// Background trailers are only mounted while their section is on screen, so a
// video never keeps playing (or downloading) after the user scrolls away.
export function useInView<T extends Element>(active = true) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    if (!active) return;

    const node = ref.current;
    if (!node || typeof IntersectionObserver !== 'function') return;

    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.15 },
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [active]);

  return { containerRef: ref, inView };
}
