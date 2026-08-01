import { Check, Copy, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'

interface PromptResultActionsProps {
  content: string
  onRetry?: () => void
  align?: 'left' | 'right'
  className?: string
}

export function PromptResultActions({ content, onRetry, align = 'left', className = '' }: PromptResultActionsProps) {
  const { status, copy } = useCopyToClipboard()

  if (!content && !onRetry) return null

  const copied = status === 'copied'
  const failed = status === 'failed'

  return (
    <div className={`mt-2 flex gap-1.5 ${align === 'right' ? 'justify-end' : 'justify-start'} ${className}`}>
      {content && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => { void copy(content) }}
          className={`h-8 w-8 rounded-lg hover:bg-[var(--bg-hover)] ${
            copied
              ? 'text-emerald-600 dark:text-emerald-400'
              : failed
                ? 'text-red-500'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
          aria-label={copied ? '已复制' : failed ? '复制失败' : '复制'}
          title={copied ? '已复制' : failed ? '复制失败，请手动选中复制' : '复制'}
        >
          {copied ? <Check className="h-4 w-4" /> : failed ? <X className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      )}
      {onRetry && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onRetry}
          className="h-8 w-8 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="重试"
          title="重试"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
      )}
    </div>
  )
}
