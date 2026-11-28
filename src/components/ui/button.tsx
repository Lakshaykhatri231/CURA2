import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:translate-y-px disabled:opacity-45 disabled:active:translate-y-0 select-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-brand text-paper shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(15_42_33/0.3)] hover:bg-brand-700 disabled:hover:bg-brand',
        secondary: 'bg-surface text-ink border border-line shadow-hairline hover:border-line-strong hover:bg-paper',
        ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
        subtle: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
        danger: 'bg-surface text-alert border border-alert-line hover:bg-alert-bg',
        rec: 'bg-rec text-white hover:bg-[#a9361f] shadow-[0_1px_2px_rgb(120_30_15/0.35)]',
        link: 'text-brand-700 underline-offset-4 hover:underline px-0 h-auto',
      },
      size: {
        sm: 'h-8 rounded-md px-3 text-[13px] [&_svg]:size-3.5',
        md: 'h-10 rounded-md px-4 text-[14px] [&_svg]:size-4',
        lg: 'h-12 rounded-lg px-6 text-[15px] [&_svg]:size-[18px]',
        icon: 'size-9 rounded-md [&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
))
Button.displayName = 'Button'
