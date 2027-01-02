import { Bell, Menu } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/cn'

interface TopbarProps {
  title: string
  subtitle?: string
  /** Page-specific action buttons rendered on the right (before the bell). */
  actions?: ReactNode
  notificationCount?: number
  onMenu?: () => void
}

const ICON_BUTTON = cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative shrink-0')

export function Topbar({ title, subtitle, actions, notificationCount = 0, onMenu }: TopbarProps) {
  return (
    <header className="flex flex-wrap md:flex-nowrap items-center justify-between gap-x-4 gap-y-3 px-4 md:px-7 py-[18px] bg-white/80 backdrop-blur border-b border-line sticky top-0 z-10 print:hidden">
      <button type="button" className={cn(ICON_BUTTON, 'md:hidden')} aria-label="Open menu" onClick={onMenu}>
        <Menu size={18} />
      </button>
      <div className="mr-auto min-w-0 flex-1">
        <h1 className="text-[20px] font-bold text-ink">{title}</h1>
        {subtitle ? <div className="text-[12.5px] text-muted mt-0.5">{subtitle}</div> : null}
      </div>

      {actions ? (
        <div className="order-last flex w-full flex-wrap items-center gap-3 md:order-none md:w-auto md:justify-end">
          {actions}
        </div>
      ) : null}
        <Link
          to="/alerts"
          className={ICON_BUTTON}
          aria-label={notificationCount > 0 ? `Alerts: ${notificationCount} to fix` : 'Alerts'}
        >
          <Bell size={18} />
          {notificationCount > 0 ? (
            <span className="absolute -top-1 -right-1 bg-orange text-white text-[10px] font-bold min-w-[16px] h-4 rounded-lg grid place-items-center px-[3px]">
              {notificationCount}
            </span>
          ) : null}
        </Link>
    </header>
  )
}
