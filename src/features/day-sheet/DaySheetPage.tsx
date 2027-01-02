import { useQueryClient } from '@tanstack/react-query'
import { Download, Loader2, Lock } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useReopenDayV1DaySheetOnDateReopenPost,
  useGetDaySheetV1DaySheetOnDateGet,
} from '@/api/generated/day-sheet/day-sheet'
import type { DaySheetOut, DaySheetRow } from '@/api/generated/model'
import { useAuth } from '@/auth/useAuth'
import { AppShell } from '@/components/app/AppShell'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { DayCountCard } from '@/features/daily/DayCountCard'
import { CashCount, CloseDayDialog } from './CloseDay'
import { exportSheet } from './exportSheet'
import { detailOf, TRY_AGAIN } from '@/lib/apiError'
import { todayISO } from '@/lib/date'

const today = todayISO

export function DaySheetPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const date = searchParams.get('date') ?? today()
  const setDate = (next: string) => setSearchParams(next === today() ? {} : { date: next })
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sheetQuery = useGetDaySheetV1DaySheetOnDateGet(date)
  const [closing, setClosing] = useState(false)
  const reopenMutation = useReopenDayV1DaySheetOnDateReopenPost()
  const { role } = useAuth()
  const isOwner = role === 'super_admin'

  const envelope = sheetQuery.data
  const sheet = envelope && envelope.status === 200 ? envelope.data : null
  const rows: DaySheetRow[] = sheet?.rows ?? []

  const invalidate = () =>
    queryClient.invalidateQueries()

  const reopenDay = async () => {
    setError(null)
    try {
      const res = await reopenMutation.mutateAsync({ onDate: date })
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not open the day again.'))
      await invalidate()
    } catch {
      setError(TRY_AGAIN)
    }
  }
  // Direct .xlsx download — no worker/object storage needed (streams from the API).
  const downloadXlsx = async () => {
    setDownloading(true)
    setError(await exportSheet(date))
    setDownloading(false)
  }

  const dash = <span className="text-muted">—</span>
  const amount = (v: string) => (Number(v) ? <Money exact value={Number(v)} bare /> : dash)

  const columns: Column<DaySheetRow>[] = [
    {
      key: 'name',
      header: 'Party',
      render: (r) => (
        <span className="inline-flex items-center gap-1.5">
          {r.delivery_name}
          {r.party_kind === 'customer' ? (
            <span className="inline-flex items-center rounded-full bg-surface px-[7px] py-[2px] text-[10px] font-semibold text-muted">
              Customer
            </span>
          ) : null}
        </span>
      ),
    },
    { key: 'cyl', header: 'Sold', numeric: true, render: (r) => r.cylinders || dash },
    { key: 'empties', header: 'Empty', numeric: true, render: (r) => r.empties || dash },
    { key: 'damaged', header: 'Return', numeric: true, render: (r) => r.damaged || dash },
    { key: 'amount', header: 'Total amount ₹', numeric: true, render: (r) => amount(r.amount) },
    { key: 'upi', header: 'UPI ₹', numeric: true, render: (r) => amount(r.upi) },
    { key: 'cash', header: 'Cash ₹', numeric: true, render: (r) => amount(r.cash) },
    { key: 'online', header: 'Online ₹', numeric: true, render: (r) => amount(r.online) },
    {
      key: 'route',
      header: 'Route exp. ₹',
      numeric: true,
      render: (r) => amount(String(r.route_expense ?? 0)),
    },
    {
      key: 'balance',
      header: 'Balance ₹',
      numeric: true,
      render: (r) => (Number(r.balance) ? <Money exact value={Number(r.balance)} bare className="text-bad" /> : dash),
    },
  ]

  return (
    <AppShell title="Day Sheet" subtitle="The day's consolidated register">
      {error ? (
        <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">
          {error}
        </div>
      ) : null}
      <Card className="overflow-hidden">
        <CardHeader
          title="Day sheet"
          hint="Per delivery person"
          right={
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-[150px]" />
              {sheet?.is_closed ? (
                <StatusPill variant="warn" size="sm">
                  <Lock size={12} /> Day closed
                </StatusPill>
              ) : (
                <StatusPill variant="open" dot>
                  Day open
                </StatusPill>
              )}
              <Button variant="ghost" className="h-9" onClick={downloadXlsx} disabled={downloading}>
                <Download size={16} />
                {downloading ? 'Preparing…' : 'Export'}
              </Button>
              {!sheet?.is_closed ? (
                <Button variant="primary" className="h-9" onClick={() => setClosing(true)} disabled={!sheet}>
                  Close day
                </Button>
              ) : isOwner ? (
                <Button variant="ghost" className="h-9" onClick={reopenDay} disabled={reopenMutation.isPending}>
                  {reopenMutation.isPending ? 'Reopening…' : 'Reopen day'}
                </Button>
              ) : null}
            </div>
          }
        />

        {sheetQuery.isLoading ? (
          <div className="grid place-items-center py-14 text-muted">
            <Loader2 className="animate-spin text-orange" size={22} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={rows}
            getRowKey={(r) => r.delivery_id}
            footer={
              sheet
                ? [
                    'Total',
                    sheet.totals.cylinders,
                    sheet.totals.empties,
                    sheet.totals.damaged,
                    <Money exact key="a" value={Number(sheet.totals.amount)} bare />,
                    <Money exact key="u" value={Number(sheet.totals.upi)} bare />,
                    <Money exact key="c" value={Number(sheet.totals.cash)} bare />,
                    <Money exact key="o" value={Number(sheet.totals.online)} bare />,
                    <Money exact key="r" value={Number(sheet.totals.route_expense ?? 0)} bare />,
                    <Money exact
                      key="b"
                      value={Number(sheet.totals.balance)}
                      bare
                      className={Number(sheet.totals.balance) ? 'text-bad' : undefined}
                    />,
                  ]
                : undefined
            }
          />
        )}
        {!sheetQuery.isLoading && sheet && rows.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-muted">No sales on this day.</div>
        ) : null}
      </Card>

      {sheet?.is_closed ? <CashCount sheet={sheet} /> : null}
      {sheet ? <DayCountCard date={date} isLocked={!!sheet.is_closed} /> : null}
      {closing && sheet ? (
        <CloseDayDialog sheet={sheet} onClose={() => setClosing(false)} onDone={invalidate} />
      ) : null}
      {sheet ? <AgencyExpenses sheet={sheet} /> : null}
    </AppShell>
  )
}

/** The agency's own expenses that day (not a delivery boy's), with the day's expense totals. */
function AgencyExpenses({ sheet }: { sheet: DaySheetOut }) {
  const agency = Number(sheet.agency_expense_total ?? 0)
  const boys = Number(sheet.expenses_total) - agency
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Agency expenses" hint="Expenses of the agency itself — not a delivery boy's" />
      {(sheet.agency_expenses ?? []).length === 0 ? (
        <div className="py-8 text-center text-[13px] text-muted">No agency expenses on this day.</div>
      ) : (
        <DataTable
          columns={[
            { key: 'item', header: 'Item', render: (e) => <span className="font-medium text-ink">{e.item_name}</span> },
            { key: 'method', header: 'Paid', render: (e) => (e.method === 'cash' ? 'Cash (box)' : 'Digital / bank') },
            { key: 'note', header: 'Note', render: (e) => <span className="text-muted">{e.note || '—'}</span> },
            { key: 'amount', header: 'Amount ₹', numeric: true, render: (e) => <Money exact value={Number(e.amount)} bare /> },
          ]}
          data={sheet.agency_expenses ?? []}
          getRowKey={(e) => e.id}
          footer={['Total', '', '', <Money exact key="t" value={agency} bare />]}
        />
      )}
      <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 px-[18px] py-3 border-t border-line text-[12.5px] text-muted num">
        <span>
          Delivery boys' expenses <Money exact value={boys} bare className="text-ink font-medium" />
        </span>
        <span>
          Agency expenses <Money exact value={agency} bare className="text-ink font-medium" />
        </span>
        <span>
          All expenses <Money exact value={Number(sheet.expenses_total)} bare className="font-display font-bold text-ink" />
        </span>
      </div>
    </Card>
  )
}
