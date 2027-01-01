import { useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollEdgeFade } from '@/components/ui/ScrollEdgeFade'
import { RotateCcw, BookOpen, ChevronRight, ChevronLeft, Footprints, Clock, PanelLeft } from 'lucide-react'
import { useGrimoireStore } from '@/stores/useGrimoireStore'
import { useSmoothScroll } from '@/hooks/useSmoothScroll'
import { isAbortError } from '@/lib/testApiConnection'
import { MarkdownRenderer } from './MarkdownRenderer'
import { TableOfContents } from './TableOfContents'
import type { GrimoireChapter } from '@/types'

interface ChapterContentProps {
  chapters: GrimoireChapter[]
  chapterId: string | null
  sectionId: string | null
  subSectionId: string | null
  onNavigate: (chapterId: string, sectionId: string | null, subSectionId?: string | null) => void
  /** Mobile reader: open ChapterNav drawer */
  onOpenNav?: () => void
}

function ReaderHeader({
  onOpenNav,
  title,
  breadcrumb,
}: {
  onOpenNav?: () => void
  title?: string
  breadcrumb?: ReactNode
}) {
  return (
    <div className="shrink-0 bg-[var(--bg-main)] px-2 py-2 lg:px-0">
      {onOpenNav && (
        <div className="flex h-10 items-center gap-2.5 pl-12 pr-4 md:pl-4 md:pr-14 lg:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenNav}
            className="h-9 shrink-0 gap-1.5 rounded-xl border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm font-medium text-[var(--text-primary)]"
            aria-label="打开章节目录"
            title="打开章节目录"
          >
            <PanelLeft className="h-4 w-4 text-[var(--accent-primary)]" />
            目录
          </Button>
          {title && (
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-secondary)]">
              {title}
            </span>
          )}
        </div>
      )}
      <div className="hidden h-10 min-w-0 items-center lg:flex">
        <div className="min-w-0 flex-1 px-8 lg:pr-14 xl:pr-8">
          <div className="mx-auto flex h-10 max-w-3xl items-center">
            {breadcrumb}
          </div>
        </div>
        <div className="hidden w-64 shrink-0 xl:block" aria-hidden="true" />
      </div>
    </div>
  )
}

function BreadcrumbNav({
  chapter,
  section,
  subSection,
  onSelectChapter,
  onSelectSection,
  singleLine = false,
}: {
  chapter: GrimoireChapter | undefined
  section: GrimoireChapter['sections'][number] | undefined
  subSection: NonNullable<GrimoireChapter['sections'][number]['children']>[number] | undefined
  onSelectChapter: () => void
  onSelectSection: () => void
  singleLine?: boolean
}) {
  if (!chapter) return null
  return (
    <nav
      aria-label="章节路径"
      className={
        singleLine
          ? 'flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden text-sm text-[var(--text-muted)]'
          : 'mb-6 flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-[var(--text-muted)] lg:hidden'
      }
    >
      <button
        type="button"
        onClick={onSelectChapter}
        className={`${singleLine ? 'min-w-0 truncate ' : ''}${
          section || subSection
            ? 'cursor-pointer transition-colors hover:text-[var(--accent-primary)]'
            : 'cursor-default font-medium text-[var(--text-primary)]'
        }`}
      >
        {chapter.title}
      </button>
      {section && (
        <>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <button
            type="button"
            onClick={onSelectSection}
            className={`${singleLine ? 'min-w-0 truncate ' : ''}${
              subSection
                ? 'cursor-pointer transition-colors hover:text-[var(--accent-primary)]'
                : 'cursor-default font-medium text-[var(--text-primary)]'
            }`}
          >
            {section.title}
          </button>
        </>
      )}
      {subSection && (
        <>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <span className={`${singleLine ? 'min-w-0 truncate ' : ''}font-medium text-[var(--text-primary)]`}>
            {subSection.title}
          </span>
        </>
      )}
    </nav>
  )
}

export function ChapterContent({ chapters, chapterId, sectionId, subSectionId, onNavigate, onOpenNav }: ChapterContentProps) {
  const [content, setContent] = useState<string | null>(null)
  const [loadedFileId, setLoadedFileId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryToken, setRetryToken] = useState(0)
  const [contentPhase, setContentPhase] = useState<'idle' | 'entering' | 'exiting'>('idle')
  const [enterVariant, setEnterVariant] = useState<'initial' | 'prev' | 'next' | 'neutral'>('initial')
  const { prefersReducedMotion, scrollToPosition } = useSmoothScroll()
  const addRecentItem = useGrimoireStore((state) => state.addRecentItem)
  const recentItems = useGrimoireStore((state) => state.recentItems)
  const visitedItemKeys = useGrimoireStore((state) => state.visitedItemKeys)
  const contentRef = useRef<HTMLElement>(null)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enterResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasContentRef = useRef(false)
  const hasLoadedInitialRef = useRef(false)
  const prevFlatIndexRef = useRef(-1)
  const currentIndexRef = useRef(-1)
  const prefersReducedMotionRef = useRef(prefersReducedMotion)
  const scrollToPositionRef = useRef(scrollToPosition)

  useEffect(() => {
    prefersReducedMotionRef.current = prefersReducedMotion
  }, [prefersReducedMotion])

  useEffect(() => {
    scrollToPositionRef.current = scrollToPosition
  }, [scrollToPosition])

  useEffect(() => () => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    if (enterResetTimerRef.current) clearTimeout(enterResetTimerRef.current)
  }, [])

  const currentChapter = chapters.find((c) => c.id === chapterId)
  const currentSection = currentChapter?.sections.find((s) => s.id === sectionId)
  const currentSubSection = currentSection?.children?.find((s) => s.id === subSectionId)

  // Flatten all navigable items: chapter overviews + sections + sub-sections (leaf nodes)
  const flatItems = useMemo(() => {
    const items: { chapterId: string; sectionId: string | null; subSectionId: string | null; title: string }[] = []
    for (const ch of chapters) {
      items.push({ chapterId: ch.id, sectionId: null, subSectionId: null, title: ch.title })
      for (const sec of ch.sections) {
        if (sec.children && sec.children.length > 0) {
          // Section with children: add parent overview, then each child
          items.push({ chapterId: ch.id, sectionId: sec.id, subSectionId: null, title: sec.title })
          for (const child of sec.children) {
            items.push({ chapterId: ch.id, sectionId: sec.id, subSectionId: child.id, title: child.title })
          }
        } else {
          // Leaf section: add directly
          items.push({ chapterId: ch.id, sectionId: sec.id, subSectionId: null, title: sec.title })
        }
      }
    }
    return items
  }, [chapters])

  const progressPercent = flatItems.length > 0
    ? Math.min(100, Math.round((visitedItemKeys.length / flatItems.length) * 100))
    : 0
  const latestRecentItem = recentItems[0]

  const currentIndex = flatItems.findIndex(
    (item) => item.chapterId === chapterId && item.sectionId === sectionId && item.subSectionId === subSectionId
  )

  useEffect(() => {
    currentIndexRef.current = currentIndex
  }, [currentIndex])
  const prevItem = currentIndex > 0 ? flatItems[currentIndex - 1] : null
  const nextItem = currentIndex < flatItems.length - 1 ? flatItems[currentIndex + 1] : null

  const handleInternalLink = useCallback((fileId: string) => {
    for (const ch of chapters) {
      for (const sec of ch.sections) {
        if (sec.id === fileId) { onNavigate(ch.id, sec.id, null); return true }
        for (const child of (sec.children ?? [])) {
          if (child.id === fileId) { onNavigate(ch.id, sec.id, child.id); return true }
        }
      }
      if (ch.id === fileId) { onNavigate(ch.id, null, null); return true }
    }
    return false
  }, [chapters, onNavigate])

  useEffect(() => {
    const fileId = subSectionId ?? sectionId ?? chapterId
    if (!fileId) {
      queueMicrotask(() => {
        setContent(null)
        setLoadedFileId(null)
        hasContentRef.current = false
        hasLoadedInitialRef.current = false
        prevFlatIndexRef.current = -1
        setError(null)
        setLoading(false)
        setContentPhase('idle')
      })
      return
    }

    const controller = new AbortController()
    const reducedMotion = prefersReducedMotionRef.current
    if (enterResetTimerRef.current) {
      clearTimeout(enterResetTimerRef.current)
      enterResetTimerRef.current = null
    }

    // Trigger exit transition for previous content, then swap to loading/entering
    if (!reducedMotion && hasContentRef.current) {
      setContentPhase('exiting')
      exitTimerRef.current = setTimeout(() => {
        setContent(null)
        setLoadedFileId(null)
        hasContentRef.current = false
        setContentPhase('idle')
        setLoading(true)
        setError(null)
      }, 180)
    } else {
      queueMicrotask(() => {
        setLoading(true)
        setError(null)
        setContent(null)
        setLoadedFileId(null)
        hasContentRef.current = false
        setContentPhase('idle')
      })
    }

    fetch(`/data/grimoire/chapters/${fileId}.md`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`加载失败 (${res.status})`)
        const contentType = res.headers.get('content-type') ?? ''
        if (contentType.includes('text/html')) {
          throw new Error('章节文件不存在或返回了异常页面')
        }
        return res.text()
      })
      .then((text) => {
        if (controller.signal.aborted) return
        if (exitTimerRef.current) {
          clearTimeout(exitTimerRef.current)
          exitTimerRef.current = null
        }
        const stillReduced = prefersReducedMotionRef.current
        const targetIndex = currentIndexRef.current
        const prevIndex = prevFlatIndexRef.current
        const nextVariant: 'initial' | 'prev' | 'next' | 'neutral' = !hasLoadedInitialRef.current
          ? 'initial'
          : targetIndex >= 0 && prevIndex >= 0 && targetIndex !== prevIndex
            ? targetIndex > prevIndex
              ? 'next'
              : 'prev'
            : 'neutral'
        hasLoadedInitialRef.current = true
        prevFlatIndexRef.current = targetIndex

        setEnterVariant(nextVariant)
        setContent(text)
        setLoadedFileId(fileId)
        hasContentRef.current = true
        setLoading(false)
        setContentPhase(stillReduced ? 'idle' : 'entering')
        if (!stillReduced) {
          enterResetTimerRef.current = setTimeout(() => {
            setContentPhase('idle')
            enterResetTimerRef.current = null
          }, nextVariant === 'initial' ? 390 : 260)
        }
        const title = currentSubSection?.title ?? currentSection?.title ?? currentChapter?.title ?? fileId
        const path = [currentChapter?.title, currentSection?.title, currentSubSection?.title].filter(Boolean).join(' / ')
        addRecentItem({ chapterId: chapterId!, sectionId, subSectionId, title, path })
        scrollToPositionRef.current(contentRef.current, { top: 0, behavior: 'auto' })
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return
        if (exitTimerRef.current) {
          clearTimeout(exitTimerRef.current)
          exitTimerRef.current = null
        }
        setContent(null)
        setLoadedFileId(null)
        hasContentRef.current = false
        setError(err instanceof Error ? err.message : '加载失败')
        setLoading(false)
        setContentPhase('idle')
      })

    return () => {
      controller.abort()
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current)
        exitTimerRef.current = null
      }
      if (enterResetTimerRef.current) {
        clearTimeout(enterResetTimerRef.current)
        enterResetTimerRef.current = null
      }
    }
  }, [addRecentItem, chapterId, currentChapter?.title, currentSection?.title, currentSubSection?.title, sectionId, subSectionId, retryToken])

  if (!chapterId) {
    return (
      <div className="flex flex-1 flex-col min-w-0">
        <ReaderHeader onOpenNav={onOpenNav} title="魔导书导读" />
        <div className="flex flex-1 items-center justify-center px-4 py-8 text-[var(--text-muted)] sm:px-6 md:px-8">
        <div className="w-full max-w-lg text-center">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--accent-light)] mx-auto mb-3">
            <BookOpen className="h-5 w-5 text-[var(--accent-primary)]" />
          </div>
          <p className="text-lg mb-2">选择一个章节开始阅读</p>
          <p className="text-sm">
            {onOpenNav
              ? '点上方「目录」选择章节，或在目录里搜索关键词快速定位'
              : '从左侧目录选择章节或搜索关键词快速定位'}
          </p>

          {visitedItemKeys.length > 0 && (
            <div className="mt-8 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/80 p-4 text-left">
              <div className="mb-3 flex items-center gap-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--text-secondary)]">
                  <Footprints className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  学习足迹
                </div>
                {latestRecentItem && (
                  <button
                    type="button"
                    onClick={() => onNavigate(latestRecentItem.chapterId, latestRecentItem.sectionId, latestRecentItem.subSectionId)}
                    className="ml-auto max-w-[220px] truncate text-right text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-primary)] cursor-pointer"
                    title={`${latestRecentItem.path || latestRecentItem.title}`}
                  >
                    <Clock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                    最近阅读：{latestRecentItem.title}
                  </button>
                )}
                <span className="shrink-0 text-[var(--text-muted)]">已探索 {visitedItemKeys.length} / {flatItems.length}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-input)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    )
  }

  const activePageTitle = currentSubSection?.title ?? currentSection?.title ?? currentChapter?.title ?? ''

  return (
    <div className="flex-1 flex flex-col overflow-hidden min-w-0">
      <ReaderHeader
        onOpenNav={onOpenNav}
        title={activePageTitle}
        breadcrumb={(
          <BreadcrumbNav
            chapter={currentChapter}
            section={currentSection}
            subSection={currentSubSection}
            onSelectChapter={() => onNavigate(chapterId!, null)}
            onSelectSection={() => onNavigate(chapterId!, sectionId!)}
            singleLine
          />
        )}
      />
      <div className="flex-1 flex overflow-hidden min-w-0">
      <div className="relative flex flex-1 min-w-0 flex-col overflow-hidden">
      <ScrollEdgeFade scrollRef={contentRef} />
      <div ref={contentRef as React.RefObject<HTMLDivElement>} className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-gutter-stable px-4 pt-6 pb-10 sm:px-6 sm:pb-12 md:px-8 lg:pr-14 xl:pr-8">
        <div className="max-w-3xl mx-auto min-w-0">
          {/* Breadcrumb (mobile/tablet; desktop shows it in ReaderHeader) */}
          <BreadcrumbNav
            chapter={currentChapter}
            section={currentSection}
            subSection={currentSubSection}
            onSelectChapter={() => onNavigate(chapterId!, null)}
            onSelectSection={() => onNavigate(chapterId!, sectionId!)}
          />

          {loading && (
            <div className="space-y-4">
              <div className="h-8 w-1/3 shimmer rounded" />
              <div className="h-4 w-full shimmer rounded" />
              <div className="h-4 w-3/4 shimmer rounded" />
              <div className="h-4 w-full shimmer rounded" />
              <div className="h-4 w-1/2 shimmer rounded" />
            </div>
          )}

          {error && (
            <div className="text-center py-12">
              <p className="text-red-500 mb-4">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetryToken((token) => token + 1)}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                重试
              </Button>
            </div>
          )}

          {content && (
            <div
              key={loadedFileId ?? 'empty'}
              className={
                contentPhase === 'exiting'
                  ? 'grimoire-content-exit'
                  : contentPhase === 'entering'
                    ? enterVariant === 'initial'
                      ? 'grimoire-content-enter'
                      : enterVariant === 'next'
                        ? 'grimoire-chapter-enter-next'
                        : enterVariant === 'prev'
                          ? 'grimoire-chapter-enter-prev'
                          : 'grimoire-chapter-enter'
                    : ''
              }
            >
              <MarkdownRenderer content={content} onNavigate={handleInternalLink} />
            </div>
          )}

          {/* Previous / Next navigation */}
          {content && (prevItem || nextItem) && (
            <div className="mt-12 flex items-center justify-between gap-4 border-t border-[var(--border-color)] pt-6">
              {prevItem ? (
                <button
                  type="button"
                  onClick={() => onNavigate(prevItem.chapterId, prevItem.sectionId, prevItem.subSectionId)}
                  className="group flex min-w-0 max-w-[46%] cursor-pointer items-center gap-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-primary)]"
                >
                  <ChevronLeft className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover:-translate-x-0.5" />
                  <span className="truncate">{prevItem.title}</span>
                </button>
              ) : <div />}
              {nextItem ? (
                <button
                  type="button"
                  onClick={() => onNavigate(nextItem.chapterId, nextItem.sectionId, nextItem.subSectionId)}
                  className="group flex min-w-0 max-w-[46%] cursor-pointer items-center gap-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-primary)]"
                >
                  <span className="truncate">{nextItem.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover:translate-x-0.5" />
                </button>
              ) : <div />}
            </div>
          )}
        </div>
      </div>
      </div>

      <TableOfContents contentRef={contentRef} content={content} loading={loading} />
      </div>
    </div>
  )
}
