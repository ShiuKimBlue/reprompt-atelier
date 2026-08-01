import { useState, useCallback, useRef, useMemo, useEffect } from 'react'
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

export function GalleryView() {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const {
    gallerySelectedModel: selectedModel,
    galleryHeroRequestId,
    galleryViewMode,
    setGallerySelectedModel: setSelectedModel,
    setGalleryViewMode,
  } = useUIStore()
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const skipNextContentRestoreRef = useRef(false)
  const { scrollToPosition, scrollElementIntoView } = useSmoothScroll()

  const shuffledData = useMemo(() => stableShuffledData, [])

  const models = useMemo(() => {
    const set = new Set(rawData.map(item => item.model))
    return Array.from(set).sort()
  }, [])

  useEffect(() => {
    if (selectedModel && !models.includes(selectedModel)) setSelectedModel(null)
  }, [models, selectedModel, setSelectedModel])

  const items = useMemo(() => {
    return selectedModel
      ? shuffledData.filter(item => item.model === selectedModel)
      : shuffledData
  }, [selectedModel, shuffledData])

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    if (galleryViewMode === 'hero') {
      container.scrollTo({ top: 0, behavior: 'auto' })
      return
    }

    if (skipNextContentRestoreRef.current) {
      skipNextContentRestoreRef.current = false
      return
    }

    requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
    })
  }, [galleryViewMode, selectedModel])

  useEffect(() => {
    if (galleryHeroRequestId === 0) return
    scrollToPosition(scrollContainerRef.current, { top: 0, behavior: 'smooth' })
  }, [galleryHeroRequestId, scrollToPosition])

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
    <div className="relative h-full overflow-hidden">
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
              <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto sm:ml-2 sm:gap-2">
                <ModelPill
                  label="全部"
                  active={selectedModel === null}
                  onClick={() => setSelectedModel(null)}
                />
                {models.map(model => (
                  <ModelPill
                    key={model}
                    label={model}
                    active={selectedModel === model}
                    onClick={() => setSelectedModel(model)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Grid area */}
          <div className="flex-1 p-4 sm:p-6">
            <Masonry
              breakpointCols={BREAKPOINTS}
              className="flex gap-4"
              columnClassName="bg-clip-padding"
            >
              {items.map((item) => (
                <div
                  key={item.id}
                  className="mb-4"
                >
                  <GalleryCard item={item} onClick={handleCardClick} />
                </div>
              ))}
            </Masonry>
          </div>

          {/* Lightbox */}
          {lightbox && (
            <Lightbox
              item={lightbox.item}
              items={items}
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

function ModelPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
      style={{
        background: active ? 'var(--accent-primary)' : 'var(--bg-input)',
        color: active ? '#fff' : 'var(--text-secondary)',
        border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
      }}
    >
      {label}
    </button>
  )
}
