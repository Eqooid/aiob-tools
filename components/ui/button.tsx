import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Button({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        'inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md px-4 font-medium',
        'bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-active',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        'disabled:cursor-default disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
