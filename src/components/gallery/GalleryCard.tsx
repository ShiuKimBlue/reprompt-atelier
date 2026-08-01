import { forwardRef, useState, useCallback } from 'react'
import { ImageOff } from 'lucide-react'
import type { PromptItem } from '@/types'

interface GalleryCardProps {
  item: PromptItem
  onClick: (item: PromptItem, rect: DOMRect) => void
}

export const GalleryCard = forwardRef<HTMLDivElement, GalleryCardProps>(
  ({ item, onClick }, ref) => {
    const [imgError, setImgError] = useState(false)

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
        className="rounded-xl overflow-hidden cursor-pointer outline-none transition-transform duration-200 ease-out hover:scale-[1.015] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]"
        style={{ contentVisibility: 'auto', containIntrinsicSize: '300px 400px' }}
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
            className="w-full h-auto block"
            onError={() => setImgError(true)}
          />
        )}
      </div>
    )
  }
)

GalleryCard.displayName = 'GalleryCard'
