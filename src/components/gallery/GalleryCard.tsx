import { forwardRef, useState, useCallback, useRef, useEffect } from 'react'
import { ImageOff } from 'lucide-react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import { parseAspectRatio } from '@/lib/galleryLineage'
import type { PromptItem } from '@/types'

const PREFETCH_HOVER_DELAY_MS = 120

interface GalleryCardProps {
  item: PromptItem
  albumCount?: number
  onClick: (item: PromptItem, rect: DOMRect) => void
}

function toCssAspectRatio(aspectRatio: string): string | undefined {
  const parsed = parseAspectRatio(aspectRatio)
  return parsed ? `auto ${parsed.w} / ${parsed.h}` : undefined
}

export const GalleryCard = forwardRef<HTMLDivElement, GalleryCardProps>(
  ({ item, albumCount = 1, onClick }, ref) => {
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

    const isAlbum = albumCount > 1
    const hasThirdLayer = albumCount >= 3
    const altText = isAlbum
      ? `${item.title}，相册共 ${albumCount} 张，模型 ${item.model}`
      : `${item.title}，模型 ${item.model}`

    const card = (
      <div
        ref={ref}
        data-gallery-id={item.id}
        role="button"
        tabIndex={0}
        className={`group rounded-xl overflow-clip cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)] ${
          isAlbum ? 'relative z-10' : ''
        }`}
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
            alt={altText}
            loading="lazy"
            decoding="async"
            className="interactive-media block w-full h-auto"
            style={cssAspectRatio ? { aspectRatio: cssAspectRatio } : undefined}
            onError={handleImageError}
          />
        )}
      </div>
    )

    if (!isAlbum) return card

    return (
      <div className={`album-stack relative ${hasThirdLayer ? 'pt-2.5' : 'pt-1.5'}`}>
        {hasThirdLayer && (
          <span
            aria-hidden="true"
            className="album-spine-back pointer-events-none absolute left-4 right-4 top-0 h-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] opacity-70 dark:opacity-55"
          />
        )}
        <span
          aria-hidden="true"
          className={`album-spine-mid pointer-events-none absolute left-2 right-2 h-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[var(--bg-hover)] dark:shadow-none ${
            hasThirdLayer ? 'top-[5px]' : 'top-0'
          }`}
        />
        {card}
      </div>
    )
  }
)

GalleryCard.displayName = 'GalleryCard'
