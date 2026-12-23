export interface TimeoutSignalHandle {
  signal: AbortSignal
  readonly timedOut: boolean
  timeoutError: DOMException
  cleanup: () => void
}

export function createTimeoutSignal(
  timeoutMs: number,
  timeoutMessage: string,
  parentSignal?: AbortSignal,
): TimeoutSignalHandle {
  const controller = new AbortController()
  let timedOut = false
  const timeoutError = new DOMException(timeoutMessage, 'TimeoutError')
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort(timeoutError)
  }, timeoutMs)

  const abortFromParent = () => controller.abort(parentSignal?.reason)
  if (parentSignal?.aborted) abortFromParent()
  else parentSignal?.addEventListener('abort', abortFromParent, { once: true })

  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut
    },
    timeoutError,
    cleanup: () => {
      clearTimeout(timeoutId)
      parentSignal?.removeEventListener('abort', abortFromParent)
    },
  }
}
