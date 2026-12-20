import { ReactNode } from 'react'

export type LogoVariant = 'horizontal' | 'stacked' | 'mark' | 'wordmark'

export interface LogoProps {
  variant?: LogoVariant
  width?: number | string
  height?: number | string
  className?: string
  alt?: string
}

/**
 * Logo component using the new brand kit assets.
 * Variants:
 *   - "horizontal": horizontal lockup (white on transparent, navy on transparent)
 *   - "stacked": stacked lockup
 *   - "mark": just the mark (white, navy)
 *   - "wordmark": just the wordmark (navy)
 */
export function Logo({
  variant = 'horizontal',
  width,
  height,
  className,
  alt = 'Gemini Nexus',
}: LogoProps): ReactNode {
  const srcMap: Record<string, string> = {
    horizontal: '/brand/png/lockup-horizontal-white.png',
    navy: '/brand/png/lockup-horizontal-navy.png',
    stacked: '/brand/png/lockup-stacked-white.png',
    mark: '/brand/png/mark-white.png',
    wordmark: '/brand/svg/wordmark-navy.svg',
  }

  const getSrc = (v: string) => srcMap[v] || srcMap.horizontal

  return (
    <img
      src={getSrc(variant as any)}
      alt={alt}
      width={width}
      height={height}
      className={className}
      loading="lazy"
    />
  )
}