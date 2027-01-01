import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { BulbToggle } from '@/components/ui/BulbToggle'

const PHRASE_INTERVAL_MS = 4500
const HERO_HALO_SIZE = 400

interface HeroShellProps {
  icon: LucideIcon
  title: string
  subtitle: string
  phrases: readonly string[]
  tags: readonly string[]
  cta: ReactNode
  children?: ReactNode
  showParticles?: boolean
}

export function HeroCta({
  label,
  onClick,
  href,
  icon: Icon,
  iconPosition = 'right',
}: {
  label: string
  onClick?: () => void
  href?: string
  icon: LucideIcon
  iconPosition?: 'left' | 'right'
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const className =
    'interactive-cta inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border-0 px-7 text-[15px] font-semibold tracking-[-0.01em] text-white outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]'
  const style = {
    background: 'linear-gradient(135deg, #4C88FF 0%, #3A78F0 100%)',
    boxShadow: '0 4px 20px rgba(76,136,255,0.3)',
    animation: prefersReducedMotion ? 'none' : 'ctaGlow 3s ease-in-out infinite',
  }

  const content = (
    <>
      {iconPosition === 'left' && <Icon className="mr-2 h-4 w-4" />}
      {label}
      {iconPosition === 'right' && <Icon className="ml-2 h-4 w-4" />}
    </>
  )

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
        {content}
      </a>
    )
  }

  return (
    <button type="button" onClick={onClick} className={className} style={style}>
      {content}
    </button>
  )
}

export function HeroShell({
  icon: Icon,
  title,
  subtitle,
  phrases,
  tags,
  cta,
  children,
  showParticles = true,
}: HeroShellProps) {
  const [phraseIndex, setPhraseIndex] = useState(0)
  const prefersReducedMotion = usePrefersReducedMotion()

  const cyclePhrase = useCallback(() => {
    setPhraseIndex((prev) => (prev + 1) % phrases.length)
  }, [phrases.length])

  useEffect(() => {
    if (prefersReducedMotion || phrases.length <= 1) return
    const timer = setInterval(cyclePhrase, PHRASE_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [cyclePhrase, phrases.length, prefersReducedMotion])

  return (
    <div className="relative isolate flex min-h-full flex-1 flex-col items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
      <BulbToggle className="md:hidden" />
      {showParticles && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="hero-particle"
              style={{
                left: `${12 + i * 11}%`,
                animationDelay: prefersReducedMotion ? '0ms' : `${i * 0.8}s`,
                animationDuration: prefersReducedMotion ? '0.01ms' : `${6 + (i % 3) * 2}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className="relative mb-7">
        <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center">
          <div
            className="hero-halo shrink-0 rounded-full"
            style={{
              width: HERO_HALO_SIZE,
              height: HERO_HALO_SIZE,
              background: 'radial-gradient(circle, rgba(76,136,255,0.12) 0%, rgba(76,136,255,0.04) 42%, transparent 72%)',
              animation: prefersReducedMotion ? 'none' : 'heroHaloBreathe 3s ease-in-out infinite',
            }}
          />
        </div>
        <div
          className="flex h-14 w-14 items-center justify-center rounded-[18px]"
          style={{
            background: 'linear-gradient(135deg, #4C88FF 0%, #7BA4FF 100%)',
            boxShadow: '0 8px 40px rgba(76,136,255,0.2)',
          }}
        >
          <Icon className="h-6 w-6 text-white" strokeWidth={2} />
        </div>
        <div
          className="pointer-events-none absolute -inset-1 rounded-[22px] border-[1.5px] border-[#4C88FF]/20"
          style={{
            animation: prefersReducedMotion ? 'none' : 'breathe 3s ease-in-out infinite',
          }}
        />
      </div>

      <h1 className="mb-2 text-center text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[32px]">
        {title}
      </h1>

      <p className="mb-8 text-center text-sm font-normal leading-normal tracking-[0.01em] text-[var(--text-muted)] sm:text-[15px]">
        {subtitle}
      </p>

      <div className="relative mb-8 flex min-h-7 w-full max-w-md items-center justify-center overflow-hidden px-2">
        <p
          key={phraseIndex}
          className="text-center text-[15px] font-medium leading-7 text-[var(--text-secondary)] sm:text-[17px]"
          style={{
            animation: prefersReducedMotion ? 'none' : 'fadeSlideIn 4.2s ease-in-out forwards',
          }}
        >
          {phrases[phraseIndex]}
        </p>
      </div>

      {children}

      {cta}

      <div className="mt-8 flex items-center gap-6 border-t border-[var(--border-color)] pt-6">
        {tags.map((tag) => (
          <span
            key={tag}
            className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-secondary)]"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  )
}
