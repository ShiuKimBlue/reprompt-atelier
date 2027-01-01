import { useEffect, useState, type RefObject } from 'react'

interface ScrollEdgeFadeProps {
  scrollRef: RefObject<HTMLElement | null>
  threshold?: number
  className?: string
}

/** Soft top fade + light blur overlay for independent text scroll containers. */
export function ScrollEdgeFade({
  scrollRef,
  threshold = 4,
  className = '',
}: ScrollEdgeFadeProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const sync = () => {
      const next = el.scrollTop > threshold
      setVisible((prev) => (prev === next ? prev : next))
    }
    sync()
    el.addEventListener('scroll', sync, { passive: true })
    return () => el.removeEventListener('scroll', sync)
  }, [scrollRef, threshold])

  return (
    <div
      aria-hidden="true"
      className={`scroll-edge-fade-top pointer-events-none absolute inset-x-0 top-0 z-10 h-6 transition-opacity duration-200 ease-[var(--motion-ease-out)] sm:h-7 ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  )
}
