// Timeline component
import { ReactNode, Children } from 'react'

export type TimelineItem = {
  header: string
  description?: string
  children?: ReactNode
}

export function Timeline({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="space-y-6">
      {Children.map(children, (child) => child)}
    </div>
  )
}

export function TimelineItem({ header, description, children }: TimelineItem): ReactNode {
  return (
    <div className="flex items-start gap-3">
      <div className="flex-shrink-0 size-3 rounded-full bg-[var(--gn-accent)]" />
      <div className="ml-3 flex-1">
        <p className="font-medium text-[var(--gn-ink)]">{header}</p>
        {description && <p className="text-xs text-[var(--gn-muted)]">{description}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  )
}