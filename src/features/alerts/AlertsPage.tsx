import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useReviewAlertV1AlertsAlertIdReviewPost, useReviewOldAlertsV1AlertsReviewOldPost } from '@/api/generated/alerts/alerts'
import type { AlertOut } from '@/api/generated/model'
import { useAuth } from '@/auth/useAuth'
import { AppShell } from '@/components/app/AppShell'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf } from '@/lib/apiError'
import { cn } from '@/lib/cn'
import { useAlerts } from './useAlerts'

type Severity = AlertOut['severity']

const GROUPS: { severity: Severity; title: string; hint: string; edge: string }[] = [
  { severity: 'critical', title: 'Fix today', hint: 'Money or stock is missing, or the books disagree', edge: 'border-l-bad' },
  { severity: 'warning', title: 'Check', hint: 'Probably a mistake or something forgotten', edge: 'border-l-warn' },
  { severity: 'info', title: 'Good to know', hint: 'Not wrong, but worth a look', edge: 'border-l-navy' },
]

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

export function AlertsPage() {
  const { role } = useAuth()
  const isOwner = role === 'super_admin'
  const { query, data } = useAlerts()
  const [reviewing, setReviewing] = useState<AlertOut | 'old' | null>(null)
  const alerts = data?.alerts ?? []
  const open = alerts.filter((a) => a.status === 'open' && !a.from_start)
  const old = alerts.filter((a) => a.status === 'open' && a.from_start)
  const reviewed = alerts.filter((a) => a.status === 'reviewed')
  const cleared = alerts.filter((a) => a.status === 'resolved')

  return (
    <AppShell
      title="Alerts"
      subtitle={data ? `Checked ${dateTime(data.checked_at)}` : 'Checking the books, cash and stock'}
      topbarActions={
        <Button variant="ghost" onClick={() => query.refetch()} disabled={query.isFetching}>
          <RefreshCw size={16} />
          {query.isFetching ? 'Checking…' : 'Check now'}
        </Button>
      }
    >
      {query.isLoading ? (
        <div className="grid place-items-center py-14">
          <Loader2 className="animate-spin text-orange" size={22} />
        </div>
      ) : null}
      {data && open.length === 0 ? (
        <Card className="flex items-center gap-3 border-ok/25 bg-okbg p-[18px]">
          <ShieldCheck size={22} className="shrink-0 text-ok" />
          <p className="text-[13.5px] text-ink">
            <b>Nothing {old.length ? 'new ' : ''}to fix.</b> The books, cash, dues and stock agree{old.length ? ' since you started' : ''}.
          </p>
        </Card>
      ) : null}
      {GROUPS.map((g) => {
        const items = open.filter((a) => a.severity === g.severity)
        if (items.length === 0) return null
        return (
          <section key={g.severity} aria-label={g.title} className="flex flex-col gap-2.5">
            <h2 className="text-[15px] font-bold text-ink">
              {g.title} <span className="num font-medium text-muted">{items.length}</span>
              <span className="ml-2 text-[12px] font-normal text-muted">{g.hint}</span>
            </h2>
            {items.map((a) => (
              <AlertRow key={a.id} alert={a} edge={g.edge} onReview={isOwner ? () => setReviewing(a) : undefined} />
            ))}
          </section>
        )
      })}
      {old.length ? (
        <details className="group flex flex-col gap-2.5">
          <summary className="cursor-pointer text-[15px] font-bold text-ink">
            From before you started <span className="num font-medium text-muted">{old.length}</span>
            <span className="ml-2 text-[12px] font-normal text-muted">Gaps in old records. Fix what you can, set the rest aside.</span>
          </summary>
          <div className="mt-2.5 flex flex-col gap-2.5">
            {isOwner ? (
              <Button variant="ghost" className="self-start" onClick={() => setReviewing('old')}>
                Set all {old.length} aside
              </Button>
            ) : null}
            {old.map((a) => (
              <AlertRow key={a.id} alert={a} edge="border-l-line" onReview={isOwner ? () => setReviewing(a) : undefined} />
            ))}
          </div>
        </details>
      ) : null}
      <Quiet title="Set aside by the owner" items={reviewed} note={(a) => `${a.reviewed_by ?? 'Owner'}: ${a.review_note ?? ''}`} />
      <Quiet
        title="Cleared in the last 7 days"
        items={cleared}
        note={(a) => (a.resolved_at ? `Cleared ${dateTime(a.resolved_at)}` : '')}
      />
      {reviewing ? <ReviewDialog alert={reviewing} onClose={() => setReviewing(null)} /> : null}
    </AppShell>
  )
}

function AlertRow({ alert, edge, onReview }: { alert: AlertOut; edge: string; onReview?: () => void }) {
  const canReview = onReview && !alert.rule.startsWith('books_')
  return (
    <Card className={cn('border-l-4 p-4', edge)}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-[220px] flex-1">
          <h3 className="num text-[14px] font-bold text-ink">{alert.title}</h3>
          <p className="num mt-0.5 text-[13px] text-muted">{alert.detail}</p>
          <p className="mt-1.5 text-[13px] text-ink">
            <b>What to do:</b> {alert.fix}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canReview ? (
            <Button variant="ghost" className="h-9" onClick={onReview}>
              It&apos;s fine
            </Button>
          ) : null}
          {alert.link ? (
            <Link to={alert.link} className={cn(buttonVariants({ variant: 'primary' }), 'h-9')}>
              Open <ArrowRight size={15} />
            </Link>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

function Quiet({ title, items, note }: { title: string; items: AlertOut[]; note: (a: AlertOut) => string }) {
  if (items.length === 0) return null
  return (
    <Card>
      <CardHeader title={title} hint={`${items.length}`} />
      <ul className="px-[18px] pb-3 pt-1">
        {items.map((a) => (
          <li key={a.id} className="border-b border-line py-2.5 text-[13px] last:border-0">
            <span className="num font-medium text-ink">{a.title}</span>
            <span className="block text-[12px] text-muted">{note(a)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function ReviewDialog({ alert, onClose }: { alert: AlertOut | 'old'; onClose: () => void }) {
  const queryClient = useQueryClient()
  const review = useReviewAlertV1AlertsAlertIdReviewPost()
  const reviewOld = useReviewOldAlertsV1AlertsReviewOldPost()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const data = { reason: reason.trim() }
      const res = alert === 'old' ? await reviewOld.mutateAsync({ data }) : await review.mutateAsync({ alertId: alert.id, data })
      const status = res.status as number
      if (status !== 204) return setError(detailOf(res.data, 'Could not save this.'))
      await queryClient.invalidateQueries()
      onClose()
    } catch {
      setError('Could not reach the server. Try again.')
    }
  }

  return (
    <Modal open onClose={onClose} title={alert === 'old' ? 'Set all old alerts aside' : 'Set this alert aside'}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="num text-[13px] font-medium text-ink">{alert === 'old' ? 'Everything found in the records from before the first check' : alert.title}</p>
        <div>
          <label htmlFor="review-reason" className="mb-1.5 block text-[13px] font-medium text-ink">
            {alert === 'old' ? 'Why are they fine?' : 'Why is it fine?'}
          </label>
          <Input id="review-reason" maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="mt-1.5 text-[12px] text-muted">
            Saved in the audit log. The alert comes back if the amount changes.
          </p>
        </div>
        {error ? (
          <div className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad" role="alert">
            {error}
          </div>
        ) : null}
        <Button type="submit" disabled={reason.trim().length < 3 || review.isPending || reviewOld.isPending}>
          {review.isPending || reviewOld.isPending ? 'Saving…' : 'Set aside'}
        </Button>
      </form>
    </Modal>
  )
}
