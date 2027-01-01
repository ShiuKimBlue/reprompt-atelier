import { useState, useCallback, useRef, useEffect } from 'react'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { Lightbulb } from 'lucide-react'

export function BulbToggle({ className = '' }: { className?: string }) {
  const { darkMode, toggleDarkMode } = useSettingsStore()
  const [flashing, setFlashing] = useState(false)
  const [rippling, setRippling] = useState(false)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rippleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current)
  }, [])

  const handleToggle = useCallback(() => {
    toggleDarkMode()

    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    setFlashing(true)
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null
      setFlashing(false)
    }, 500)

    if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current)
    setRippling(true)
    rippleTimerRef.current = setTimeout(() => {
      rippleTimerRef.current = null
      setRippling(false)
    }, 600)
  }, [toggleDarkMode])

  const isOn = !darkMode

  return (
    <div className={`absolute top-[10px] right-[10px] z-40 ${className}`}>
      <button
        onClick={handleToggle}
        role="switch"
        aria-checked={isOn}
        aria-label="浅色模式"
        className={`
          interactive-float relative w-9 h-9 rounded-xl border cursor-pointer
          flex items-center justify-center
          outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)]
          ${flashing ? 'bulb-flash' : ''}
          ${isOn
            ? 'bg-[rgba(251,191,36,0.1)] border-[rgba(251,191,36,0.22)] bulb-glow-on'
            : 'bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.06)]'
          }
        `}
        style={isOn ? {
          boxShadow: '0 0 16px rgba(251,191,36,0.12), 0 0 32px rgba(251,191,36,0.06), inset 0 0 8px rgba(251,191,36,0.08)',
        } : undefined}
        title={isOn ? '关灯（深色模式）' : '开灯（浅色模式）'}
      >
        <Lightbulb
          className={`
            w-[18px] h-[18px] transition-all duration-400
            ${isOn
              ? 'text-[#FBBF24] drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]'
              : 'text-[#6b7280]'
            }
          `}
          strokeWidth={1.8}
          fill={isOn ? 'currentColor' : 'none'}
        />
        {rippling && <div className="bulb-ripple-effect" />}
      </button>
    </div>
  )
}
