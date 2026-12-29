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
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const pillScrollRef = useRef<HTMLDivElement>(null)
  const pillInnerRef = useRef<HTMLDivElement>(null)
  const pillButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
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

  useLayoutEffect(() => {
    const hasMeasured = hasMeasuredPillRef.current
    const pillChanged = prevPillKeyRef.current !== null && prevPillKeyRef.current !== activePillKey
    const animated = hasMeasured && pillChanged && !prefersReducedMotion
    hasMeasuredPillRef.current = true
    prevPillKeyRef.current = activePillKey
    syncPillIndicator(animated)

    // Scroll only the horizontal pill strip so it never fights vertical page scrolling.
    const wrapper = pillScrollRef.current
    const btn = pillButtonRefs.current[activePillKey]
    if (pillChanged && wrapper && btn) {
      const btnLeft = btn.offsetLeft
      const btnRight = btnLeft + btn.offsetWidth
      const viewLeft = wrapper.scrollLeft
      const viewRight = viewLeft + wrapper.clientWidth
      if (btnLeft < viewLeft) {
        wrapper.scrollTo({ left: btnLeft, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
      } else if (btnRight > viewRight) {
        wrapper.scrollTo({ left: btnRight - wrapper.clientWidth, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
      }
    }
  }, [activePillKey, models.length, prefersReducedMotion, syncPillIndicator])

  useEffect(() => {
    const el = pillInnerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => syncPillIndicator(false))
    observer.observe(el)
    return () => observer.disconnect()
  }, [syncPillIndicator])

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
      const distanceFromContentTop = Math.abs(
        contentRef.current.getBoundingClientRect().top - container.getBoundingClientRect().top,
      )
      if (distanceFromContentTop > 4) {
        scrollElementIntoView(contentRef.current, { behavior: 'smooth', block: 'start' })
      }
      return
    }

    const frameId = requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
    })
    return () => cancelAnimationFrame(frameId)
  }, [galleryViewMode, galleryHeroRequestId, selectedModel, scrollElementIntoView, scrollToPosition])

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

  return (
    <div className="relative h-full overflow-clip">
      <div ref={scrollContainerRef} className="h-full overflow-y-auto overflow-x-hidden scrollbar-gutter-stable">
        {/* Hero */}
        <GalleryHero onStart={scrollToContent} />

        {/* Content phase */}
        <div ref={contentRef} className="flex min-h-full flex-col">
          {/* Sticky header with model filter */}
          <div className="sticky top-0 z-10 shrink-0 border-b border-[var(--border-color)] bg-[var(--bg-main)] p-2">
            <div className="flex h-10 items-center gap-1.5 pl-10 pr-10 sm:gap-3 sm:pl-12 sm:pr-12 md:pl-4 md:pr-14">
              <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-light)] sm:flex">
                <Palette className="h-5 w-5 text-[var(--accent-primary)]" />
              </div>
              <h1 className="shrink-0 text-sm font-semibold text-[var(--text-primary)] sm:text-xl">咒术画廊</h1>
              {/* Model filter pills */}
              <div ref={pillScrollRef} className="no-scrollbar min-w-0 flex-1 overflow-x-auto sm:ml-2">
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
