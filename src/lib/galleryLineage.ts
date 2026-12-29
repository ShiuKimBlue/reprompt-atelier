import type { PromptItem } from '@/types'

export interface ArtworkLineage {
  source?: PromptItem
  derivatives: PromptItem[]
  samePromptItems: PromptItem[]
}

export function normalizePromptKey(prompt: string): string {
  return prompt.replace(/\r\n/g, '\n').trim()
}

export function getArtworkLineage(item: PromptItem, allItems: PromptItem[]): ArtworkLineage {
  const source = item.sourceId
    ? allItems.find((entry) => entry.id === item.sourceId)
    : undefined
  const derivatives = allItems
    .filter((entry) => entry.sourceId === item.id)
    .sort((a, b) => a.id.localeCompare(b.id))

  const promptKey = normalizePromptKey(item.prompt)
  const matches = allItems
    .filter((entry) => normalizePromptKey(entry.prompt) === promptKey)
    .sort((a, b) => a.id.localeCompare(b.id))
  const samePromptItems = matches.length > 1 ? matches : []

  return { source, derivatives, samePromptItems }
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
