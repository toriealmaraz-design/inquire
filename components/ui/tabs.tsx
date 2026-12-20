"use client"
// Tabs component
import { ReactNode, useState, useEffect } from 'react'

export type TabsValue = string

export interface TabsProps {
  defaultValue?: TabsValue
  value?: TabsValue
  onValueChange?: (value: TabsValue) => void
  disabled?: boolean
  className?: string
}

export interface TabsListProps {
  className?: string
}

export interface TabsTriggerProps {
  value: TabsValue
  children: ReactNode
  disabled?: boolean
  'data-value'?: string
  className?: string
}

export interface TabsContentProps {
  value: TabsValue
  children: ReactNode
  className?: string
}

/** TabsList renders tab triggers */
export function TabsList({
  className,
  ...props
}: TabsListProps & React.HTMLAttributes<HTMLDivElement>): ReactNode {
  return <div className={className} role="tablist" {...props} />
}

/** TabsTrigger renders a tab button */
export function TabsTrigger({
  value,
  children,
  disabled = false,
  'data-value': dataValue,
  className,
  ...props
}: TabsTriggerProps & React.HTMLAttributes<HTMLButtonElement>): ReactNode {
  const [isActive, setIsActive] = useState(() => {
    const stored = localStorage.getItem(`tab-state-${dataValue}`)
    return stored ? JSON.parse(stored) : false
  })

  useEffect(() => {
    localStorage.setItem(`tab-state-${dataValue}`, JSON.stringify(isActive))
  }, [isActive])

  return (
    <button
      disabled={disabled}
      className={`
        inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium
        transition-colors
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        data-[state=active]:bg-[var(--gn-bg)/10] data-[state=active]:text-[var(--gn-accent)]
        data-[state=active]:border-b data-[state=active]:border-[var(--gn-accent)]
        ${isActive ? 'border-b border-[var(--gn-accent)]' : ''}
      `}
      role="tab"
      aria-controls={`tab-content-${dataValue}`}
      aria-selected={isActive}
      onClick={() => setIsActive(true)}
      {...props}
    >
      {children}
    </button>
  )
}

/** TabsContent renders a tab panel */
export function TabsContent({
  value,
  children,
  className,
  ...props
}: TabsContentProps & React.HTMLAttributes<HTMLDivElement>): ReactNode {
  const [isVisible, setIsVisible] = useState(() => {
    const stored = localStorage.getItem(`tab-content-${value}`)
    return stored ? JSON.parse(stored) : false
  })

  useEffect(() => {
    localStorage.setItem(`tab-content-${value}`, JSON.stringify(isVisible))
  }, [isVisible])

  return (
    <div
      role="tabpanel"
      aria-labelledby={`tab-trigger-${value}`}
      className={`
        hidden
        ${isVisible ? 'block animate-fade-in' : 'hidden'}
      `}
      {...props}
    >
      {children}
    </div>
  )
}