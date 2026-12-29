import { ArrowLeft, ArrowRight, Columns2, GitBranch } from 'lucide-react'
import { preloadImageAsset } from '@/lib/galleryImageCache'
import { formatRatioDelta, parseAspectRatioValue } from '@/lib/galleryLineage'
import type { PromptItem } from '@/types'

interface LineagePanelProps {
  currentItem: PromptItem
  source?: PromptItem
  derivatives: PromptItem[]
  comparePartnerId?: string | null
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
  onToggleCompare?: (target: PromptItem) => void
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
  isComparing: boolean
  onJump: (target: PromptItem, direction: 'prev' | 'next') => void
  onToggleCompare?: (target: PromptItem) => void
}

function LineageRow({
  currentItem,
  target,
  kind,
  isComparing,
  onJump,
  onToggleCompare,
}: LineageRowProps) {
  const direction = kind === 'source' ? 'prev' : 'next'
  const ratioDelta =
    kind === 'source'
      ? formatRatioDelta(target.aspectRatio, currentItem.aspectRatio)
      : formatRatioDelta(currentItem.aspectRatio, target.aspectRatio)
  const crossModel = target.model !== currentItem.model
  const metaText = [ratioDelta || target.aspectRatio, crossModel ? target.model : '']
    .filter(Boolean)
    .join(' · ')
  const thumbSize = getMiniThumbSize(target.aspectRatio)
  const thumbSrc = target.thumbnailUrl || target.imageUrl

  return (
    <div
      className="flex items-center gap-1.5 rounded-xl border p-1.5 transition-colors"
      style={{
        background: isComparing ? 'var(--accent-light)' : 'var(--bg-input)',
        borderColor: isComparing ? 'color-mix(in srgb, var(--accent-primary) 45%, transparent)' : 'var(--border-color)',
      }}
    >
      <button
        type="button"
        onClick={() => onJump(target, direction)}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') preloadImageAsset(target.imageUrl)
        }}
        onFocus={() => preloadImageAsset(target.imageUrl)}
        aria-label={kind === 'source' ? `跳转到参考底图：${target.title}` : `跳转到衍生作品：${target.title}`}
        title={kind === 'source' ? `查看参考底图：${target.title}` : `查看衍生作品：${target.title}`}
        className="group/lineage flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg p-1 text-left outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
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
          <div className="flex items-center gap-1">
            <span className="truncate text-xs font-medium text-[var(--text-primary)]">
              {target.title}
            </span>
            {kind === 'source' ? (
              <ArrowLeft className="h-3 w-3 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/lineage:-translate-x-0.5 group-hover/lineage:text-[var(--accent-primary)]" />
            ) : (
              <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-[var(--motion-ease-out)] group-hover/lineage:translate-x-0.5 group-hover/lineage:text-[var(--accent-primary)]" />
            )}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)] tabular-nums">
            {metaText}
          </div>
        </div>
      </button>

      {onToggleCompare && (
        <button
          type="button"
          data-lineage-compare={target.id}
          onClick={() => onToggleCompare(target)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') preloadImageAsset(target.imageUrl)
          }}
          onFocus={() => preloadImageAsset(target.imageUrl)}
          aria-pressed={isComparing}
          aria-label={isComparing ? '退出并排对比' : `与${target.title}并排对比`}
          title={isComparing ? '退出并排对比 (C / Esc)' : '并排对比 (C)'}
          className="interactive-pill inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
          style={{
            background: isComparing ? 'var(--accent-primary)' : 'var(--bg-card)',
            color: isComparing ? '#fff' : 'var(--text-secondary)',
            borderColor: isComparing ? 'var(--accent-primary)' : 'var(--border-color)',
          }}
        >
          <Columns2 className="h-3.5 w-3.5" />
          <span>{isComparing ? '退出' : '对比'}</span>
        </button>
      )}
    </div>
  )
}

export function LineagePanel({
  currentItem,
  source,
  derivatives,
  comparePartnerId = null,
  onJump,
  onToggleCompare,
}: LineagePanelProps) {
  if (!source && derivatives.length === 0) return null

  return (
    <div className="space-y-2.5 border-b border-[var(--border-color)] px-5 py-3 sm:px-6">
      {source && (
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
              <GitBranch className="h-3 w-3" />
              参考底图
            </span>
            {currentItem.relation && (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  background: 'var(--accent-light)',
                  color: 'var(--accent-primary)',
                }}
              >
                {currentItem.relation}
              </span>
            )}
          </div>
          <LineageRow
            currentItem={currentItem}
            target={source}
            kind="source"
            isComparing={comparePartnerId === source.id}
            onJump={onJump}
            onToggleCompare={onToggleCompare}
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
                isComparing={comparePartnerId === child.id}
                onJump={onJump}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
