import type { PromptItem } from '@/types'

export interface ArtworkLineage {
  source?: PromptItem
  derivatives: PromptItem[]
}

export interface CardLineageBadge {
  kind: 'source' | 'derivative' | 'chain'
  label: string
}

export function getArtworkLineage(item: PromptItem, allItems: PromptItem[]): ArtworkLineage {
  const source = item.sourceId
    ? allItems.find((entry) => entry.id === item.sourceId)
    : undefined
  const derivatives = allItems
    .filter((entry) => entry.sourceId === item.id)
    .sort((a, b) => a.id.localeCompare(b.id))
  return { source, derivatives }
}

export function countDerivativesBySource(allItems: PromptItem[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const entry of allItems) {
    if (!entry.sourceId) continue
    counts.set(entry.sourceId, (counts.get(entry.sourceId) ?? 0) + 1)
  }
  return counts
}

export function getCardLineageBadge(
  item: PromptItem,
  derivativesCount: number,
): CardLineageBadge | null {
  const hasSource = Boolean(item.sourceId)
  if (hasSource && derivativesCount > 0) {
    return { kind: 'chain', label: `图生图 · +${derivativesCount}` }
  }
  if (hasSource) {
    return { kind: 'derivative', label: '图生图' }
  }
  if (derivativesCount > 0) {
    return { kind: 'source', label: `衍生 · ${derivativesCount}` }
  }
  return null
}

export function formatRatioDelta(fromRatio: string, toRatio: string): string {
  const from = fromRatio.trim()
  const to = toRatio.trim()
  if (!from || !to || from === to) return ''
  return `${from} → ${to}`
}

export function parseAspectRatio(aspectRatio: string): { w: number; h: number } | null {
  const parts = aspectRatio.split(':')
  if (parts.length !== 2) return null
  const w = Number.parseFloat(parts[0])
  const h = Number.parseFloat(parts[1])
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null
  return { w, h }
}

export function parseAspectRatioValue(aspectRatio: string): number {
  const parsed = parseAspectRatio(aspectRatio)
  return parsed ? parsed.w / parsed.h : 1
}
