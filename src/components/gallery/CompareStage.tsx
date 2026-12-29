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
  if (maxW / maxH > ratio) {
    const height = Math.max(72, Math.round(maxH))
    return { width: Math.max(72, Math.round(height * ratio)), height }
  }
  const width = Math.max(72, Math.round(maxW))
  return { width, height: Math.max(72, Math.round(width / ratio)) }
}

function computeCompareFrames(
  sourceRatio: number,
  derivativeRatio: number,
  stageW: number,
  stageH: number,
  compact: boolean,
): { source: FrameSize; derivative: FrameSize } {
  if (compact) {
    const padX = 24
    const padY = 66
    const gap = 36
    const slotW = Math.max(120, stageW - padX)
    const slotH = Math.max(96, Math.floor((stageH - padY - gap) / 2))
    return {
      source: fitInSlot(sourceRatio, slotW, slotH),
      derivative: fitInSlot(derivativeRatio, slotW, slotH),
    }
  }

  const padX = 40
  const padY = 96
  const gap = 52
  const availW = Math.max(200, stageW - padX - gap)
  const availH = Math.max(140, stageH - padY)
  const equalHeight = Math.min(availH, availW / (sourceRatio + derivativeRatio))
  return {
    source: {
      width: Math.max(64, Math.round(equalHeight * sourceRatio)),
      height: Math.max(64, Math.round(equalHeight)),
    },
    derivative: {
      width: Math.max(64, Math.round(equalHeight * derivativeRatio)),
      height: Math.max(64, Math.round(equalHeight)),
    },
  }
}

interface CompareArtworkFrameProps {
  item: PromptItem
  roleLabel: string
  frameSize: FrameSize
  isActive: boolean
  prefersReducedMotion: boolean
  onClick: () => void
}

function CompareArtworkFrame({
  item,
  roleLabel,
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

      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium leading-none text-white/95 backdrop-blur-md">
        <span>{roleLabel}</span>
        <span className="text-white/65">·</span>
        <span className="tabular-nums text-white/85">{item.aspectRatio}</span>
        {isActive && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />}
      </span>

      <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/90 opacity-0 backdrop-blur-md transition-opacity duration-150 group-hover/frame:opacity-100 group-focus-visible/frame:opacity-100">
        <Maximize2 className="h-2.5 w-2.5" />
        <span>查看单图</span>
      </span>
    </button>
  )
}

export function CompareStage({
  sourceItem,
  derivativeItem,
  activeItemId,
  stageW,
  stageH,
  compact,
  prefersReducedMotion,
  onSelectFrame,
  onExitCompare,
}: CompareStageProps) {
  const sourceRatio = parseAspectRatioValue(sourceItem.aspectRatio)
  const derivativeRatio = parseAspectRatioValue(derivativeItem.aspectRatio)
  const frames = computeCompareFrames(sourceRatio, derivativeRatio, stageW, stageH, compact)
  const ratioDelta = formatRatioDelta(sourceItem.aspectRatio, derivativeItem.aspectRatio)

  return (
    <div
      className={`relative z-20 flex h-full w-full items-center justify-center ${
        prefersReducedMotion ? '' : 'compare-stage-enter'
      }`}
    >
      <div
        className={`flex items-center justify-center ${compact ? 'flex-col gap-2' : 'flex-row gap-3'}`}
      >
        <CompareArtworkFrame
          key={`src-${sourceItem.id}`}
          item={sourceItem}
          roleLabel="参考原图"
          frameSize={frames.source}
          isActive={activeItemId === sourceItem.id}
          prefersReducedMotion={prefersReducedMotion}
          onClick={() => onSelectFrame(sourceItem, 'prev')}
        />

        <div
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/85 backdrop-blur-md"
        >
          {compact ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
        </div>

        <CompareArtworkFrame
          key={`drv-${derivativeItem.id}`}
          item={derivativeItem}
          roleLabel="衍生"
          frameSize={frames.derivative}
          isActive={activeItemId === derivativeItem.id}
          prefersReducedMotion={prefersReducedMotion}
          onClick={() => onSelectFrame(derivativeItem, 'next')}
        />
      </div>

      <div className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-md">
        {(ratioDelta || derivativeItem.relation) && (
          <span className="whitespace-nowrap pl-1 text-white/80 tabular-nums">
            {[derivativeItem.relation, ratioDelta].filter(Boolean).join(' · ')}
          </span>
        )}
        <button
          type="button"
          onClick={onExitCompare}
          aria-label="退出并排对比"
          title="退出并排对比 (C / Esc)"
          className="interactive-pill inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-medium text-white outline-none hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="h-3 w-3" />
          <span>退出对比</span>
        </button>
      </div>
    </div>
  )
}
