import { useState, type ReactNode } from 'react'
import { useAlerts } from '@/features/alerts/useAlerts'
import { LoadProblem } from './LoadProblem'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

interface AppShellProps {
  title: string
  subtitle?: string
  topbarActions?: ReactNode
  children: ReactNode
}

/** App frame: navy sidebar + main column with a sticky topbar (DESIGN_SYSTEM §6). */
export function AppShell({
  title,
  subtitle,
  topbarActions,
  children,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { toFix } = useAlerts()
  return (
    <div className="grid grid-cols-1 md:grid-cols-[248px_1fr] print:block min-h-screen">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex flex-col min-w-0">
        <Topbar
          title={title}
          subtitle={subtitle}
          actions={topbarActions}
          notificationCount={toFix}
          onMenu={() => setMenuOpen(true)}
        />
        <main className="px-4 md:px-7 py-6 pb-10 print:p-0 flex flex-col gap-5">
          <LoadProblem />
          {children}
        </main>
      </div>
    </div>
  )
}
