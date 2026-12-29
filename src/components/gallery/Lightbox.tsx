import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Copy, Check, AlertCircle, ChevronLeft, ChevronRight, ImageOff, RotateCcw } from 'lucide-react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'
import {
  cacheNaturalDims,
  getCachedNaturalDims,
  isFullImageLoaded,
  markFullImageLoaded,
  preloadImageAsset,
} from '@/lib/galleryImageCache'
import { getArtworkLineage, parseAspectRatio } from '@/lib/galleryLineage'
import { CompareStage } from './CompareStage'
import { LineagePanel } from './LineagePanel'
import type { PromptItem } from '@/types'

const PANEL_WIDTH = 360
const OPEN_MS = 420
const CLOSE_MS = 260
const CLOSE_UNMOUNT_MS = 280
const SLIDE_CLEAR_MS = 300
const FULL_FADE_MS = 200
const THUMB_UNMOUNT_FALLBACK_MS = 320
const EDGE_REVEAL_PX = 120

interface OutgoingSlide {
  key: number
  imageUrl: string
  direction: 'prev' | 'next'
}

interface RectBox {
  left: number
  top: number
  width: number
  height: number
}

interface LightboxProps {
  item: PromptItem
  items?: PromptItem[]
  allItems?: PromptItem[]
  originRect: DOMRect
  onSelectItem?: (item: PromptItem) => void
  onClose: () => void
}

function toBox(rect: DOMRect | RectBox): RectBox {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
}

function centerOf(box: RectBox) {
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
  }
}

/** Viewport First/Last invert: map Last-sized element to First appearance. */
function invertFromFirstToLast(first: RectBox, last: RectBox) {
  if (last.width <= 0 || last.height <= 0) {
    return { dx: 0, dy: 0, sx: 1, sy: 1 }
  }
  const f = centerOf(first)
  const l = centerOf(last)
  return {
    dx: f.x - l.x,
    dy: f.y - l.y,
    sx: first.width / last.width,
    sy: first.height / last.height,
  }
}

function remeasureOriginCard(itemId: string, fallback: RectBox): RectBox {
  const el = document.querySelector<HTMLElement>(`[data-gallery-id="${CSS.escape(itemId)}"]`)
  if (!el) return fallback
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return fallback
  return toBox(rect)
}

/** Provisional layout dims from metadata so FLIP can start before natural size loads. */
function dimsFromAspectRatio(aspectRatio: string): { w: number; h: number } {
  const parsed = parseAspectRatio(aspectRatio)
  return parsed ? { w: parsed.w * 100, h: parsed.h * 100 } : { w: 1200, h: 800 }
}

export function Lightbox({ item, items, allItems, originRect, onSelectItem, onClose }: LightboxProps) {
  const [phase, setPhase] = useState<'entering' | 'open' | 'exiting'>('entering')
  /** Only clip shell after open FLIP settles — clipping mid-travel eats edge cards. */
  const [clipShell, setClipShell] = useState(false)
  const [firstRect, setFirstRect] = useState<RectBox>(() => toBox(originRect))
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))
  const [imgDims, setImgDims] = useState<{ w: number; h: number }>(() =>
    getCachedNaturalDims(item.imageUrl) ?? dimsFromAspectRatio(item.aspectRatio),
  )
  const [fullLoaded, setFullLoaded] = useState(() => isFullImageLoaded(item.imageUrl))
  const [fullFadeComplete, setFullFadeComplete] = useState(() => isFullImageLoaded(item.imageUrl))
  const [fullError, setFullError] = useState(false)
  const [thumbError, setThumbError] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [edgeNavActive, setEdgeNavActive] = useState(false)
  const [hoveredControl, setHoveredControl] = useState<'close' | 'prev' | 'next' | null>(null)
  const [slideEpoch, setSlideEpoch] = useState(0)
  const [switchDirection, setSwitchDirection] = useState<'prev' | 'next' | null>(null)
  const [incomingAnimating, setIncomingAnimating] = useState(false)
  const [outgoingSlide, setOutgoingSlide] = useState<OutgoingSlide | null>(null)
  const [hasSwitched, setHasSwitched] = useState(false)
  const [comparePartnerId, setComparePartnerId] = useState<string | null>(null)
  const [exitingFromCompare, setExitingFromCompare] = useState(false)
  const { status: copyStatus, copy, reset: resetCopy } = useCopyToClipboard()
  const {
    status: sourceCopyStatus,
    copy: copySource,
    reset: resetSourceCopy,
  } = useCopyToClipboard()
  const overlayRef = useRef<HTMLDivElement>(null)
  const latestItemIdRef = useRef(item.id)
  const currentItemRef = useRef(item)
  const bothFailed = fullError && (thumbError || !item.thumbnailUrl)
  const bothFailedRef = useRef(bothFailed)
  const mountedRef = useRef(true)
  const fullLoadedRef = useRef(fullLoaded)
  const fullFadeCompleteRef = useRef(fullFadeComplete)
  const retryTokenRef = useRef(retryToken)
  const thumbFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closingRef = useRef(false)
  const hasCompletedOpenRef = useRef(false)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchCounterRef = useRef(0)
  const switchAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()

  const copied = copyStatus === 'copied'
  const copyFailed = copyStatus === 'failed'
  const sourceCopied = sourceCopyStatus === 'copied'
  const sourceCopyFailed = sourceCopyStatus === 'failed'

  const lineage = useMemo(
    () => getArtworkLineage(item, allItems ?? items ?? [item]),
    [item, allItems, items],
  )
  const hasSource = Boolean(lineage.source)
  const comparePair = useMemo(() => {
    if (!comparePartnerId) return null
    if (lineage.source?.id === comparePartnerId) {
      return { source: lineage.source, derivative: item }
    }
    const child = lineage.derivatives.find((entry) => entry.id === comparePartnerId)
    if (child) {
      return { source: item, derivative: child }
    }
    return null
  }, [comparePartnerId, lineage, item])
  const isComparing = Boolean(comparePair)
  const isComparingRef = useRef(isComparing)
  const exitCompareRef = useRef<() => void>(() => {})
  const toggleDefaultCompareRef = useRef<() => void>(() => {})
  const comparePartnerIdRef = useRef<string | null>(comparePartnerId)

  const hasMultiple = Boolean(items && items.length > 1)
  const currentIndex = useMemo(() => {
    if (!items || items.length === 0) return -1
    return items.findIndex((entry) => entry.id === item.id)
  }, [items, item.id])

  const prevItem =
    hasMultiple && currentIndex >= 0
      ? items![(currentIndex - 1 + items!.length) % items!.length]
      : undefined
  const nextItem =
    hasMultiple && currentIndex >= 0
      ? items![(currentIndex + 1) % items!.length]
      : undefined

  const clearClipTimer = useCallback(() => {
    if (clipTimerRef.current) {
      clearTimeout(clipTimerRef.current)
      clipTimerRef.current = null
    }
  }, [])

  const clearThumbFadeTimer = useCallback(() => {
    if (thumbFadeTimerRef.current) {
      clearTimeout(thumbFadeTimerRef.current)
      thumbFadeTimerRef.current = null
    }
  }, [])

  const switchToItem = useCallback((
    target: PromptItem | undefined,
    direction?: 'prev' | 'next',
    options?: { skipSlide?: boolean },
  ) => {
    if (!target || !onSelectItem || closingRef.current) return
    const previous = currentItemRef.current
    const prevHadError = bothFailedRef.current
    const switchId = ++switchCounterRef.current
    const targetLoaded = isFullImageLoaded(target.imageUrl)

    clearThumbFadeTimer()
    retryTokenRef.current = 0
    setComparePartnerId(null)
    setFullLoaded(targetLoaded)
    setFullFadeComplete(targetLoaded)
    setFullError(false)
    setThumbError(false)
    setRetryToken(0)
    const nextDims = getCachedNaturalDims(target.imageUrl) ?? dimsFromAspectRatio(target.aspectRatio)
    setImgDims((prev) => (prev.w === nextDims.w && prev.h === nextDims.h ? prev : nextDims))
    resetCopy()
    resetSourceCopy()
    clearClipTimer()
    setClipShell(true)
    setSlideEpoch(switchId)

    if (switchAnimTimerRef.current) {
      clearTimeout(switchAnimTimerRef.current)
      switchAnimTimerRef.current = null
    }

    if (!prefersReducedMotion && direction && !options?.skipSlide) {
      setHasSwitched(true)
      setSwitchDirection(direction)
      setIncomingAnimating(true)
      setOutgoingSlide(
        prevHadError
          ? null
          : {
              key: switchId,
              imageUrl: isFullImageLoaded(previous.imageUrl) || !previous.thumbnailUrl
                ? previous.imageUrl
                : previous.thumbnailUrl,
              direction,
            },
      )
      switchAnimTimerRef.current = setTimeout(() => {
        if (switchCounterRef.current !== switchId) return
        switchAnimTimerRef.current = null
        setOutgoingSlide(null)
        setIncomingAnimating(false)
      }, SLIDE_CLEAR_MS)
    } else {
      setSwitchDirection(null)
      setIncomingAnimating(false)
      setOutgoingSlide(null)
    }

    onSelectItem(target)
    const card = document.querySelector<HTMLElement>(`[data-gallery-id="${CSS.escape(target.id)}"]`)
    card?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (!active || active === document.body) {
        overlayRef.current?.querySelector<HTMLElement>('button[data-lightbox-primary-copy]')?.focus()
      }
    })
  }, [clearClipTimer, clearThumbFadeTimer, onSelectItem, prefersReducedMotion, resetCopy, resetSourceCopy])

  const exitCompare = useCallback(() => {
    const partnerId = comparePartnerIdRef.current
    const active = document.activeElement as HTMLElement | null
    const focusInsideStage = Boolean(
      active && (active === document.body || active.closest('[data-compare-stage]')),
    )
    setComparePartnerId(null)
    if (focusInsideStage) {
      requestAnimationFrame(() => {
        if (!mountedRef.current || closingRef.current) return
        const targetBtn = partnerId
          ? overlayRef.current?.querySelector<HTMLElement>(
              `button[data-lineage-compare="${CSS.escape(partnerId)}"]`,
            )
          : null
        ;(targetBtn ?? overlayRef.current?.querySelector<HTMLElement>('button[data-lightbox-primary-copy]'))?.focus()
      })
    }
  }, [])

  const handleToggleCompare = useCallback((target: PromptItem) => {
    if (closingRef.current) return
    if (comparePartnerIdRef.current === target.id) {
      exitCompare()
      return
    }
    preloadImageAsset(target.imageUrl)
    setHasSwitched(true)
    clearClipTimer()
    setClipShell(true)
    setComparePartnerId(target.id)
  }, [clearClipTimer, exitCompare])

  const switchPrevRef = useRef<() => void>(() => {})
  const switchNextRef = useRef<() => void>(() => {})

  useEffect(() => {
    switchPrevRef.current = () => switchToItem(prevItem, 'prev')
    switchNextRef.current = () => switchToItem(nextItem, 'next')
  }, [nextItem, prevItem, switchToItem])

  useEffect(() => {
    isComparingRef.current = isComparing
    comparePartnerIdRef.current = comparePartnerId
  }, [isComparing, comparePartnerId])

  useEffect(() => {
    exitCompareRef.current = exitCompare
  }, [exitCompare])

  useEffect(() => {
    toggleDefaultCompareRef.current = () => {
      if (isComparingRef.current) {
        exitCompare()
        return
      }
      const defaultPartner = lineage.source ?? lineage.derivatives[0]
      if (!defaultPartner) return
      handleToggleCompare(defaultPartner)
    }
  }, [lineage, handleToggleCompare, exitCompare])

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    latestItemIdRef.current = item.id
    currentItemRef.current = item
  }, [item])

  useEffect(() => {
    bothFailedRef.current = bothFailed
  }, [bothFailed])

  useEffect(() => {
    fullLoadedRef.current = fullLoaded
  }, [fullLoaded])

  useEffect(() => {
    fullFadeCompleteRef.current = fullFadeComplete
  }, [fullFadeComplete])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearExitTimer()
      clearClipTimer()
      clearThumbFadeTimer()
      if (switchAnimTimerRef.current) {
        clearTimeout(switchAnimTimerRef.current)
        switchAnimTimerRef.current = null
      }
    }
  }, [clearExitTimer, clearClipTimer, clearThumbFadeTimer])

  useEffect(() => {
    const handleResize = () => {
      setViewport((prev) =>
        prev.width === window.innerWidth && prev.height === window.innerHeight
          ? prev
          : { width: window.innerWidth, height: window.innerHeight },
      )
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Preload adjacent artworks and lineage neighbors so prev/next and lineage jumps never jump
  useEffect(() => {
    if (hasMultiple) {
      if (prevItem) preloadImageAsset(prevItem.imageUrl)
      if (nextItem) preloadImageAsset(nextItem.imageUrl)
    }
    if (lineage.source) preloadImageAsset(lineage.source.imageUrl)
    for (const child of lineage.derivatives.slice(0, 2)) {
      preloadImageAsset(child.imageUrl)
    }
  }, [hasMultiple, prevItem, nextItem, lineage])

  // Open: reduced-motion → open immediately; else First paint (entering) → open play
  useEffect(() => {
    if (closingRef.current || hasCompletedOpenRef.current) return

    let cancelled = false
    let raf1 = 0
    let raf2 = 0

    if (prefersReducedMotion) {
      queueMicrotask(() => {
        if (cancelled || closingRef.current) return
        hasCompletedOpenRef.current = true
        setPhase('open')
        setClipShell(true)
      })
      return () => {
        cancelled = true
      }
    }

    // First frame paints invert (entering); second commits open so CSS transition runs
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled || closingRef.current) return
        hasCompletedOpenRef.current = true
        setPhase('open')
        clearClipTimer()
        // Keep overflow visible until open FLIP finishes
        clipTimerRef.current = setTimeout(() => {
          clipTimerRef.current = null
          if (!closingRef.current) setClipShell(true)
        }, OPEN_MS)
      })
    })

    return () => {
      cancelled = true
      if (raf1) cancelAnimationFrame(raf1)
      if (raf2) cancelAnimationFrame(raf2)
    }
  }, [prefersReducedMotion, clearClipTimer])

  const handleCloseRef = useRef<() => void>(() => {})
  const handleClose = useCallback(() => handleCloseRef.current(), [])

  useEffect(() => {
    handleCloseRef.current = () => {
      if (closingRef.current) return
      closingRef.current = true
      switchCounterRef.current += 1
      clearExitTimer()
      clearClipTimer()
      clearThumbFadeTimer()
      if (switchAnimTimerRef.current) {
        clearTimeout(switchAnimTimerRef.current)
        switchAnimTimerRef.current = null
      }
      setIncomingAnimating(false)
      setSwitchDirection(null)
      setOutgoingSlide(null)
      setEdgeNavActive(false)
      setHoveredControl(null)
      setClipShell(false)

      if (prefersReducedMotion) {
        onClose()
        return
      }

      if (isComparingRef.current) {
        setExitingFromCompare(true)
        setPhase('exiting')
        exitTimerRef.current = setTimeout(() => {
          exitTimerRef.current = null
          onClose()
        }, CLOSE_UNMOUNT_MS)
        return
      }

      setComparePartnerId(null)
      setFirstRect((prev) => remeasureOriginCard(item.id, prev))
      setPhase('exiting')
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null
        onClose()
      }, CLOSE_UNMOUNT_MS)
    }
  }, [onClose, prefersReducedMotion, item.id, clearExitTimer, clearClipTimer, clearThumbFadeTimer])

  // Scroll lock + focus trap + keyboard navigation + restore focus on close
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isComparingRef.current) {
          e.preventDefault()
          exitCompareRef.current()
          return
        }
        handleCloseRef.current()
        return
      }
      const target = e.target as HTMLElement | null
      const inEditable = Boolean(
        target && (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable
        ),
      )
      if (!inEditable && !e.repeat && (e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        toggleDefaultCompareRef.current()
        return
      }
      if (!isComparingRef.current && e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        switchPrevRef.current()
        return
      }
      if (!isComparingRef.current && e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        switchNextRef.current()
        return
      }
      if (e.key !== 'Tab' || !overlayRef.current) return
      const focusable = overlayRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (!active || !overlayRef.current.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
        return
      }
      if (e.shiftKey) {
        if (active === first) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    overlayRef.current?.querySelector('button')?.focus()

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
      const currentCard = document.querySelector<HTMLElement>(
        `[data-gallery-id="${CSS.escape(latestItemIdRef.current)}"]`,
      )
      if (currentCard?.isConnected) {
        currentCard.focus({ preventScroll: true })
      } else if (previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  const handleCopy = () => {
    void copy(item.prompt, { autoResetOnFailure: false })
  }

  const handleRetryLoad = (resetThumb: boolean, focusCopy: boolean) => {
    clearThumbFadeTimer()
    retryTokenRef.current += 1
    setFullError(false)
    if (resetThumb) setThumbError(false)
    setFullLoaded(false)
    setFullFadeComplete(false)
    setRetryToken(retryTokenRef.current)
    if (focusCopy) {
      requestAnimationFrame(() => {
        overlayRef.current?.querySelector<HTMLElement>('button[data-lightbox-primary-copy]')?.focus()
      })
    }
  }

  const handleVisibleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget
    const targetUrl = item.imageUrl
    const targetId = item.id
    const activeSwitch = switchCounterRef.current
    const activeRetry = retryTokenRef.current
    const w = el.naturalWidth
    const h = el.naturalHeight

    if (w > 0 && h > 0) {
      cacheNaturalDims(targetUrl, w, h)
    }

    const commitDecoded = () => {
      if (
        !mountedRef.current ||
        closingRef.current ||
        switchCounterRef.current !== activeSwitch ||
        latestItemIdRef.current !== targetId ||
        retryTokenRef.current !== activeRetry
      ) {
        return
      }
      if (w > 0 && h > 0) {
        markFullImageLoaded(targetUrl, w, h)
        setImgDims((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
      } else {
        markFullImageLoaded(targetUrl)
      }
      setFullError(false)
      setFullLoaded(true)
      clearThumbFadeTimer()
      if (prefersReducedMotion || fullFadeCompleteRef.current) {
        setFullFadeComplete(true)
        return
      }
      thumbFadeTimerRef.current = setTimeout(() => {
        thumbFadeTimerRef.current = null
        if (
          mountedRef.current &&
          !closingRef.current &&
          switchCounterRef.current === activeSwitch &&
          latestItemIdRef.current === targetId &&
          retryTokenRef.current === activeRetry
        ) {
          setFullFadeComplete(true)
        }
      }, THUMB_UNMOUNT_FALLBACK_MS)
    }

    if (fullLoadedRef.current) {
      commitDecoded()
      return
    }

    // Decode off-thread before fading in so large PNGs never stall mid-transition
    if (el.decode) {
      el.decode().then(commitDecoded, commitDecoded)
    } else {
      commitDecoded()
    }
  }

  // Layout dims from aspect / natural size (no fixed crop)
  const hasLineage = Boolean(lineage.source || lineage.derivatives.length > 0)
  const getLightboxDims = useCallback(() => {
    const compact = viewport.width < 768
    const maxW =
      !compact && isComparing && viewport.width >= 900
        ? Math.min(viewport.width - 136, 1800)
        : Math.min(viewport.width * (compact ? 0.96 : 0.94), 1800)
    const maxH = Math.min(viewport.height * 0.94, 1080)
    const panelW = compact ? Math.min(maxW, 420) : PANEL_WIDTH
    const compactPanelH = Math.min(viewport.height * 0.4, 340)

    if (isComparing) {
      if (compact) {
        const imgH = Math.max(maxH - compactPanelH, 120)
        const clampedPanelH = Math.max(120, Math.min(compactPanelH, maxH - imgH))
        return {
          totalW: panelW,
          totalH: imgH + clampedPanelH,
          imgW: panelW,
          imgH,
          stageH: imgH,
          panelW,
          panelH: clampedPanelH,
          compact,
        }
      }
      const imgW = Math.max(maxW - panelW, 320)
      return {
        totalW: imgW + panelW,
        totalH: maxH,
        imgW,
        imgH: maxH,
        stageH: maxH,
        panelW,
        panelH: maxH,
        compact,
      }
    }

    const aspect = imgDims.w / imgDims.h
    const imgAreaW = compact ? panelW : maxW - panelW
    const imgAreaH = compact ? Math.max(maxH - compactPanelH, 120) : maxH

    let imgW: number
    let imgH: number
    if (imgAreaW / imgAreaH > aspect) {
      imgH = imgAreaH
      imgW = Math.round(imgH * aspect)
    } else {
      imgW = imgAreaW
      imgH = Math.round(imgW / aspect)
    }

    if (compact) {
      imgW = Math.max(Math.min(imgW, panelW), Math.min(240, panelW))
      imgH = Math.max(Math.min(imgH, imgAreaH), Math.min(180, imgAreaH))
      const clampedPanelH = Math.max(120, Math.min(compactPanelH, maxH - imgH))
      return {
        totalW: panelW,
        totalH: imgH + clampedPanelH,
        imgW,
        imgH,
        stageH: imgH,
        panelW,
        panelH: clampedPanelH,
        compact,
      }
    }

    imgW = Math.max(imgW, 300)
    imgH = Math.max(imgH, 200)
    const minPanelH = Math.min(maxH, hasLineage ? 440 : 320)
    const stageH = Math.max(imgH, minPanelH)

    return {
      totalW: imgW + panelW,
      totalH: stageH,
      imgW,
      imgH,
      stageH,
      panelW,
      panelH: stageH,
      compact,
    }
  }, [imgDims, viewport, isComparing, hasLineage])

  const dims = getLightboxDims()

  /** Resting image box in viewport (shell is flex-centered; compact layout centers image horizontally). */
  const lastRect = useMemo<RectBox>(() => {
    const shellLeft = (viewport.width - dims.totalW) / 2
    const shellTop = (viewport.height - dims.totalH) / 2
    const imageOffsetX = dims.compact ? (dims.totalW - dims.imgW) / 2 : 0
    const imageOffsetY = dims.compact ? 0 : (dims.totalH - dims.imgH) / 2
    return {
      left: shellLeft + imageOffsetX,
      top: shellTop + imageOffsetY,
      width: dims.imgW,
      height: dims.imgH,
    }
  }, [viewport, dims.totalW, dims.totalH, dims.imgW, dims.imgH, dims.compact])

  const invert = useMemo(
    () => invertFromFirstToLast(firstRect, lastRect),
    [firstRect, lastRect],
  )

  const getImageTransform = (): React.CSSProperties => {
    if (prefersReducedMotion) {
      return { transform: 'translate(0, 0) scale(1)', opacity: 1 }
    }

    if (phase === 'entering' || phase === 'exiting') {
      const { dx, dy, sx, sy } = invert
      return {
        transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
        opacity: 1,
      }
    }

    return { transform: 'translate(0, 0) scale(1)', opacity: 1 }
  }

  // Transition must be active on DESTINATION phase (open / exiting), not entering
  const imageTransition = prefersReducedMotion
    ? 'none'
    : phase === 'entering'
      ? 'none'
      : phase === 'exiting'
        ? `transform ${CLOSE_MS}ms cubic-bezier(0.4, 0, 1, 1), opacity ${CLOSE_MS}ms ease-in`
        : `transform ${OPEN_MS}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${OPEN_MS}ms ease-out`

  const chromeOpen = phase === 'open'
  const overlayOpen = phase === 'open'
  const showSequenceNav = Boolean(hasMultiple && currentIndex >= 0 && onSelectItem && !isComparing)
  const panelScrollUnified = dims.compact || dims.panelH < 560
  const navArrowsVisible = showSequenceNav && chromeOpen && (edgeNavActive || hoveredControl !== null)

  const containerMorphTransition =
    !prefersReducedMotion && phase === 'open' && hasSwitched
      ? 'width 300ms var(--motion-ease-out), height 300ms var(--motion-ease-out)'
      : 'none'

  const incomingSlideClass =
    !prefersReducedMotion && incomingAnimating && switchDirection
      ? switchDirection === 'next'
        ? 'lightbox-slide-in-next'
        : 'lightbox-slide-in-prev'
      : ''

  const panelSlideClass =
    !prefersReducedMotion && incomingAnimating && switchDirection
      ? switchDirection === 'next'
        ? 'lightbox-panel-next'
        : 'lightbox-panel-prev'
      : ''

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!showSequenceNav || phase !== 'open' || e.pointerType !== 'mouse') return
    const target = e.target as HTMLElement | null
    if (target?.closest('[data-lightbox-scroll]')) {
      setEdgeNavActive((prev) => (prev ? false : prev))
      return
    }
    const vw = viewport.width
    const threshold = Math.min(EDGE_REVEAL_PX, vw * 0.16)
    const inEdgeZone = e.clientX <= threshold || e.clientX >= vw - threshold
    setEdgeNavActive((prev) => (prev === inEdgeZone ? prev : inEdgeZone))
  }

  const content = (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        backgroundColor: overlayOpen ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0)',
        backdropFilter: overlayOpen && !prefersReducedMotion ? 'blur(16px)' : 'blur(0px)',
        WebkitBackdropFilter: overlayOpen && !prefersReducedMotion ? 'blur(16px)' : 'blur(0px)',
        transition: prefersReducedMotion
          ? 'none'
          : 'background-color 300ms ease-out, backdrop-filter 300ms ease-out',
      }}
      onPointerMove={handleOverlayPointerMove}
      onPointerLeave={() => {
        setEdgeNavActive(false)
        setHoveredControl(null)
      }}
      onClick={(e) => {
        if (e.target === overlayRef.current) handleClose()
      }}
    >
      <LightboxOverlayButton
        label="关闭画廊预览"
        title="关闭画廊预览"
        positionClassName="top-4 right-4 sm:top-5 sm:right-5"
        visible={chromeOpen}
        emphasized
        onClick={handleClose}
        onHoverChange={(hovered) =>
          setHoveredControl((prev) => (hovered ? 'close' : prev === 'close' ? null : prev))
        }
      >
        <X className="w-5 h-5" />
      </LightboxOverlayButton>

      {showSequenceNav && (
        <>
          <LightboxOverlayButton
            label="上一张作品"
            title="上一张 (←)"
            positionClassName="left-3 top-1/2 -translate-y-1/2 sm:left-5"
            visible={navArrowsVisible}
            emphasized={hoveredControl === 'prev'}
            onClick={() => switchToItem(prevItem, 'prev')}
            onHoverChange={(hovered) =>
              setHoveredControl((prev) => (hovered ? 'prev' : prev === 'prev' ? null : prev))
            }
          >
            <ChevronLeft className="h-5 w-5" />
          </LightboxOverlayButton>
          <LightboxOverlayButton
            label="下一张作品"
            title="下一张 (→)"
            positionClassName="right-3 top-1/2 -translate-y-1/2 sm:right-5"
            visible={navArrowsVisible}
            emphasized={hoveredControl === 'next'}
            onClick={() => switchToItem(nextItem, 'next')}
            onHoverChange={(hovered) =>
              setHoveredControl((prev) => (hovered ? 'next' : prev === 'next' ? null : prev))
            }
          >
            <ChevronRight className="h-5 w-5" />
          </LightboxOverlayButton>
        </>
      )}

      {/* Shell: layout only — no opacity gate; overflow visible so FLIP travel isn't clipped */}
      <div
        className={`flex pointer-events-none ${dims.compact ? 'flex-col items-center' : ''}`}
        style={{
          width: dims.totalW,
          height: dims.totalH,
          borderRadius: 0,
          overflow: clipShell ? 'hidden' : 'visible',
          opacity: exitingFromCompare ? 0 : 1,
          transform: exitingFromCompare ? 'scale(0.96)' : undefined,
          transition: exitingFromCompare
            ? `opacity ${CLOSE_MS}ms ease-in, transform ${CLOSE_MS}ms ease-in`
            : containerMorphTransition,
        }}
      >
        <div
          className="relative flex items-center justify-center pointer-events-auto touch-pan-y"
          style={{
            width: dims.imgW,
            height: dims.stageH,
            overflow: phase === 'open' && clipShell ? 'hidden' : 'visible',
            background: phase === 'open' ? 'rgba(0,0,0,0.25)' : 'transparent',
            transition: prefersReducedMotion
              ? 'none'
              : hasSwitched && phase === 'open'
                ? 'background-color 300ms ease-out, width 300ms var(--motion-ease-out), height 300ms var(--motion-ease-out)'
                : 'background-color 300ms ease-out',
          }}
          onTouchStart={(e) => {
            if (!showSequenceNav || isComparing || phase !== 'open' || e.touches?.length !== 1) {
              touchStartRef.current = null
              return
            }
            const t = e.touches[0]
            touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current
            touchStartRef.current = null
            if (!start || !showSequenceNav || isComparing || phase !== 'open' || e.changedTouches?.length !== 1) return
            const t = e.changedTouches[0]
            if (!t) return
            const dx = t.clientX - start.x
            const dy = t.clientY - start.y
            if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              if (dx < 0) switchToItem(nextItem, 'next')
              else switchToItem(prevItem, 'prev')
            }
          }}
          onTouchCancel={() => {
            touchStartRef.current = null
          }}
        >
          {comparePair ? (
            <CompareStage
              sourceItem={comparePair.source}
              derivativeItem={comparePair.derivative}
              activeItemId={item.id}
              stageW={dims.imgW}
              stageH={dims.stageH}
              compact={dims.compact}
              prefersReducedMotion={prefersReducedMotion}
              onSelectFrame={(target, direction) => {
                if (target.id === item.id) {
                  exitCompare()
                  return
                }
                switchToItem(target, direction, { skipSlide: true })
              }}
              onExitCompare={exitCompare}
            />
          ) : (
            <>
              {outgoingSlide && !prefersReducedMotion && (
            <div
              key={`out-${outgoingSlide.key}`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 z-10 ${
                outgoingSlide.direction === 'next' ? 'lightbox-slide-out-next' : 'lightbox-slide-out-prev'
              }`}
            >
              <img
                src={outgoingSlide.imageUrl}
                alt=""
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
            </div>
          )}

          {bothFailed ? (
            <div className="relative z-20 flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--bg-card)]/90 px-6 text-center">
              <ImageOff className="h-8 w-8 text-[var(--text-muted)]" />
              <p className="text-sm font-medium text-[var(--text-primary)]">图片加载失败</p>
              <button
                type="button"
                onClick={() => handleRetryLoad(true, true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重新加载
              </button>
            </div>
          ) : (
            <div
              key={`in-${slideEpoch}`}
              className={`relative z-20 shrink-0 ${incomingSlideClass}`}
              style={{ width: dims.imgW, height: dims.imgH }}
            >
              <div
                className="relative h-full w-full"
                style={{
                  transformOrigin: 'center center',
                  willChange: prefersReducedMotion ? undefined : 'transform',
                  ...getImageTransform(),
                  transition: imageTransition,
                }}
              >
                {item.thumbnailUrl && !thumbError && !fullFadeComplete && (
                  <img
                    src={item.thumbnailUrl}
                    alt={fullError ? item.title : ''}
                    aria-hidden={!fullError || undefined}
                    className="h-full w-full object-contain select-none"
                    draggable={false}
                    onError={() => setThumbError(true)}
                  />
                )}
                <img
                  key={`${item.id}-${retryToken}`}
                  src={item.imageUrl}
                  alt={item.title}
                  className="absolute inset-0 h-full w-full object-contain select-none"
                  style={{
                    opacity: fullLoaded ? 1 : 0,
                    transition: prefersReducedMotion ? 'none' : `opacity ${FULL_FADE_MS}ms ease-out`,
                  }}
                  draggable={false}
                  onLoad={handleVisibleImgLoad}
                  onTransitionEnd={(e) => {
                    if (e.target === e.currentTarget && e.propertyName === 'opacity' && fullLoaded) {
                      clearThumbFadeTimer()
                      setFullFadeComplete(true)
                    }
                  }}
                  onError={() => {
                    clearThumbFadeTimer()
                    setFullError(true)
                    setFullLoaded(false)
                    setFullFadeComplete(false)
                  }}
                />
              </div>
              {fullError && !thumbError && phase === 'open' && (
                <button
                  type="button"
                  onClick={() => handleRetryLoad(false, false)}
                  className="absolute bottom-3 left-1/2 z-30 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  原图加载失败 · 重新加载
                </button>
              )}
            </div>
          )}
            </>
          )}
        </div>

        <div
          className="shrink-0 flex flex-col pointer-events-auto"
          style={{
            width: dims.panelW,
            height: dims.panelH,
            background: 'var(--bg-card)',
            borderLeft: dims.compact ? '0' : '1px solid var(--border-color)',
            borderTop: dims.compact ? '1px solid var(--border-color)' : '0',
            transform: chromeOpen ? 'translate(0, 0)' : dims.compact ? 'translateY(24px)' : 'translateX(30px)',
            opacity: chromeOpen ? 1 : 0,
            transition: prefersReducedMotion
              ? 'none'
              : phase === 'exiting'
                ? 'transform 200ms ease-in, opacity 200ms ease-in'
                : hasSwitched
                  ? 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms ease-out, width 300ms var(--motion-ease-out), height 300ms var(--motion-ease-out)'
                  : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1) 80ms, opacity 320ms ease-out 80ms',
          }}
        >
          <div
            key={`panel-${slideEpoch}`}
            data-lightbox-scroll={panelScrollUnified ? '' : undefined}
            className={`flex-1 flex flex-col min-h-0 ${panelScrollUnified ? 'overflow-y-auto' : 'overflow-hidden'} ${panelSlideClass}`}
          >
            <div className="shrink-0 border-b border-[var(--border-color)] px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
              <h2 className="text-base font-semibold leading-snug text-[var(--text-primary)] sm:text-lg">
                {item.title}
              </h2>
            </div>

            <div className="shrink-0 flex flex-wrap gap-2 border-b border-[var(--border-color)] px-5 py-2.5 sm:px-6">
              <MetaBadge label="模型" value={item.model} accent />
              <MetaBadge label="比例" value={item.aspectRatio} />
              <MetaBadge label="画质" value={item.resolution} />
            </div>

            {(lineage.source || lineage.derivatives.length > 0) && (
              <div className="shrink-0">
                <LineagePanel
                  currentItem={item}
                  source={lineage.source}
                  derivatives={lineage.derivatives}
                  comparePartnerId={comparePartnerId}
                  onJump={(target, direction) => switchToItem(target, direction, { skipSlide: isComparing })}
                  onToggleCompare={handleToggleCompare}
                />
              </div>
            )}

            <div className={`flex flex-col px-5 py-3.5 sm:px-6 sm:py-4 ${panelScrollUnified ? 'shrink-0' : 'flex-1 min-h-0'}`}>
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  提示词
                </span>
                {hasSource && (
                  <span className="rounded-full border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                    图生图指令
                  </span>
                )}
              </div>
              <div
                data-lightbox-scroll
                tabIndex={0}
                aria-label="提示词全文，可滚动阅读并手动选择复制"
                className={`rounded-lg p-3.5 sm:p-4 text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap break-words outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] ${
                  panelScrollUnified ? '' : 'min-h-0 max-h-full overflow-y-auto'
                }`}
                style={{ background: 'var(--bg-input)' }}
              >
                {item.prompt}
              </div>
              {lineage.source && (
                <div className="mt-2.5 flex shrink-0 items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border-color)] px-3 py-2">
                  <span className="min-w-0 truncate text-[11px] leading-snug text-[var(--text-muted)]">
                    从头复现？先生成参考底图
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (lineage.source) {
                        void copySource(lineage.source.prompt, { autoResetOnFailure: false })
                      }
                    }}
                    aria-label={
                      sourceCopied
                        ? '底图提示词已复制'
                        : sourceCopyFailed
                          ? '底图提示词复制失败'
                          : '复制参考底图完整提示词'
                    }
                    className="interactive-pill inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                    style={{
                      background: sourceCopied
                        ? 'var(--accent-light)'
                        : sourceCopyFailed
                          ? 'rgba(239,68,68,0.08)'
                          : 'var(--bg-input)',
                      color: sourceCopied
                        ? 'var(--accent-primary)'
                        : sourceCopyFailed
                          ? '#EF4444'
                          : 'var(--text-primary)',
                    }}
                  >
                    {sourceCopied ? (
                      <><Check className="h-3 w-3" /> 已复制底图</>
                    ) : sourceCopyFailed ? (
                      <><AlertCircle className="h-3 w-3" /> 复制失败</>
                    ) : (
                      <><Copy className="h-3 w-3" /> 复制底图咒语</>
                    )}
                  </button>
                </div>
              )}
              {copyFailed && (
                <p className="mt-2 flex shrink-0 items-start gap-1.5 text-xs leading-relaxed text-red-500" role="status">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  剪贴板不可用，请聚焦上方提示词全文后手动选中文本复制。
                </p>
              )}
              {sourceCopyFailed && (
                <p className="mt-2 flex shrink-0 items-start gap-1.5 text-xs leading-relaxed text-red-500" role="status">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  底图咒语复制失败，请点击上方参考底图卡片进入后手动复制。
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0 border-t border-[var(--border-color)] px-5 py-3 sm:px-6">
            <button
              type="button"
              data-lightbox-primary-copy
              onClick={handleCopy}
              aria-label={copied ? '提示词已复制' : copyFailed ? '复制提示词失败' : '复制提示词'}
              className="interactive-wide-cta flex h-9 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
              style={{
                background: copied ? 'var(--accent-light)' : copyFailed ? 'rgba(239,68,68,0.08)' : 'var(--accent-primary)',
                color: copied ? 'var(--accent-primary)' : copyFailed ? '#EF4444' : 'white',
                border: copyFailed ? '1px solid rgba(239,68,68,0.22)' : '1px solid transparent',
              }}
            >
              {copied ? (
                <><Check className="w-4 h-4" /> 已复制</>
              ) : copyFailed ? (
                <><X className="w-4 h-4" /> 手动复制</>
              ) : (
                <><Copy className="w-4 h-4" /> 复制提示词</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}

interface LightboxOverlayButtonProps {
  label: string
  title: string
  positionClassName: string
  visible: boolean
  emphasized?: boolean
  onClick: () => void
  onHoverChange?: (hovered: boolean) => void
  children: React.ReactNode
}

function LightboxOverlayButton({
  label,
  title,
  positionClassName,
  visible,
  emphasized = false,
  onClick,
  onHoverChange,
  children,
}: LightboxOverlayButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onHoverChange?.(true)
      }}
      onPointerLeave={() => onHoverChange?.(false)}
      aria-label={label}
      title={title}
      className={`lightbox-overlay-btn absolute z-30 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/40 text-white/85 outline-none hover:border-white/30 hover:bg-black/60 hover:text-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white/75 focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:h-11 sm:w-11 ${positionClassName} ${
        visible
          ? `pointer-events-auto ${emphasized ? 'opacity-100' : 'opacity-65'}`
          : 'pointer-events-none opacity-0'
      }`}
    >
      {children}
    </button>
  )
}

function MetaBadge({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg"
      style={{
        background: accent ? 'var(--accent-light)' : 'var(--bg-input)',
        color: accent ? 'var(--accent-primary)' : 'var(--text-muted)',
      }}
    >
      <span className="font-semibold">{label}</span>
      <span className="font-medium">{value}</span>
    </span>
  )
}
