import type { ReactNode } from 'react'

interface DisclosurePanelProps {
  open: boolean
  className?: string
  children: ReactNode
}

/** Smooth height + opacity collapsible region using CSS Grid 0fr <-> 1fr with focus isolation when closed. */
export function DisclosurePanel({ open, className = '', children }: DisclosurePanelProps) {
  return (
    <div
      aria-hidden={!open}
      inert={!open}
      className={`disclosure-panel ${open ? 'disclosure-panel-open' : ''} ${className}`}
    >
      <div className="min-h-0 overflow-hidden">
        {children}
      </div>
    </div>
  )
}
