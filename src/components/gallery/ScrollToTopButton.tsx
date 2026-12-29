import { useState, useEffect, useCallback } from 'react'
import { ArrowUp } from 'lucide-react'
import { useSmoothScroll } from '@/hooks/useSmoothScroll'

interface ScrollToTopButtonProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  targetRef: React.RefObject<HTMLDivElement | null>
}

export function ScrollToTopButton({ scrollContainerRef, targetRef }: ScrollToTopButtonProps) {
  const [visible, setVisible] = useState(false)
  const { scrollElementIntoView } = useSmoothScroll()

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const handleScroll = () => {
      const { scrollHeight, clientHeight } = container
      const scrollable = scrollHeight - clientHeight > 120
      const target = targetRef.current
      const pastContentTop = target
        ? container.getBoundingClientRect().top - target.getBoundingClientRect().top
        : container.scrollTop
      setVisible(scrollable && pastContentTop > 360)
    }

    handleScroll()
    const resizeObserver = new ResizeObserver(handleScroll)
    resizeObserver.observe(container)
    if (targetRef.current) resizeObserver.observe(targetRef.current)
    if (container.firstElementChild && container.firstElementChild !== targetRef.current) {
      resizeObserver.observe(container.firstElementChild)
    }
    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      resizeObserver.disconnect()
      container.removeEventListener('scroll', handleScroll)
    }
  }, [scrollContainerRef, targetRef])

  const handleClick = useCallback(() => {
    scrollElementIntoView(targetRef.current, { behavior: 'smooth', block: 'start' })
  }, [scrollElementIntoView, targetRef])

  if (!visible) return null

  return (
    <button
      type="button"
      onClick={handleClick}
      className="scroll-top-btn-enter interactive-float absolute bottom-6 right-[10px] z-40 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[rgba(76,136,255,0.22)] bg-[rgba(76,136,255,0.1)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
      style={{
        boxShadow: '0 0 16px rgba(76,136,255,0.12), 0 0 32px rgba(76,136,255,0.06)',
      }}
      title="回到瀑布流顶部"
      aria-label="回到瀑布流顶部"
    >
      <ArrowUp
        className="w-[18px] h-[18px] text-[var(--accent-primary)]"
        strokeWidth={1.8}
      />
    </button>
  )
}
