import { Link } from 'react-router-dom'
import { cn } from '@/utils/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-brand)" />
      <path d="M21.5 11.2a7 7 0 1 0 0 9.6" fill="none" stroke="var(--color-paper)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="22.4" cy="16" r="1.7" fill="var(--color-brand-200)" />
    </svg>
  )
}

export function Logo({ to = '/', className, tone = 'ink' }: { to?: string; className?: string; tone?: 'ink' | 'paper' }) {
  return (
    <Link to={to} className={cn('group inline-flex items-center gap-2.5', className)} aria-label="Cura home">
      <LogoMark />
      <span className={cn('display text-[26px] leading-none tracking-[-0.02em]', tone === 'paper' ? 'text-paper' : 'text-ink')}>Cura</span>
    </Link>
  )
}
