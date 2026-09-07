import { useState, useEffect, useCallback } from 'react'
import { useSmoothScroll } from '@/hooks/useSmoothScroll'

interface TocItem {
  id: string
  text: string
  level: number
}

interface TableOfContentsProps {
  contentRef: React.RefObject<HTMLElement | null>
  content: string | null
  loading?: boolean
}

export function TableOfContents({ contentRef, content, loading = false }: TableOfContentsProps) {
  const [headings, setHeadings] = useState<TocItem[]>([])
  const [activeId, setActiveId] = useState<string>('')
  const { scrollToPosition } = useSmoothScroll()

  useEffect(() => {
    let cancelled = false
    if (!content) {
      queueMicrotask(() => {
        if (cancelled) return
        setHeadings([])
        setActiveId('')
      })
      return () => {
        cancelled = true
      }
    }

    const container = contentRef.current
    if (!container) return

    const getHeadingElements = () =>
      Array.from(container.querySelectorAll<HTMLElement>('h1, h2, h3')).filter(
        (el) => Boolean(el.id) && el.isConnected
      )

    let elements: HTMLElement[] = []

    const syncActiveHeading = () => {
      if (elements.length === 0 || elements.some((el) => !el.isConnected)) {
        elements = getHeadingElements()
      }
      if (elements.length === 0) {
        setActiveId('')
        return
      }
      const { scrollTop, scrollHeight, clientHeight } = container
      if (scrollTop <= 2) {
        setActiveId(elements[0].id)
        return
      }
      if (scrollHeight > clientHeight && scrollHeight - scrollTop - clientHeight <= 4) {
        setActiveId(elements[elements.length - 1].id)
        return
      }
      const containerTop = container.getBoundingClientRect().top
      const threshold = containerTop + 48
      let currentId = elements[0].id
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= threshold) {
          currentId = el.id
        } else {
          break
        }
      }
      setActiveId(currentId)
    }

    const syncHeadings = () => {
      elements = getHeadingElements()
      const items: TocItem[] = elements.map((el) => ({
        id: el.id,
        text: el.textContent ?? '',
        level: parseInt(el.tagName.charAt(1), 10),
      }))
      setHeadings(items)
      syncActiveHeading()
    }

    let rafId = 0
    const scheduleSync = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        if (!cancelled) syncHeadings()
      })
    }

    // Run before first paint so headings populate in sync without a stale flash
    queueMicrotask(() => {
      if (!cancelled) syncHeadings()
    })

    const mutationObserver = new MutationObserver(scheduleSync)
    mutationObserver.observe(container, { childList: true, subtree: true })
    const resizeObserver = new ResizeObserver(syncActiveHeading)
    resizeObserver.observe(container)
    container.addEventListener('scroll', syncActiveHeading, { passive: true })
    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      mutationObserver.disconnect()
      resizeObserver.disconnect()
      container.removeEventListener('scroll', syncActiveHeading)
    }
  }, [contentRef, content])

  const handleClick = useCallback(
    (headingId: string) => {
      const container = contentRef.current
      if (!container) return
      const target = container.querySelector<HTMLElement>(`#${CSS.escape(headingId)}`)
      if (!target) return
      const containerRect = container.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      scrollToPosition(container, {
        top: container.scrollTop + targetRect.top - containerRect.top - 20,
        behavior: 'smooth',
      })
    },
    [contentRef, scrollToPosition]
  )

  return (
    <aside
      aria-label={headings.length > 0 ? '本页目录' : undefined}
      aria-hidden={headings.length === 0 || undefined}
      className="hidden w-64 max-h-full shrink-0 overflow-y-auto pt-14 pb-8 pr-6 xl:block"
    >
      {loading && !content ? (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="h-4 w-10 shimmer rounded" />
          <div className="h-3.5 w-4/5 shimmer rounded" />
          <div className="h-3.5 w-3/5 shimmer rounded" />
          <div className="h-3.5 w-2/3 shimmer rounded" />
        </div>
      ) : headings.length > 0 ? (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">目录</h3>
          <nav className="space-y-1">
            {headings.map((heading) => (
              <button
                key={heading.id}
                type="button"
                onClick={() => handleClick(heading.id)}
                className={`block w-full cursor-pointer rounded text-left text-sm py-1 truncate transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50 ${
                  heading.level === 2 ? 'pl-0' : heading.level === 3 ? 'pl-4' : 'pl-0'
                } ${
                  activeId === heading.id
                    ? 'text-[var(--accent-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--accent-primary)]'
                }`}
              >
                {heading.text}
              </button>
            ))}
          </nav>
        </div>
      ) : null}
    </aside>
  )
}
