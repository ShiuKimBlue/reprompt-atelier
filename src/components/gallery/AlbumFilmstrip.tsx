import { useEffect, useRef } from 'react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import { parseAspectRatioValue } from '@/lib/galleryLineage'
import type { PromptItem } from '@/types'

interface AlbumFilmstripProps {
  items: PromptItem[]
  activeItemId: string
  prefersReducedMotion: boolean
  onSelect: (target: PromptItem, direction: 'prev' | 'next') => void
}

function getThumbSize(aspectRatio: string): { width: number; height: number } {
  const height = 36
  const ratio = parseAspectRatioValue(aspectRatio)
  return {
    width: Math.min(64, Math.max(24, Math.round(height * ratio))),
    height,
  }
}

export function AlbumFilmstrip({
  items,
  activeItemId,
  prefersReducedMotion,
  onSelect,
}: AlbumFilmstripProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null)
  const activeIndex = items.findIndex((entry) => entry.id === activeItemId)

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    })
  }, [activeItemId, prefersReducedMotion])

  if (items.length < 2) return null

  return (
    <div
      data-album-filmstrip
      role="group"
      aria-label={`同提示词相册，共 ${items.length} 张`}
      className="flex h-[56px] w-full shrink-0 items-center justify-center gap-3 border-t border-white/10 bg-black/30 px-3 sm:px-5"
    >
      <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto px-1.5 py-1.5">
        {items.map((entry, idx) => {
          const isActive = entry.id === activeItemId
          const size = getThumbSize(entry.aspectRatio)
          const thumbSrc = entry.thumbnailUrl || entry.imageUrl
          const direction: 'prev' | 'next' = idx < activeIndex ? 'prev' : 'next'

          return (
            <button
              key={entry.id}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => {
                if (!isActive) onSelect(entry, direction)
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && !isActive) preloadImageAsset(entry.imageUrl)
              }}
              onFocus={() => {
                if (!isActive) preloadImageAsset(entry.imageUrl)
              }}
              aria-label={`第 ${idx + 1} 张：${entry.title}`}
              aria-current={isActive ? 'true' : undefined}
              title={entry.title}
              className={`relative shrink-0 cursor-pointer overflow-hidden rounded-lg outline-none transition-[opacity,transform,box-shadow] duration-150 ease-[var(--motion-ease-out)] focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-offset-1 focus-visible:ring-offset-black/70 ${
                isActive
                  ? 'opacity-100 ring-2 ring-white/90 shadow-[0_2px_8px_rgba(0,0,0,0.45)]'
                  : 'opacity-55 ring-1 ring-white/15 hover:opacity-90'
              }`}
              style={{ width: size.width, height: size.height }}
            >
              <img
                src={thumbSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover select-none"
                draggable={false}
              />
            </button>
          )
        })}
      </div>

      {activeIndex >= 0 && (
        <span className="shrink-0 whitespace-nowrap text-[11px] font-medium tabular-nums text-white/70">
          {activeIndex + 1} / {items.length}
        </span>
      )}
    </div>
  )
}
