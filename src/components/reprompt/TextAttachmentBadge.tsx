import { FileText, X } from 'lucide-react'
import { formatFileSize } from './attachmentUtils'
import type { WorkspaceTextAttachment } from '@/types'

interface TextAttachmentBadgeProps {
  attachment: WorkspaceTextAttachment
  variant?: 'composer' | 'message'
  onRemove?: () => void
}

export function TextAttachmentBadge({
  attachment,
  variant = 'message',
  onRemove,
}: TextAttachmentBadgeProps) {
  const title = `${attachment.name}${
    attachment.truncated
      ? ` · 本次使用 ${attachment.includedCharCount} / ${attachment.originalCharCount} 字符`
      : ''
  }`

  return (
    <div
      className={
        variant === 'composer'
          ? 'micro-chip-enter group flex min-w-0 max-w-[260px] items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-xs shadow-sm'
          : 'flex min-w-0 max-w-[260px] items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)]/50 px-3 py-2 text-xs'
      }
      title={title}
    >
      <FileText className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-[var(--text-primary)]">{attachment.name}</span>
        <span className="block truncate text-[var(--text-muted)]">
          {formatFileSize(attachment.size)} · {attachment.extension || attachment.mimeType}
          {attachment.truncated ? ' · 已截断' : ''}
        </span>
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="rounded-full p-0.5 text-[var(--text-muted)] opacity-70 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/45"
          aria-label={`移除 ${attachment.name}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
