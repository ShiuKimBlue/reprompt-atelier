import { forwardRef, useState, useCallback, useRef, useEffect } from 'react'
import { ImageOff } from 'lucide-react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import type { PromptItem } from '@/types'

const PREFETCH_HOVER_DELAY_MS = 120

interface GalleryCardProps {
  item: PromptItem
  onClick: (item: PromptItem, rect: DOMRect) => void
}

function toCssAspectRatio(aspectRatio: string): string | undefined {
  const parts = aspectRatio.split(':')
  if (parts.length !== 2) return undefined
  const w = Number.parseFloat(parts[0])
  const h = Number.parseFloat(parts[1])
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? `auto ${w} / ${h}` : undefined
}

export const GalleryCard = forwardRef<HTMLDivElement, GalleryCardProps>(
  ({ item, onClick }, ref) => {
    const [thumbFailed, setThumbFailed] = useState(false)
    const [imgError, setImgError] = useState(false)
    const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const cssAspectRatio = toCssAspectRatio(item.aspectRatio)

    const cancelPrefetch = useCallback(() => {
      if (prefetchTimerRef.current) {
        clearTimeout(prefetchTimerRef.current)
        prefetchTimerRef.current = null
      }
    }, [])

    const schedulePrefetch = useCallback(() => {
      cancelPrefetch()
      prefetchTimerRef.current = setTimeout(() => {
        prefetchTimerRef.current = null
        preloadImageAsset(item.imageUrl)
      }, PREFETCH_HOVER_DELAY_MS)
    }, [cancelPrefetch, item.imageUrl])

    useEffect(() => cancelPrefetch, [cancelPrefetch])

    const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>) => {
      cancelPrefetch()
      const rect = e.currentTarget.getBoundingClientRect()
      onClick(item, rect)
    }, [cancelPrefetch, item, onClick])

    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        handleClick(e)
      }
    }, [handleClick])

    const handleImageError = useCallback(() => {
      if (!thumbFailed && item.thumbnailUrl && item.thumbnailUrl !== item.imageUrl) {
        setThumbFailed(true)
        return
      }
      setImgError(true)
    }, [item.imageUrl, item.thumbnailUrl, thumbFailed])

    const displaySrc = thumbFailed || !item.thumbnailUrl ? item.imageUrl : item.thumbnailUrl

    return (
      <div
        ref={ref}
        data-gallery-id={item.id}
        role="button"
        tabIndex={0}
        className="group rounded-xl overflow-clip cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') schedulePrefetch()
        }}
        onPointerLeave={cancelPrefetch}
        onFocus={schedulePrefetch}
        onBlur={cancelPrefetch}
      >
        {imgError ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 border border-[var(--border-color)] bg-[var(--bg-input)] px-4 py-8 text-center">
            <ImageOff className="h-6 w-6 text-[var(--text-muted)]" />
            <span className="line-clamp-2 text-xs font-medium text-[var(--text-primary)]">{item.title}</span>
            <span className="text-[11px] text-[var(--text-muted)]">图片加载失败 · 点击仍可查看提示词</span>
          </div>
        ) : (
          <img
            src={displaySrc}
            alt={`${item.title}，模型 ${item.model}`}
            loading="lazy"
            decoding="async"
            className="interactive-media block w-full h-auto"
            style={cssAspectRatio ? { aspectRatio: cssAspectRatio } : undefined}
            onError={handleImageError}
          />
        )}
      </div>
    )
  }
)

GalleryCard.displayName = 'GalleryCard'
