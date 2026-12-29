import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, ImageOff, Maximize2, X } from 'lucide-react'
import {
  cacheNaturalDims,
  isFullImageLoaded,
  markFullImageLoaded,
} from '@/lib/galleryImageCache'
import { formatRatioDelta, parseAspectRatioValue } from '@/lib/galleryLineage'
import type { PromptItem } from '@/types'

const FADE_MS = 200
const THUMB_FALLBACK_MS = 320
const FOOTER_RESERVE_PX = 52
const VERTICAL_ARROW_GAP_PX = 44 // flex-col gap-2 (8px*2) + h-7 arrow (28px)
const HORIZONTAL_ARROW_GAP_PX = 52 // flex-row gap-3 (12px*2) + w-7 arrow (28px)

interface CompareStageProps {
  sourceItem: PromptItem
  derivativeItem: PromptItem
  activeItemId: string
  stageW: number
  stageH: number
  compact: boolean
  prefersReducedMotion: boolean
  onSelectFrame: (target: PromptItem, direction: 'prev' | 'next') => void
  onExitCompare: () => void
}

interface FrameSize {
  width: number
  height: number
}

function fitInSlot(ratio: number, maxW: number, maxH: number): FrameSize {
  const safeW = Math.max(48, maxW)
  const safeH = Math.max(48, maxH)
  if (safeW / safeH > ratio) {
    const height = Math.floor(safeH)
    return { width: Math.min(Math.floor(safeW), Math.max(48, Math.round(height * ratio))), height }
  }
  const width = Math.floor(safeW)
  return { width, height: Math.min(Math.floor(safeH), Math.max(48, Math.round(width / ratio))) }
}

function computeCompareFrames(
  sourceRatio: number,
  derivativeRatio: number,
  stageW: number,
  stageH: number,
  stackVertically: boolean,
): { source: FrameSize; derivative: FrameSize } {
  const contentH = Math.max(120, stageH - FOOTER_RESERVE_PX)

  if (stackVertically) {
    const padX = 24
    const padY = 24
    const slotW = Math.max(80, stageW - padX)
    const slotH = Math.max(48, Math.floor((contentH - padY - VERTICAL_ARROW_GAP_PX) / 2))
    return {
      source: fitInSlot(sourceRatio, slotW, slotH),
      derivative: fitInSlot(derivativeRatio, slotW, slotH),
    }
  }

  const padX = 40
  const padY = 32
  const availW = Math.max(160, stageW - padX - HORIZONTAL_ARROW_GAP_PX)
  const availH = Math.max(100, contentH - padY)
  const equalHeight = Math.min(availH, availW / (sourceRatio + derivativeRatio))
  const rawSrcW = equalHeight * sourceRatio
  const rawDrvW = equalHeight * derivativeRatio
  const totalW = rawSrcW + rawDrvW
  const scale = totalW > availW ? availW / totalW : 1

  return {
    source: {
      width: Math.max(48, Math.floor(rawSrcW * scale)),
      height: Math.max(48, Math.floor(equalHeight * scale)),
    },
    derivative: {
      width: Math.max(48, Math.floor(rawDrvW * scale)),
      height: Math.max(48, Math.floor(equalHeight * scale)),
    },
  }
}

interface CompareArtworkFrameProps {
  item: PromptItem
  roleLabel: string
  shortRoleLabel: string
  frameSize: FrameSize
  isActive: boolean
  prefersReducedMotion: boolean
  onClick: () => void
}

function CompareArtworkFrame({
  item,
  roleLabel,
  shortRoleLabel,
  frameSize,
  isActive,
  prefersReducedMotion,
  onClick,
}: CompareArtworkFrameProps) {
  const [fullLoaded, setFullLoaded] = useState(() => isFullImageLoaded(item.imageUrl))
  const [fullFadeComplete, setFullFadeComplete] = useState(() => isFullImageLoaded(item.imageUrl))
  const [thumbError, setThumbError] = useState(false)
  const [fullError, setFullError] = useState(false)
  const mountedRef = useRef(true)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bothFailed = fullError && (thumbError || !item.thumbnailUrl)
  const showFullBadge = frameSize.width >= 132
  const showHoverHint = frameSize.width >= 116 && frameSize.height >= 96

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget
    const w = el.naturalWidth
    const h = el.naturalHeight
    if (w > 0 && h > 0) cacheNaturalDims(item.imageUrl, w, h)

    const commit = () => {
      if (!mountedRef.current) return
      markFullImageLoaded(item.imageUrl, w, h)
      setFullError(false)
      setFullLoaded(true)
      clearTimer()
      if (prefersReducedMotion || fullFadeComplete) {
        setFullFadeComplete(true)
        return
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        if (mountedRef.current) setFullFadeComplete(true)
      }, THUMB_FALLBACK_MS)
    }

    if (fullLoaded) {
      commit()
      return
    }
    if (el.decode) {
      el.decode().then(commit, commit)
    } else {
      commit()
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isActive ? `返回单图查看${roleLabel}：${item.title}` : `切换到${roleLabel}：${item.title}`}
      className={`group/frame relative shrink-0 cursor-pointer overflow-hidden rounded-xl bg-black/35 outline-none transition-[box-shadow,transform] duration-200 ease-[var(--motion-ease-out)] focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-black/70 ${
        isActive
          ? 'ring-2 ring-white/80 shadow-[0_14px_38px_rgba(0,0,0,0.48)]'
          : 'ring-1 ring-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.34)] hover:ring-white/55'
      }`}
      style={{ width: frameSize.width, height: frameSize.height }}
    >
      {bothFailed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-white/65">
          <ImageOff className="h-5 w-5" />
          <span className="text-[11px]">加载失败</span>
        </div>
      ) : (
        <>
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
            src={item.imageUrl}
            alt={item.title}
            className="absolute inset-0 h-full w-full object-contain select-none"
            style={{
              opacity: fullLoaded ? 1 : 0,
              transition: prefersReducedMotion ? 'none' : `opacity ${FADE_MS}ms ease-out`,
            }}
            draggable={false}
            onLoad={handleLoad}
            onTransitionEnd={(e) => {
              if (e.target === e.currentTarget && e.propertyName === 'opacity' && fullLoaded) {
                clearTimer()
                setFullFadeComplete(true)
              }
            }}
            onError={() => {
              clearTimer()
              setFullError(true)
              setFullLoaded(false)
              setFullFadeComplete(false)
            }}
          />
        </>
      )}

      <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex max-w-[calc(100%-12px)] items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium leading-none text-white/95 backdrop-blur-md">
        <span className="truncate">{showFullBadge ? roleLabel : shortRoleLabel}</span>
        {showFullBadge && (
          <>
            <span className="text-white/65">·</span>
            <span className="tabular-nums text-white/85">{item.aspectRatio}</span>
          </>
        )}
        {isActive && <span className="ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />}
      </span>

      {showHoverHint && (
        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/90 opacity-0 backdrop-blur-md transition-opacity duration-150 group-hover/frame:opacity-100 group-focus-visible/frame:opacity-100">
          <Maximize2 className="h-2.5 w-2.5" />
          <span>查看单图</span>
        </span>
      )}
    </button>
  )
}

export function CompareStage({
  sourceItem,
  derivativeItem,
  activeItemId,
  stageW,
  stageH,
  prefersReducedMotion,
  onSelectFrame,
  onExitCompare,
}: CompareStageProps) {
  const stackVertically = stageW < 360 || stageW < stageH * 1.1
  const sourceRatio = parseAspectRatioValue(sourceItem.aspectRatio)
  const derivativeRatio = parseAspectRatioValue(derivativeItem.aspectRatio)
  const frames = computeCompareFrames(sourceRatio, derivativeRatio, stageW, stageH, stackVertically)
  const ratioDelta = formatRatioDelta(sourceItem.aspectRatio, derivativeItem.aspectRatio)
  const footerText = stackVertically
    ? ratioDelta || derivativeItem.relation || ''
    : [derivativeItem.relation, ratioDelta].filter(Boolean).join(' · ')

  return (
    <div
      data-compare-stage
      className={`relative z-20 flex h-full w-full flex-col ${
        prefersReducedMotion ? '' : 'compare-stage-enter'
      }`}
    >
      <div className="flex min-h-0 flex-1 items-center justify-center px-3 pt-3 pb-1 sm:px-5 sm:pt-4">
        <div
          className={`flex items-center justify-center ${stackVertically ? 'flex-col gap-2' : 'flex-row gap-3'}`}
        >
          <CompareArtworkFrame
            key={`src-${sourceItem.id}`}
            item={sourceItem}
            roleLabel="参考底图"
            shortRoleLabel="底图"
            frameSize={frames.source}
            isActive={activeItemId === sourceItem.id}
            prefersReducedMotion={prefersReducedMotion}
            onClick={() => onSelectFrame(sourceItem, 'prev')}
          />

          <div
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/85 backdrop-blur-md"
          >
            {stackVertically ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
          </div>

          <CompareArtworkFrame
            key={`drv-${derivativeItem.id}`}
            item={derivativeItem}
            roleLabel="衍生"
            shortRoleLabel="衍生"
            frameSize={frames.derivative}
            isActive={activeItemId === derivativeItem.id}
            prefersReducedMotion={prefersReducedMotion}
            onClick={() => onSelectFrame(derivativeItem, 'next')}
          />
        </div>
      </div>

      <div className="flex h-[52px] shrink-0 items-center justify-center px-3 pb-2.5">
        <div className="flex max-w-full items-center gap-2 overflow-hidden rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-md">
          {footerText && (
            <span className="min-w-0 truncate pl-1 text-white/80 tabular-nums">
              {footerText}
            </span>
          )}
          <button
            type="button"
            onClick={onExitCompare}
            aria-label="退出并排对比"
            title="退出并排对比 (C / Esc)"
            className="interactive-pill inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-0.5 font-medium text-white outline-none hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X className="h-3 w-3 shrink-0" />
            <span>退出对比</span>
          </button>
        </div>
      </div>
    </div>
  )
}
