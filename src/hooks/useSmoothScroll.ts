import { useCallback } from 'react'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

export function useSmoothScroll() {
  const prefersReducedMotion = usePrefersReducedMotion()

  const scrollToPosition = useCallback(
    (
      container: HTMLElement | null | undefined,
      options: { top?: number; left?: number; behavior?: ScrollBehavior }
    ) => {
      if (!container) return
      const requestedBehavior = options.behavior ?? 'smooth'
      const behavior: ScrollBehavior =
        requestedBehavior !== 'smooth'
          ? requestedBehavior
          : prefersReducedMotion
            ? 'auto'
            : 'smooth'
      container.scrollTo({
        top: options.top,
        left: options.left,
        behavior,
      })
    },
    [prefersReducedMotion]
  )

  const scrollElementIntoView = useCallback(
    (
      element: HTMLElement | null | undefined,
      options: ScrollIntoViewOptions = { behavior: 'smooth', block: 'start' }
    ) => {
      if (!element) return
      const requestedBehavior = options.behavior ?? 'smooth'
      const behavior: ScrollBehavior =
        requestedBehavior !== 'smooth'
          ? requestedBehavior
          : prefersReducedMotion
            ? 'auto'
            : 'smooth'
      element.scrollIntoView({ ...options, behavior })
    },
    [prefersReducedMotion]
  )

  return {
    prefersReducedMotion,
    scrollToPosition,
    scrollElementIntoView,
  }
}
