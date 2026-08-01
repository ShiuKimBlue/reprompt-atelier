import { useCallback, useEffect, useRef, useState } from 'react'

export type CopyStatus = 'idle' | 'copied' | 'failed'

export function useCopyToClipboard(resetDelayMs = 2000) {
  const [status, setStatus] = useState<CopyStatus>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestIdRef = useRef(0)
  const mountedRef = useRef(true)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      clearTimer()
    }
  }, [clearTimer])

  const reset = useCallback(() => {
    requestIdRef.current += 1
    clearTimer()
    setStatus('idle')
  }, [clearTimer])

  const copy = useCallback(
    async (text: string, options?: { autoResetOnFailure?: boolean }) => {
      if (!text) return false
      const requestId = ++requestIdRef.current
      clearTimer()
      try {
        await navigator.clipboard.writeText(text)
        if (!mountedRef.current || requestId !== requestIdRef.current) return false
        setStatus('copied')
        timerRef.current = setTimeout(() => {
          if (!mountedRef.current || requestId !== requestIdRef.current) return
          setStatus('idle')
          timerRef.current = null
        }, resetDelayMs)
        return true
      } catch {
        if (!mountedRef.current || requestId !== requestIdRef.current) return false
        setStatus('failed')
        if (options?.autoResetOnFailure !== false) {
          timerRef.current = setTimeout(() => {
            if (!mountedRef.current || requestId !== requestIdRef.current) return
            setStatus('idle')
            timerRef.current = null
          }, resetDelayMs)
        }
        return false
      }
    },
    [clearTimer, resetDelayMs]
  )

  return {
    status,
    copied: status === 'copied',
    failed: status === 'failed',
    copy,
    reset,
  }
}
