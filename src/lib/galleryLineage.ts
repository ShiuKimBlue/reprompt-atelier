import type { PromptItem } from '@/types'

export interface ArtworkLineage {
  source?: PromptItem
  derivatives: PromptItem[]
  relatedItems: PromptItem[]
}

export interface GalleryLineageIndex {
  byId: Map<string, PromptItem>
  derivativesBySourceId: Map<string, PromptItem[]>
  collectionById: Map<string, PromptItem[]>
}

function compareIdsNaturally(a: PromptItem, b: PromptItem): number {
  return a.id.localeCompare(b.id, undefined, { numeric: true })
}

export function normalizePromptKey(prompt: string): string {
  return prompt.replace(/\r\n/g, '\n').trim()
}

export function buildLineageIndex(allItems: PromptItem[]): GalleryLineageIndex {
  const byId = new Map<string, PromptItem>()
  const derivativesBySourceId = new Map<string, PromptItem[]>()
  const collectionById = new Map<string, PromptItem[]>()

  for (const item of allItems) {
    byId.set(item.id, item)
    if (item.sourceId) {
      const list = derivativesBySourceId.get(item.sourceId)
      if (list) list.push(item)
      else derivativesBySourceId.set(item.sourceId, [item])
    }
    if (item.collectionId) {
      const list = collectionById.get(item.collectionId)
      if (list) list.push(item)
      else collectionById.set(item.collectionId, [item])
    }
  }

  for (const list of derivativesBySourceId.values()) list.sort(compareIdsNaturally)
  for (const list of collectionById.values()) list.sort(compareIdsNaturally)

  return { byId, derivativesBySourceId, collectionById }
}

export function getArtworkLineage(item: PromptItem, index: GalleryLineageIndex): ArtworkLineage {
  const source = item.sourceId ? index.byId.get(item.sourceId) : undefined
  const derivatives = index.derivativesBySourceId.get(item.id) ?? []

  let relatedItems: PromptItem[] = []
  if (item.collectionId) {
    const members = index.collectionById.get(item.collectionId) ?? []
    const directedIds = new Set<string>()
    if (source) directedIds.add(source.id)
    for (const child of derivatives) directedIds.add(child.id)

    const deduped = members.filter((entry) => !directedIds.has(entry.id))
    relatedItems = deduped.length > 1 ? deduped : []
  }

  return { source, derivatives, relatedItems }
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
