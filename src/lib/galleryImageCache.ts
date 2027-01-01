interface NaturalDims {
  w: number
  h: number
}

interface NetworkInformationLike {
  saveData?: boolean
}

const naturalDimsCache = new Map<string, NaturalDims>()
const loadedFullUrls = new Set<string>()
const inFlightPreloads = new Map<string, HTMLImageElement>()

function isSaveDataEnabled(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection
  return Boolean(connection?.saveData)
}

export function getCachedNaturalDims(imageUrl: string): NaturalDims | undefined {
  return naturalDimsCache.get(imageUrl)
}

export function cacheNaturalDims(imageUrl: string, w: number, h: number): void {
  if (w <= 0 || h <= 0) return
  naturalDimsCache.set(imageUrl, { w, h })
}

export function isFullImageLoaded(imageUrl: string): boolean {
  return loadedFullUrls.has(imageUrl)
}

export function markFullImageLoaded(imageUrl: string, w?: number, h?: number): void {
  loadedFullUrls.add(imageUrl)
  inFlightPreloads.delete(imageUrl)
  if (w && h) cacheNaturalDims(imageUrl, w, h)
}

export function unmarkFullImageLoaded(imageUrl: string): void {
  loadedFullUrls.delete(imageUrl)
}

/** Preload an original artwork once with in-flight deduplication and Save-Data respect. */
export function preloadImageAsset(imageUrl: string): void {
  if (!imageUrl || loadedFullUrls.has(imageUrl) || inFlightPreloads.has(imageUrl)) return
  if (isSaveDataEnabled()) return

  const img = new Image()
  inFlightPreloads.set(imageUrl, img)
  img.onload = () => {
    cacheNaturalDims(imageUrl, img.naturalWidth, img.naturalHeight)
    const done = () => {
      markFullImageLoaded(imageUrl, img.naturalWidth, img.naturalHeight)
    }
    if (img.decode) {
      img.decode().then(done, () => {
        inFlightPreloads.delete(imageUrl)
      })
    } else {
      done()
    }
  }
  img.onerror = () => {
    inFlightPreloads.delete(imageUrl)
  }
  img.src = imageUrl
}
