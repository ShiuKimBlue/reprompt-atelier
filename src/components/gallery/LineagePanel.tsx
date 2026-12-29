import { preloadImageAsset } from '@/lib/galleryImageCache'
import type { PromptItem } from '@/types'

interface LineagePanelProps {
  currentItemId: string
  source?: PromptItem
  derivatives: PromptItem[]
  samePromptItems: PromptItem[]
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

interface ThumbSquareProps {
  target: PromptItem
  ariaLabel: string
  isActive?: boolean
  direction: 'prev' | 'next'
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

function ThumbSquare({
  target,
  ariaLabel,
  isActive = false,
  direction,
  onJump,
}: ThumbSquareProps) {
  const thumbSrc = target.thumbnailUrl || target.imageUrl

  return (
    <button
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
        className="h-full w-full object-cover object-center select-none transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/thumb:scale-[1.04]"
        draggable={false}
      />
    </button>
  )
}

interface ThumbSectionProps {
  label: string
  children: React.ReactNode
}

function ThumbSection({ label, children }: ThumbSectionProps) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {children}
      </div>
    </div>
  )
}

export function LineagePanel({
  currentItemId,
  source,
  derivatives,
  samePromptItems,
  onJump,
}: LineagePanelProps) {
  if (!source && derivatives.length === 0 && samePromptItems.length === 0) return null

  const activeSimilarIndex = samePromptItems.findIndex((entry) => entry.id === currentItemId)

  return (
    <div className="space-y-3 border-b border-[var(--border-color)] px-5 py-3 sm:px-6">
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

      {samePromptItems.length > 0 && (
        <ThumbSection label="相似作品">
          {samePromptItems.map((entry, idx) => {
            const isActive = entry.id === currentItemId
            const direction: 'prev' | 'next' = idx < activeSimilarIndex ? 'prev' : 'next'
            return (
              <ThumbSquare
                key={entry.id}
                target={entry}
                ariaLabel={isActive ? `当前相似作品：${entry.title}` : `切换到相似作品：${entry.title}`}
                isActive={isActive}
                direction={direction}
                onJump={onJump}
              />
            )
          })}
        </ThumbSection>
      )}
    </div>
  )
}
