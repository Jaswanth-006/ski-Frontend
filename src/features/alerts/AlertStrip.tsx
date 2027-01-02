import { ArrowRight, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { useAlerts } from './useAlerts'

/** Dashboard: the first thing to look at, either all clear or what is wrong. */
export function AlertStrip() {
  const { data, toFix } = useAlerts()
  if (!data) return null
  if (toFix === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-ok/25 bg-okbg px-4 py-3 text-[13px] text-ink">
        <ShieldCheck size={18} className="shrink-0 text-ok" />
        {data.open_old > 0 ? (
          <span>
            Nothing new to fix.{' '}
            <Link to="/alerts" className="font-semibold underline underline-offset-2">
              {data.open_old} from before you started
            </Link>{' '}
            can still be looked at.
          </span>
        ) : (
          'Nothing leaking. The books, cash and stock agree.'
        )}
      </div>
    )
  }
  const critical = data.open_critical > 0
  const top = data.alerts.find((a) => a.status === 'open' && !a.from_start)
  return (
    <Link
      to="/alerts"
      className={cn(
        'flex items-center gap-3 rounded-xl border px-4 py-3 text-[13px] text-ink transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        critical ? 'border-bad/30 bg-badbg' : 'border-warn/30 bg-warnbg',
      )}
    >
      <TriangleAlert size={18} className={cn('shrink-0', critical ? 'text-bad' : 'text-warn')} />
      <span className="min-w-0 flex-1">
        <b>
          {toFix} {toFix === 1 ? 'thing needs' : 'things need'} checking.
        </b>{' '}
        {top?.title}
      </span>
      <ArrowRight size={16} className="shrink-0 text-muted" />
    </Link>
  )
}
