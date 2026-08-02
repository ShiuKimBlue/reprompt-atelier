import { forwardRef, useState, useCallback } from 'react'
import { ImageOff } from 'lucide-react'
import type { PromptItem } from '@/types'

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
    const [imgError, setImgError] = useState(false)
    const cssAspectRatio = toCssAspectRatio(item.aspectRatio)

    const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      onClick(item, rect)
    }, [item, onClick])

    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        handleClick(e)
      }
    }, [handleClick])

    return (
      <div
        ref={ref}
        data-gallery-id={item.id}
        role="button"
        tabIndex={0}
        className="group rounded-xl overflow-clip cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        {imgError ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 border border-[var(--border-color)] bg-[var(--bg-input)] px-4 py-8 text-center">
            <ImageOff className="h-6 w-6 text-[var(--text-muted)]" />
            <span className="line-clamp-2 text-xs font-medium text-[var(--text-primary)]">{item.title}</span>
            <span className="text-[11px] text-[var(--text-muted)]">图片加载失败 · 点击仍可查看提示词</span>
          </div>
        ) : (
          <img
            src={item.imageUrl}
            alt={`${item.title}，模型 ${item.model}`}
            loading="lazy"
            className="block w-full h-auto transition-transform duration-200 ease-out motion-safe:group-hover:scale-[1.02]"
            style={cssAspectRatio ? { aspectRatio: cssAspectRatio } : undefined}
            onError={() => setImgError(true)}
          />
        )}
      </div>
    )
  }
)

GalleryCard.displayName = 'GalleryCard'
