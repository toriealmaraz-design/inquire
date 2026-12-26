import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[14px] border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-dark)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c1)] active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-[var(--danger-on-dark)] aria-invalid:ring-2 aria-invalid:ring-[var(--danger-on-dark)]/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-[var(--c3)] text-[var(--ink)] hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] active:bg-[color-mix(in_srgb,var(--c3)_85%,black)]',
        outline:
          'border-[rgba(120,208,237,0.55)] bg-transparent text-[var(--ice)] hover:bg-[rgba(120,208,237,0.10)] hover:text-[var(--ice)] active:bg-[rgba(120,208,237,0.16)]',
        secondary:
          'bg-[var(--c2)] text-white hover:bg-[color-mix(in_srgb,var(--c2)_80%,white)] active:bg-[color-mix(in_srgb,var(--c2)_85%,black)]',
        ghost:
          'bg-transparent text-[var(--ice)] hover:bg-[rgba(120,208,237,0.10)] hover:text-[var(--ice)] active:bg-[rgba(120,208,237,0.16)]',
        destructive:
          'bg-[var(--danger-on-light)] text-white hover:bg-[color-mix(in_srgb,var(--danger-on-light)_80%,white)] active:bg-[color-mix(in_srgb,var(--danger-on-light)_85%,black)]',
        link: 'text-[var(--c4)] underline-offset-4 hover:underline focus-visible:ring-offset-0',
      },
      size: {
        default:
          'min-h-11 h-11 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
        xs: "min-h-8 h-8 gap-1 rounded-[10px] px-2.5 text-xs in-data-[slot=button-group]:rounded-[10px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-9 h-9 gap-1.5 rounded-[12px] px-3 text-[0.8rem] in-data-[slot=button-group]:rounded-[12px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'min-h-12 h-12 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4',
        icon: 'size-11',
        'icon-xs':
          "size-8 rounded-[10px] in-data-[slot=button-group]:rounded-[10px] [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-9 rounded-[12px] in-data-[slot=button-group]:rounded-[12px]',
        'icon-lg': 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
