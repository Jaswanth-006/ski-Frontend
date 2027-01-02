import { Circle, CircleCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useGetChecklistV1ChecklistGet } from '@/api/generated/daily/daily'
import type { ChecklistItem } from '@/api/generated/model'
import { Card, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { todayISO } from '@/lib/date'

/** The day's work in order, ticked off by the entries themselves. */
export function DailyChecklist() {
  const query = useGetChecklistV1ChecklistGet({ date: todayISO() })
  const data = query.data?.status === 200 ? query.data.data : null
  if (!data?.items?.length) return null
  const done = data.items.filter((i) => i.done).length
  return (
    <Card>
      <CardHeader
        title="Today's work"
        hint="Each line ticks itself when the entries are in"
        right={<span className="num text-[12.5px] font-semibold text-muted">{done} of {data.items.length} done</span>}
      />
      <Items items={data.items} />
      {data.setup.length ? (
        <div className="border-t border-line pt-3">
          <h3 className="px-[18px] text-[13px] font-bold text-ink">Finish the setup, so the figures are right</h3>
          <Items items={data.setup} />
        </div>
      ) : null}
    </Card>
  )
}

function Items({ items }: { items: ChecklistItem[] }) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 px-3 pb-3 pt-1.5 md:grid-cols-2">
      {items.map((item) => {
        const Icon = item.done ? CircleCheck : Circle
        return (
          <li key={item.key}>
            <Link to={item.link} className="flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Icon size={17} aria-label={item.done ? 'Done' : 'Not done'} className={cn('mt-px shrink-0', item.done ? 'text-ok' : 'text-muted')} />
              <span className="min-w-0">
                <span className={cn('block text-[13px] font-medium', item.done ? 'text-muted' : 'text-ink')}>{item.title}</span>
                <span className="block text-[12px] text-muted">{item.detail}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
