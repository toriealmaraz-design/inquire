// Card component
import { ReactNode } from 'react'

type CardVariant = 'default' | 'light' | 'lighter' | 'mid' | 'sunken'

export interface CardProps {
  className?: string
  elevated?: boolean
  variant?: CardVariant
  children: ReactNode
}

const variants: Record<CardVariant, string> = {
  default: 'bg-[var(--c1)] text-[var(--ice)] border-[rgba(120,208,237,0.22)]',
  light: 'bg-[var(--c4)] text-[var(--ink)] border-[rgba(12,71,90,0.12)]',
  lighter: 'bg-[var(--c5)] text-[var(--ink)] border-[rgba(12,71,90,0.10)]',
  mid: 'bg-[var(--c2)] text-white border-[rgba(255,255,255,0.16)]',
  sunken: 'bg-[#0A3D4E] text-[var(--ice)] border-[var(--c2)]',
}

export function Card({ className = '', elevated = false, variant = 'default', children }: CardProps): ReactNode {
  const baseClasses = `rounded-[20px] border p-4 transition-colors ${variants[variant]}`
  const elevationClasses = elevated ? 'shadow-lg shadow-black/10' : ''

  return (
    <div className={[baseClasses, elevationClasses, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  )
}

