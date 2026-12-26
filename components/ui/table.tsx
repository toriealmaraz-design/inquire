"use client"
// Table component - desktop table, mobile cards
import { ReactNode } from 'react'

export type TableColumn = string

export interface TableHeaderProps {
  className?: string
  children: ReactNode
}

export interface TableHeaderRowProps {
  children: string[]
}

export interface TableColumnHeaderProps {
  className?: string
  children: ReactNode
}

export interface TableRowProps {
  className?: string
  onClick?: () => void
  children: ReactNode
}

export interface TableCellProps {
  className?: string
  children: ReactNode
}

export function TableHeader({ className, children }: TableHeaderProps): ReactNode {
  return (
    <thead className={className}>
      {children}
    </thead>
  )
}

export function TableHeaderRow({ children }: TableHeaderRowProps): ReactNode {
  return (
    <tr>
      {ReactArrayMap(children as string[], (col, idx) => (
        <th key={idx} className="
          px-4 py-3 text-xs font-medium uppercase tracking-[.1em] text-[#D6EAF2]
          border-b border-[rgba(187,231,246,0.16)]
        ">{col}</th>
      ))}
    </tr>
  )
}

export function TableColumn({ className, children }: TableColumnHeaderProps): ReactNode {
  return (
    <th className="
      px-4 py-3 text-xs font-medium uppercase tracking-[.1em] text-[#D6EAF2]
      border-b border-[rgba(187,231,246,0.16)]
      {className || ''}
    ">{children}</th>
  )
}

export function TableRow({ className, onClick, children }: TableRowProps): ReactNode {
  return (
    <tr
      className="
        hover:bg-[rgba(120,208,237,0.08)]
        transition-colors
        ${className || ''}
        ${onClick ? 'cursor-pointer' : ''}
      "
      onClick={onClick}
    >
      {ReactArrayMap(children as string[], (col, idx) => (
        <td key={idx} className="
          px-4 py-3 text-sm text-[var(--ice)]
          border-b border-[rgba(187,231,246,0.16)]
          {className || ''}
        ">{col}</td>
      ))}
    </tr>
  )
}

export function TableCell({ className, children }: TableCellProps): ReactNode {
  return (
    <td className="
      px-4 py-3 text-sm text-[var(--ice)]
      border-b border-[rgba(187,231,246,0.16)]
      {className || ''}
    ">{children}</td>
  )
}

function ReactArrayMap<T>(arr: T[], fn: (item: T, index: number) => ReactNode): ReactNode[] {
  const result: ReactNode[] = []
  for (let i = 0; i < arr.length; i++) {
    result.push(fn(arr[i], i))
  }
  return result
}