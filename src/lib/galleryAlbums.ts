import type { PromptItem } from '@/types'

export interface GalleryAlbum {
  id: string
  cover: PromptItem
  items: PromptItem[]
}

export function normalizePromptKey(prompt: string): string {
  return prompt.replace(/\r\n/g, '\n').trim()
}

/**
 * Group artworks that share an identical prompt into deterministic albums.
 * Preserves first-appearance order from the caller's session-shuffled list while
 * sorting members inside each album by id (e.g. v1 → v2 → v3 → v4).
 */
export function groupGalleryAlbums(items: PromptItem[]): GalleryAlbum[] {
  const buckets = new Map<string, PromptItem[]>()
  const order: string[] = []

  for (const item of items) {
    const key = normalizePromptKey(item.prompt)
    const existing = buckets.get(key)
    if (existing) {
      existing.push(item)
    } else {
      buckets.set(key, [item])
      order.push(key)
    }
  }

  return order.map((key) => {
    const members = buckets.get(key)!.sort((a, b) => a.id.localeCompare(b.id))
    const cover = members[0]
    return {
      id: cover.id,
      cover,
      items: members,
    }
  })
}

export function buildLightboxSequence(albums: GalleryAlbum[]): PromptItem[] {
  return albums.flatMap((album) => album.items)
}

export function buildAlbumLookup(albums: GalleryAlbum[]): Map<string, GalleryAlbum> {
  const lookup = new Map<string, GalleryAlbum>()
  for (const album of albums) {
    for (const member of album.items) {
      lookup.set(member.id, album)
    }
  }
  return lookup
}
