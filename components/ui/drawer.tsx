// Drawer component
import { ReactNode, useState } from 'react'

export type DrawerSide = 'left' | 'right'

export interface DrawerProps {
  children: ReactNode
  className?: string
  side?: DrawerSide
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function Drawer({ children, className, side = 'left', open = true, onOpenChange }: DrawerProps): ReactNode {
  const drawerWidth = side === 'right' ? 'w-64' : 'w-80'
  const transform = side === 'right' ? 'translateX(100%)' : 'translateX(-100%)'

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="
          ${drawerWidth}
          bg-[var(--gn-bg)]
          border2 border-[var(--gn-border)]/50
          ${transform}
          transition-transform
          shadow-2xl
          flex
          flex-col
          height-full
          ${open ? '' : 'opacity-0 pointer-events-none transition-transform duration-300'}
        "
        role="dialog"
        aria-modal="true"
      >
        <div className="p-4 border-b border-[var(--gn-border)]/50">
          {children}
        </div>
      </div>
    </div>
  )
}