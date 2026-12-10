import { useEffect, useRef, useState, type RefObject } from 'react';

export interface UseRevealOptions {
  threshold?: number;
  rootMargin?: string;
}

export interface UseRevealResult<T extends HTMLElement = HTMLDivElement> {
  ref: RefObject<T | null>;
  visible: boolean;
}

function shouldRevealImmediately(): boolean {
  if (typeof window === 'undefined') return true;

  if (typeof IntersectionObserver === 'undefined') return true;

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return true;

  return false;
}

export function useReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseRevealOptions = {},
): UseRevealResult<T> {
  const { threshold = 0.12, rootMargin = '0px 0px -40px 0px' } = options;
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState<boolean>(shouldRevealImmediately);

  useEffect(() => {
    if (visible) return;

    const element = ref.current;

    if (!element || shouldRevealImmediately()) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [visible, threshold, rootMargin]);

  return { ref, visible };
}
