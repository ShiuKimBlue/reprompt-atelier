import { forwardRef, useState, useCallback, useRef, useMemo, useEffect, useLayoutEffect } from 'react'
import Masonry from 'react-masonry-css'
import { Palette } from 'lucide-react'
import { GalleryCard } from './GalleryCard'
import { GalleryHero } from './GalleryHero'
import { Lightbox } from './Lightbox'
import { ScrollToTopButton } from './ScrollToTopButton'
import { useUIStore } from '@/stores/useUIStore'
import { useSmoothScroll } from '@/hooks/useSmoothScroll'
import galleryData from '@/data/gallery/gallery.json'
import type { PromptItem } from '@/types'

const BREAKPOINTS = {
  default: 5,
  1280: 3,
  1024: 2,
  640: 1,
}

const rawData = galleryData as PromptItem[]
const stableShuffledData = shuffleArray(rawData)

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

interface LightboxState {
  item: PromptItem
  rect: DOMRect
}

interface PillIndicatorBox {
  ready: boolean
  left: number
  top: number
  width: number
  height: number
  animated: boolean
}

const ALL_MODELS_KEY = '__all__'

/** Compute target scrollLeft to center a pill in an overflowing strip, keeping neighbors peekable. */
function getCenteredPillScrollLeft(wrapper: HTMLElement, btn: HTMLElement): number | null {
  const maxScroll = wrapper.scrollWidth - wrapper.clientWidth
  if (maxScroll <= 1) return null
  const idealLeft = btn.offsetLeft - (wrapper.clientWidth - btn.offsetWidth) / 2
  return Math.max(0, Math.min(maxScroll, Math.round(idealLeft)))
}

export function GalleryView() {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const {
    gallerySelectedModel: selectedModel,
    galleryHeroRequestId,
    galleryViewMode,
    setGallerySelectedModel: setSelectedModel,
    setGalleryViewMode,
  } = useUIStore()
  const [filterView, setFilterView] = useState<{ model: string | null; animate: boolean }>({
    model: selectedModel,
    animate: false,
  })
  const [pillIndicator, setPillIndicator] = useState<PillIndicatorBox>({
    ready: false,
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    animated: false,
  })
  const [pillOverflow, setPillOverflow] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  })
  const [draggingPills, setDraggingPills] = useState(false)
  const [headerScrolled, setHeaderScrolled] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const pillScrollRef = useRef<HTMLDivElement>(null)
  const pillInnerRef = useRef<HTMLDivElement>(null)
  const pillButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const pillDragRef = useRef<{
    pointerId: number
    startX: number
    startScrollLeft: number
    dragging: boolean
  } | null>(null)
  const suppressPillClickRef = useRef(false)
  const hasMeasuredPillRef = useRef(false)
  const prevPillKeyRef = useRef<string | null>(null)
  const isFirstViewSyncRef = useRef(true)
  const prevSelectedModelRef = useRef(selectedModel)
  const prevHeroRequestIdRef = useRef(galleryHeroRequestId)
  const skipNextContentRestoreRef = useRef(false)
  const { prefersReducedMotion, scrollToPosition, scrollElementIntoView } = useSmoothScroll()

  if (filterView.model !== selectedModel) {
    setFilterView({ model: selectedModel, animate: true })
  }

  const models = useMemo(() => {
    const set = new Set(rawData.map(item => item.model))
    return Array.from(set).sort()
  }, [])

  useEffect(() => {
    if (selectedModel && !models.includes(selectedModel)) setSelectedModel(null)
  }, [models, selectedModel, setSelectedModel])

  const items = useMemo(() => {
    return selectedModel
      ? stableShuffledData.filter(item => item.model === selectedModel)
      : stableShuffledData
  }, [selectedModel])

  const activePillKey = selectedModel ?? ALL_MODELS_KEY

  const syncPillIndicator = useCallback((animated: boolean) => {
    const btn = pillButtonRefs.current[activePillKey]
    if (!btn) return
    setPillIndicator({
      ready: true,
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
      animated,
    })
  }, [activePillKey])

  const syncPillOverflow = useCallback(() => {
    const wrapper = pillScrollRef.current
    if (!wrapper) return
    const maxScroll = wrapper.scrollWidth - wrapper.clientWidth
    const nextLeft = maxScroll > 1 && wrapper.scrollLeft > 2
    const nextRight = maxScroll > 1 && wrapper.scrollLeft < maxScroll - 2
    setPillOverflow((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight },
    )
  }, [])

  const centerActivePill = useCallback((animated: boolean) => {
    const wrapper = pillScrollRef.current
    const btn = pillButtonRefs.current[activePillKey]
    if (!wrapper || !btn) return
    const targetLeft = getCenteredPillScrollLeft(wrapper, btn)
    if (targetLeft === null) return
    if (Math.abs(wrapper.scrollLeft - targetLeft) <= 1) return
    // Scroll only the horizontal pill strip so it never fights vertical page scrolling.
    wrapper.scrollTo({
      left: targetLeft,
      behavior: animated && !prefersReducedMotion ? 'smooth' : 'auto',
    })
  }, [activePillKey, prefersReducedMotion])

  useLayoutEffect(() => {
    const hasMeasured = hasMeasuredPillRef.current
    const pillChanged = prevPillKeyRef.current !== null && prevPillKeyRef.current !== activePillKey
    const animated = hasMeasured && pillChanged && !prefersReducedMotion
    hasMeasuredPillRef.current = true
    prevPillKeyRef.current = activePillKey
    syncPillIndicator(animated)

    if (pillChanged) {
      centerActivePill(true)
    } else if (!hasMeasured) {
      centerActivePill(false)
    }
  }, [activePillKey, models.length, prefersReducedMotion, syncPillIndicator, centerActivePill])

  useEffect(() => {
    const inner = pillInnerRef.current
    const wrapper = pillScrollRef.current
    if ((!inner && !wrapper) || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      syncPillIndicator(false)
      centerActivePill(false)
      syncPillOverflow()
    })
    if (inner) observer.observe(inner)
    if (wrapper) observer.observe(wrapper)
    return () => observer.disconnect()
  }, [syncPillIndicator, centerActivePill, syncPillOverflow])

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const wasFirstSync = isFirstViewSyncRef.current
    const modelChanged = prevSelectedModelRef.current !== selectedModel
    const heroRequested = prevHeroRequestIdRef.current !== galleryHeroRequestId
    isFirstViewSyncRef.current = false
    prevSelectedModelRef.current = selectedModel
    prevHeroRequestIdRef.current = galleryHeroRequestId

    if (galleryViewMode === 'hero') {
      if (heroRequested) {
        scrollToPosition(container, { top: 0, behavior: 'smooth' })
      } else {
        container.scrollTo({ top: 0, behavior: 'auto' })
      }
      return
    }

    if (skipNextContentRestoreRef.current) {
      skipNextContentRestoreRef.current = false
      return
    }

    if (!wasFirstSync && modelChanged && contentRef.current) {
      const frameId = requestAnimationFrame(() => {
        if (!contentRef.current) return
        const targetTop = contentRef.current.offsetTop
        if (Math.abs(container.scrollTop - targetTop) > 4) {
          // Use container.scrollTo instead of scrollIntoView so it doesn't collide with pill wrapper scrollTo.
          scrollToPosition(container, { top: targetTop, behavior: 'smooth' })
        }
      })
      return () => cancelAnimationFrame(frameId)
    }

    const frameId = requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
    })
    return () => cancelAnimationFrame(frameId)
  }, [galleryViewMode, galleryHeroRequestId, selectedModel, scrollElementIntoView, scrollToPosition])

  const syncHeaderScrolled = useCallback(() => {
    const scroller = scrollContainerRef.current
    const content = contentRef.current
    if (!scroller || !content) return
    const next = scroller.scrollTop > content.offsetTop + 4
    setHeaderScrolled((prev) => (prev === next ? prev : next))
  }, [])

  const scrollToContent = useCallback(() => {
    skipNextContentRestoreRef.current = true
    setGalleryViewMode('content')
    scrollElementIntoView(contentRef.current, { behavior: 'smooth', block: 'start' })
  }, [scrollElementIntoView, setGalleryViewMode])

  const handleCardClick = useCallback((item: PromptItem, rect: DOMRect) => {
    setLightbox({ item, rect })
  }, [])

  const handleSelectLightboxItem = useCallback((item: PromptItem) => {
    setLightbox((prev) => (prev ? { ...prev, item } : null))
  }, [])

  const handleCloseLightbox = useCallback(() => {
    setLightbox(null)
  }, [])

  const finishPillDrag = useCallback((wrapper: HTMLDivElement, pointerId: number) => {
    const drag = pillDragRef.current
    if (!drag || drag.pointerId !== pointerId) return
    pillDragRef.current = null
    if (drag.dragging) {
      setDraggingPills(false)
      if (wrapper.hasPointerCapture?.(pointerId)) {
        try {
          wrapper.releasePointerCapture(pointerId)
        } catch {
          // Ignore if capture already released by browser
        }
      }
      // Reset after synthetic click dispatch turn so a drag without click never eats keyboard activation.
      requestAnimationFrame(() => {
        suppressPillClickRef.current = false
      })
    }
  }, [])

  const canScrollPills = pillOverflow.left || pillOverflow.right
  const pillMaskImage = canScrollPills
      ? `linear-gradient(to right, ${pillOverflow.left ? 'transparent 0, #000 14px' : '#000 0'}, ${pillOverflow.right ? '#000 calc(100% - 14px), transparent 100%' : '#000 100%'})`
      : undefined

  return (
    <div className="relative h-full overflow-clip">
      <div
        ref={scrollContainerRef}
        onScroll={syncHeaderScrolled}
        className="h-full overflow-y-auto overflow-x-hidden scrollbar-gutter-stable"
      >
        {/* Hero */}
        <GalleryHero onStart={scrollToContent} />

        {/* Content phase */}
        <div ref={contentRef} className="flex min-h-full flex-col">
          {/* Sticky header with frosted glass + feathered scroll edge */}
          <div className="sticky top-0 z-10 shrink-0 p-2">
            <div
              aria-hidden="true"
              data-scrolled={headerScrolled ? 'true' : 'false'}
              className="gallery-header-surface pointer-events-none absolute inset-0"
            />
            <div
              aria-hidden="true"
              className={`gallery-scroll-edge pointer-events-none absolute inset-x-0 top-full h-5 transition-opacity duration-200 ease-[var(--motion-ease-out)] sm:h-6 ${
                headerScrolled ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <div className="relative z-10 flex h-10 items-center gap-1.5 pl-10 pr-2 sm:gap-3 sm:pl-12 sm:pr-4 md:pl-4 md:pr-14">
              <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-light)] sm:flex">
                <Palette className="h-5 w-5 text-[var(--accent-primary)]" />
              </div>
              <h1 className="shrink-0 text-sm font-semibold text-[var(--text-primary)] sm:text-xl">咒术画廊</h1>
              {/* Model filter pills */}
              <div
                ref={pillScrollRef}
                onScroll={syncPillOverflow}
                onPointerDown={(e) => {
                  suppressPillClickRef.current = false
                  if (e.pointerType === 'touch' || e.button !== 0) return
                  const wrapper = pillScrollRef.current
                  if (!wrapper || wrapper.scrollWidth - wrapper.clientWidth <= 1) return
                  pillDragRef.current = {
                    pointerId: e.pointerId,
                    startX: e.clientX,
                    startScrollLeft: wrapper.scrollLeft,
                    dragging: false,
                  }
                }}
                onPointerMove={(e) => {
                  const drag = pillDragRef.current
                  const wrapper = pillScrollRef.current
                  if (!drag || !wrapper || drag.pointerId !== e.pointerId) return
                  const dx = e.clientX - drag.startX
                  if (!drag.dragging) {
                    if (Math.abs(dx) < 6) return
                    drag.dragging = true
                    suppressPillClickRef.current = true
                    setDraggingPills(true)
                    try {
                      wrapper.setPointerCapture(e.pointerId)
                    } catch {
                      // Ignore synthetic event environments
                    }
                  }
                  wrapper.scrollLeft = drag.startScrollLeft - dx
                }}
                onPointerUp={(e) => finishPillDrag(e.currentTarget, e.pointerId)}
                onPointerCancel={(e) => finishPillDrag(e.currentTarget, e.pointerId)}
                onClickCapture={(e) => {
                  if (!suppressPillClickRef.current) return
                  suppressPillClickRef.current = false
                  e.preventDefault()
                  e.stopPropagation()
                }}
                className={`no-scrollbar min-w-0 flex-1 overflow-x-auto overscroll-x-contain touch-pan-x select-none py-1 -my-1 sm:ml-2 ${
                  draggingPills ? 'cursor-grabbing [&_*]:!cursor-grabbing' : canScrollPills ? 'cursor-grab' : ''
                }`}
                style={
                  pillMaskImage
                    ? { maskImage: pillMaskImage, WebkitMaskImage: pillMaskImage }
                    : undefined
                }
              >
                <div ref={pillInnerRef} className="relative flex w-max items-center gap-1.5 sm:gap-2">
                  {pillIndicator.ready && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-0 top-0 z-0 rounded-lg border border-[var(--accent-primary)] bg-[var(--accent-primary)] ${
                        pillIndicator.animated && !prefersReducedMotion
                          ? 'transition-[transform,width] duration-200 ease-[var(--motion-ease-out)]'
                          : ''
                      }`}
                      style={{
                        width: pillIndicator.width,
                        height: pillIndicator.height,
                        transform: `translate3d(${pillIndicator.left}px, ${pillIndicator.top}px, 0)`,
                      }}
                    />
                  )}
                  <ModelPill
                    ref={(el) => { pillButtonRefs.current[ALL_MODELS_KEY] = el }}
                    label="全部"
                    active={selectedModel === null}
                    indicatorReady={pillIndicator.ready}
                    onClick={() => setSelectedModel(null)}
                  />
                  {models.map(model => (
                    <ModelPill
                      key={model}
                      ref={(el) => { pillButtonRefs.current[model] = el }}
                      label={model}
                      active={selectedModel === model}
                      indicatorReady={pillIndicator.ready}
                      onClick={() => setSelectedModel(model)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Grid area */}
          <div className="flex-1 p-4 sm:p-6">
            <div
              key={selectedModel ?? ALL_MODELS_KEY}
              className={filterView.animate && !prefersReducedMotion ? 'gallery-grid-enter' : ''}
            >
              <Masonry
                breakpointCols={BREAKPOINTS}
                className="flex gap-4"
                columnClassName="bg-clip-padding"
              >
                {items.map((item, index) => (
                  <div
                    key={item.id}
                    className={`mb-4 ${filterView.animate && !prefersReducedMotion && index < 8 ? 'gallery-card-enter' : ''}`}
                    style={filterView.animate && !prefersReducedMotion && index < 8 ? { animationDelay: `${index * 16}ms` } : undefined}
                  >
                    <GalleryCard item={item} onClick={handleCardClick} />
                  </div>
                ))}
              </Masonry>
            </div>
          </div>

          {/* Lightbox */}
          {lightbox && (
            <Lightbox
              item={lightbox.item}
              items={items}
              allItems={stableShuffledData}
              originRect={lightbox.rect}
              onSelectItem={handleSelectLightboxItem}
              onClose={handleCloseLightbox}
            />
          )}
        </div>
      </div>

      {/* Back to top button */}
      <ScrollToTopButton scrollContainerRef={scrollContainerRef} targetRef={contentRef} />
    </div>
  )
}

function ModelPillRaw(
  {
    label,
    active,
    indicatorReady,
    onClick,
  }: {
    label: string
    active: boolean
    indicatorReady: boolean
    onClick: () => void
  },
  ref: React.ForwardedRef<HTMLButtonElement>,
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="interactive-pill relative z-10 shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
      style={{
        background: active ? (indicatorReady ? 'transparent' : 'var(--accent-primary)') : 'var(--bg-input)',
        color: active ? '#fff' : 'var(--text-secondary)',
        border: active
          ? `1px solid ${indicatorReady ? 'transparent' : 'var(--accent-primary)'}`
          : '1px solid var(--border-color)',
      }}
    >
      {label}
    </button>
  )
}

const ModelPill = forwardRef(ModelPillRaw)
