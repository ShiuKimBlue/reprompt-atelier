import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Copy, Check, AlertCircle, ChevronLeft, ChevronRight, ImageOff, RotateCcw } from 'lucide-react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'
import type { PromptItem } from '@/types'

const PANEL_WIDTH = 360
const OPEN_MS = 420
const CLOSE_MS = 260
const CLOSE_UNMOUNT_MS = 280

interface RectBox {
  left: number
  top: number
  width: number
  height: number
}

interface LightboxProps {
  item: PromptItem
  items?: PromptItem[]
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
  const parts = aspectRatio.split(':')
  if (parts.length === 2) {
    const w = Number.parseFloat(parts[0])
    const h = Number.parseFloat(parts[1])
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { w: w * 100, h: h * 100 }
    }
  }
  return { w: 1200, h: 800 }
}

export function Lightbox({ item, items, originRect, onSelectItem, onClose }: LightboxProps) {
  const [phase, setPhase] = useState<'entering' | 'open' | 'exiting'>('entering')
  /** Only clip shell after open FLIP settles — clipping mid-travel eats edge cards. */
  const [clipShell, setClipShell] = useState(false)
  const [firstRect, setFirstRect] = useState<RectBox>(() => toBox(originRect))
  const [imgDims, setImgDims] = useState<{ w: number; h: number }>(() =>
    dimsFromAspectRatio(item.aspectRatio),
  )
  const [imgError, setImgError] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const { status: copyStatus, copy, reset: resetCopy } = useCopyToClipboard()
  const overlayRef = useRef<HTMLDivElement>(null)
  const latestItemIdRef = useRef(item.id)
  const closingRef = useRef(false)
  const hasCompletedOpenRef = useRef(false)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()

  const copied = copyStatus === 'copied'
  const copyFailed = copyStatus === 'failed'

  const currentIndex = useMemo(() => {
    if (!items || items.length === 0) return -1
    return items.findIndex((entry) => entry.id === item.id)
  }, [items, item.id])

  const prevItem = currentIndex > 0 ? items?.[currentIndex - 1] : undefined
  const nextItem = items && currentIndex >= 0 && currentIndex < items.length - 1 ? items[currentIndex + 1] : undefined

  const switchToItem = useCallback((target: PromptItem | undefined) => {
    if (!target || !onSelectItem || closingRef.current) return
    setImgError(false)
    setRetryToken(0)
    setImgDims(dimsFromAspectRatio(target.aspectRatio))
    resetCopy()
    onSelectItem(target)
    const card = document.querySelector<HTMLElement>(`[data-gallery-id="${CSS.escape(target.id)}"]`)
    card?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (!active || active === document.body || active.hasAttribute('disabled')) {
        overlayRef.current?.querySelector<HTMLElement>('button[aria-label*="复制"]')?.focus()
      }
    })
  }, [onSelectItem, resetCopy])

  const switchPrevRef = useRef<() => void>(() => {})
  const switchNextRef = useRef<() => void>(() => {})

  useEffect(() => {
    switchPrevRef.current = () => switchToItem(prevItem)
    switchNextRef.current = () => switchToItem(nextItem)
  }, [nextItem, prevItem, switchToItem])

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }
  }, [])

  const clearClipTimer = useCallback(() => {
    if (clipTimerRef.current) {
      clearTimeout(clipTimerRef.current)
      clipTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    latestItemIdRef.current = item.id
  }, [item.id])

  useEffect(
    () => () => {
      clearExitTimer()
      clearClipTimer()
    },
    [clearExitTimer, clearClipTimer],
  )

  // Refine natural dimensions when available (aspectRatio already seeded layout)
  useEffect(() => {
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setImgDims({ w: img.naturalWidth, h: img.naturalHeight })
      }
    }
    img.onerror = () => {
      if (!cancelled) setImgError(true)
    }
    img.src = item.imageUrl
    return () => {
      cancelled = true
    }
  }, [item.imageUrl, retryToken])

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
      clearExitTimer()
      clearClipTimer()
      setClipShell(false)

      if (prefersReducedMotion) {
        onClose()
        return
      }

      setFirstRect((prev) => remeasureOriginCard(item.id, prev))
      setPhase('exiting')
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null
        onClose()
      }, CLOSE_UNMOUNT_MS)
    }
  }, [onClose, prefersReducedMotion, item.id, clearExitTimer, clearClipTimer])

  // Scroll lock + focus trap + keyboard navigation + restore focus on close
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseRef.current()
        return
      }
      if (e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        switchPrevRef.current()
        return
      }
      if (e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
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

  const handleVisibleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget
    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
      setImgDims({ w: el.naturalWidth, h: el.naturalHeight })
    }
  }

  // Layout dims from aspect / natural size (no fixed crop)
  const getLightboxDims = useCallback(() => {
    const maxW = Math.min(window.innerWidth * 0.96, 1800)
    const maxH = Math.min(window.innerHeight * 0.94, 1080)
    const compact = window.innerWidth < 768
    const panelW = compact ? Math.min(maxW, 420) : PANEL_WIDTH
    const panelH = compact ? Math.min(window.innerHeight * 0.4, 340) : maxH

    const aspect = imgDims.w / imgDims.h
    const imgAreaW = compact ? panelW : maxW - panelW
    const imgAreaH = compact ? maxH - panelH : maxH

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
      imgW = Math.max(Math.min(imgW, panelW), 240)
      imgH = Math.max(Math.min(imgH, imgAreaH), 180)
      return {
        totalW: panelW,
        totalH: imgH + panelH,
        imgW,
        imgH,
        panelW,
        panelH,
        compact,
      }
    }

    imgW = Math.max(imgW, 300)
    imgH = Math.max(imgH, 200)

    return {
      totalW: imgW + panelW,
      totalH: imgH,
      imgW,
      imgH,
      panelW,
      panelH: imgH,
      compact,
    }
  }, [imgDims])

  const dims = getLightboxDims()

  /** Resting image box in viewport (shell is flex-centered; compact layout centers image horizontally). */
  const lastRect = useMemo<RectBox>(() => {
    const shellLeft = (window.innerWidth - dims.totalW) / 2
    const shellTop = (window.innerHeight - dims.totalH) / 2
    const imageOffsetX = dims.compact ? (dims.totalW - dims.imgW) / 2 : 0
    return {
      left: shellLeft + imageOffsetX,
      top: shellTop,
      width: dims.imgW,
      height: dims.imgH,
    }
  }, [dims.totalW, dims.totalH, dims.imgW, dims.imgH, dims.compact])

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
  const showSequenceNav = Boolean(items && items.length > 1 && onSelectItem)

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
      onClick={(e) => {
        if (e.target === overlayRef.current) handleClose()
      }}
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="关闭画廊预览"
        title="关闭画廊预览"
        className="absolute top-4 right-4 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white/85 outline-none transition-[opacity,background,color] duration-150 hover:bg-black/65 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:top-5 sm:right-5"
        style={{
          opacity: chromeOpen ? 1 : 0,
          transitionDelay: chromeOpen && !prefersReducedMotion ? '200ms' : '0ms',
        }}
      >
        <X className="w-5 h-5" />
      </button>

      {/* Shell: layout only — no opacity gate; overflow visible so FLIP travel isn't clipped */}
      <div
        className={`flex pointer-events-none ${dims.compact ? 'flex-col items-center' : ''}`}
        style={{
          width: dims.totalW,
          height: dims.totalH,
          borderRadius: 0,
          overflow: clipShell ? 'hidden' : 'visible',
        }}
      >
        <div
          className="relative flex items-center justify-center overflow-visible pointer-events-auto"
          style={{
            width: dims.imgW,
            height: dims.imgH,
            background: phase === 'open' ? 'rgba(0,0,0,0.25)' : 'transparent',
            transition: prefersReducedMotion ? 'none' : 'background-color 300ms ease-out',
          }}
        >
          {imgError ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--bg-card)]/90 px-6 text-center">
              <ImageOff className="h-8 w-8 text-[var(--text-muted)]" />
              <p className="text-sm font-medium text-[var(--text-primary)]">图片加载失败</p>
              <button
                type="button"
                onClick={() => {
                  setImgError(false)
                  setRetryToken((value) => value + 1)
                  requestAnimationFrame(() => {
                    overlayRef.current?.querySelector<HTMLElement>('button[aria-label*="复制"]')?.focus()
                  })
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重新加载
              </button>
            </div>
          ) : (
            <img
              key={`${item.id}-${retryToken}`}
              src={item.imageUrl}
              alt={item.title}
              className="w-full h-full object-contain select-none"
              style={{
                transformOrigin: 'center center',
                willChange: prefersReducedMotion ? undefined : 'transform',
                ...getImageTransform(),
                transition: imageTransition,
              }}
              draggable={false}
              onLoad={handleVisibleImgLoad}
              onError={() => setImgError(true)}
            />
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
                : `transform 320ms cubic-bezier(0.16, 1, 0.3, 1) 80ms, opacity 320ms ease-out 80ms`,
          }}
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-color)] px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
            <h2 className="min-w-0 flex-1 text-base font-semibold leading-snug text-[var(--text-primary)] sm:text-lg">
              {item.title}
            </h2>
            {showSequenceNav && currentIndex >= 0 && (
              <span className="shrink-0 rounded-md bg-[var(--bg-input)] px-2 py-0.5 text-xs font-medium text-[var(--text-muted)]">
                {currentIndex + 1} / {items!.length}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] px-5 py-2.5 sm:px-6">
            <MetaBadge label="模型" value={item.model} accent />
            <MetaBadge label="比例" value={item.aspectRatio} />
            <MetaBadge label="画质" value={item.resolution} />
          </div>

          <div className="flex-1 flex flex-col min-h-0 px-5 py-3.5 sm:px-6 sm:py-4">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
              提示词
            </span>
            <div
              tabIndex={0}
              aria-label="提示词全文，可滚动阅读并手动选择复制"
              className="flex-1 min-h-0 rounded-lg overflow-y-auto p-3.5 sm:p-4 text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap break-words outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
              style={{ background: 'var(--bg-input)' }}
            >
              {item.prompt}
            </div>
            {copyFailed && (
              <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-red-500" role="status">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                剪贴板不可用，请聚焦上方提示词全文后手动选中文本复制。
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border-color)] px-5 py-3 sm:px-6">
            <div className="flex items-center gap-2">
              {showSequenceNav && (
                <button
                  type="button"
                  onClick={() => switchToItem(prevItem)}
                  disabled={!prevItem}
                  aria-label="上一张作品"
                  title="上一张 (←)"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? '提示词已复制' : copyFailed ? '复制提示词失败' : '复制提示词'}
                className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold cursor-pointer outline-none transition-[background,color,transform] duration-150 hover:scale-[1.01] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)]"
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
              {showSequenceNav && (
                <button
                  type="button"
                  onClick={() => switchToItem(nextItem)}
                  disabled={!nextItem}
                  aria-label="下一张作品"
                  title="下一张 (→)"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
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
