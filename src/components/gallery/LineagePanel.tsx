import { useEffect, useRef } from 'react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import type { PromptItem } from '@/types'

interface LineagePanelProps {
  currentItemId: string
  source?: PromptItem
  derivatives: PromptItem[]
  relatedItems: PromptItem[]
  prefersReducedMotion: boolean
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

interface ThumbSquareProps {
  target: PromptItem
  ariaLabel: string
  isActive?: boolean
  direction: 'prev' | 'next'
  activeRef?: React.Ref<HTMLButtonElement>
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

function ThumbSquare({
  target,
  ariaLabel,
  isActive = false,
  direction,
  activeRef,
  onJump,
}: ThumbSquareProps) {
  const thumbSrc = target.thumbnailUrl || target.imageUrl

  return (
    <button
      ref={activeRef}
      type="button"
      onClick={() => {
        if (!isActive) onJump(target, direction)
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && !isActive) preloadImageAsset(target.imageUrl)
      }}
      onFocus={() => {
        if (!isActive) preloadImageAsset(target.imageUrl)
      }}
      aria-label={ariaLabel}
      aria-current={isActive ? 'true' : undefined}
      title={target.title}
      className={`group/thumb relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[var(--bg-input)] outline-none transition-[opacity,transform,box-shadow] duration-150 ease-[var(--motion-ease-out)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] ${
        isActive
          ? 'opacity-100 ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-card)]'
          : 'opacity-85 ring-1 ring-black/10 hover:opacity-100 dark:ring-white/15'
      }`}
    >
      <img
        src={thumbSrc}
        alt=""
        loading="lazy"
        decoding="async"
        className="lineage-thumb-img h-full w-full object-cover object-center select-none"
        draggable={false}
      />
    </button>
  )
}

interface ThumbSectionProps {
  label: string
  scrollRef?: React.Ref<HTMLDivElement>
  children: React.ReactNode
}

function ThumbSection({ label, scrollRef, children }: ThumbSectionProps) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div
        ref={scrollRef}
        className="-mx-1.5 flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1.5 py-1.5"
      >
        {children}
      </div>
    </div>
  )
}

export function LineagePanel({
  currentItemId,
  source,
  derivatives,
  relatedItems,
  prefersReducedMotion,
  onJump,
}: LineagePanelProps) {
  const relatedScrollRef = useRef<HTMLDivElement | null>(null)
  const activeSquareRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const container = relatedScrollRef.current
    const active = activeSquareRef.current
    if (!container || !active) return
    const pad = 6
    const left = active.offsetLeft - pad
    const right = active.offsetLeft + active.offsetWidth + pad
    if (left < container.scrollLeft) {
      container.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion ? 'auto' : 'smooth' })
    } else if (right > container.scrollLeft + container.clientWidth) {
      container.scrollTo({
        left: right - container.clientWidth,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      })
    }
  }, [currentItemId, prefersReducedMotion])

  if (!source && derivatives.length === 0 && relatedItems.length === 0) return null

  const activeRelatedIndex = relatedItems.findIndex((entry) => entry.id === currentItemId)

  return (
    <div className="shrink-0 space-y-2.5 border-b border-[var(--border-color)] px-5 py-3 sm:px-6">
      {source && (
        <ThumbSection label="参考图">
          <ThumbSquare
            target={source}
            ariaLabel={`跳转到参考图：${source.title}`}
            direction="prev"
            onJump={onJump}
          />
        </ThumbSection>
      )}

      {derivatives.length > 0 && (
        <ThumbSection label="衍生作品">
          {derivatives.map((child) => (
            <ThumbSquare
              key={child.id}
              target={child}
              ariaLabel={`跳转到衍生作品：${child.title}`}
              direction="next"
              onJump={onJump}
            />
          ))}
        </ThumbSection>
      )}

      {relatedItems.length > 0 && (
        <ThumbSection label="相关作品" scrollRef={relatedScrollRef}>
          {relatedItems.map((entry, idx) => {
            const isActive = entry.id === currentItemId
            const direction: 'prev' | 'next' = idx < activeRelatedIndex ? 'prev' : 'next'
            return (
              <ThumbSquare
                key={entry.id}
                target={entry}
                ariaLabel={isActive ? `当前相关作品：${entry.title}` : `切换到相关作品：${entry.title}`}
                isActive={isActive}
                direction={direction}
                activeRef={isActive ? activeSquareRef : undefined}
                onJump={onJump}
              />
            )
          })}
        </ThumbSection>
      )}
    </div>
  )
}
