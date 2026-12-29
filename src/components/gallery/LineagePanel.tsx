import { ArrowLeft, ArrowRight, GitBranch } from 'lucide-react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import { parseAspectRatioValue } from '@/lib/galleryLineage'
import type { PromptItem } from '@/types'

interface LineagePanelProps {
  currentItem: PromptItem
  source?: PromptItem
  derivatives: PromptItem[]
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

function getMiniThumbSize(aspectRatio: string): { width: number; height: number } {
  const maxW = 52
  const maxH = 40
  const ratio = parseAspectRatioValue(aspectRatio)
  if (ratio >= maxW / maxH) {
    const width = maxW
    return { width, height: Math.max(22, Math.round(width / ratio)) }
  }
  const height = maxH
  return { width: Math.max(22, Math.round(height * ratio)), height }
}

interface LineageRowProps {
  currentItem: PromptItem
  target: PromptItem
  kind: 'source' | 'derivative'
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
}

function LineageRow({
  currentItem,
  target,
  kind,
  onJump,
}: LineageRowProps) {
  const direction = kind === 'source' ? 'prev' : 'next'
  const crossModel = target.model !== currentItem.model
  const thumbSize = getMiniThumbSize(target.aspectRatio)
  const thumbSrc = target.thumbnailUrl || target.imageUrl

  return (
    <button
      type="button"
      onClick={() => onJump(target, direction)}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') preloadImageAsset(target.imageUrl)
      }}
      onFocus={() => preloadImageAsset(target.imageUrl)}
      aria-label={kind === 'source' ? `跳转到参考图：${target.title}` : `跳转到衍生作品：${target.title}`}
      title={kind === 'source' ? `查看参考图：${target.title}` : `查看衍生作品：${target.title}`}
      className="group/lineage flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] p-2 text-left outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
    >
      <div
        className="flex h-10 w-[52px] shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <div
          className="overflow-hidden rounded-lg bg-black/10 ring-1 ring-black/10 dark:bg-white/5 dark:ring-white/15"
          style={{ width: thumbSize.width, height: thumbSize.height }}
        >
          <img
            src={thumbSrc}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain select-none transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/lineage:scale-[1.03]"
            draggable={false}
          />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-medium text-[var(--text-primary)]">
          {target.title}
        </div>
        {crossModel && (
          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
            {target.model}
          </div>
        )}
      </div>

      {kind === 'source' ? (
        <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/lineage:-translate-x-0.5 group-hover/lineage:text-[var(--accent-primary)]" />
      ) : (
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/lineage:translate-x-0.5 group-hover/lineage:text-[var(--accent-primary)]" />
      )}
    </button>
  )
}

export function LineagePanel({
  currentItem,
  source,
  derivatives,
  onJump,
}: LineagePanelProps) {
  if (!source && derivatives.length === 0) return null

  return (
    <div className="space-y-2.5 border-b border-[var(--border-color)] px-5 py-3 sm:px-6">
      {source && (
        <div>
          <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
            <GitBranch className="h-3 w-3" />
            参考图
          </div>
          <LineageRow
            currentItem={currentItem}
            target={source}
            kind="source"
            onJump={onJump}
          />
        </div>
      )}

      {derivatives.length > 0 && (
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
              <GitBranch className="h-3 w-3" />
              衍生作品
            </span>
            <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
              {derivatives.length}
            </span>
          </div>
          <div className="max-h-[144px] space-y-1.5 overflow-y-auto p-0.5">
            {derivatives.map((child) => (
              <LineageRow
                key={child.id}
                currentItem={currentItem}
                target={child}
                kind="derivative"
                onJump={onJump}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
