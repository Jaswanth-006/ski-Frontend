import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useDeleteReturnV1ReturnsReturnIdDeletePost, useListReturnsV1ReturnsGet } from '@/api/generated/returns/returns'
import type { ReturnOut } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { asResult, DeleteDialog } from '@/features/corrections/shared'
import { formatDay, todayISO } from '@/lib/date'
import { ReturnForm } from './ReturnForm'

const settledBy = (r: ReturnOut) => {
  if (r.party_kind === 'vendor') return 'On the supplier’s account'
  if (r.refund_method === 'cash') return 'Paid back in cash'
  if (r.refund_method === 'digital') return r.bank_account_id ? 'Paid back from the bank' : 'Paid back by UPI from the box'
  return 'Taken off what they owe'
}

/** Goods a customer brought back, and goods sent back to a supplier. */
export function ReturnsPage() {
  const queryClient = useQueryClient()
  const [start, setStart] = useState(`${todayISO().slice(0, 8)}01`)
  const [end, setEnd] = useState(todayISO())
  const [deleting, setDeleting] = useState<ReturnOut | null>(null)
  const query = useListReturnsV1ReturnsGet({ start, end })
  const remove = useDeleteReturnV1ReturnsReturnIdDeletePost()
  const rows = query.data?.status === 200 ? query.data.data : []

  return (
    <AppShell title="Goods Returned" subtitle="Back from a customer, or sent back to a supplier">
      <ReturnForm />
      <Card className="overflow-hidden">
        <CardHeader
          title="Returns"
          hint="To correct one, delete it and enter it again"
          className="flex-wrap gap-2 pb-3"
          right={
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <Input type="date" aria-label="From" className="h-8 w-[140px]" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
              to
              <Input type="date" aria-label="To" className="h-8 w-[140px]" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />
            </div>
          }
        />
        {rows.length === 0 ? (
          <p className="px-[18px] pb-6 text-[13px] text-muted">
            {query.isLoading ? 'Loading…' : query.isError ? 'Could not load the returns.' : 'Nothing returned in this period.'}
          </p>
        ) : (
          <DataTable
            columns={[
              { key: 'date', header: 'Date', render: (r) => <span className="num whitespace-nowrap">{formatDay(r.business_date)}</span> },
              {
                key: 'who',
                header: 'Who',
                render: (r) => (
                  <div>
                    <div className="text-ink">{r.party_name}</div>
                    <div className="text-[11.5px] text-muted">{r.party_kind === 'customer' ? 'Came back from the customer' : 'Sent back to the supplier'}</div>
                  </div>
                ),
              },
              {
                key: 'what',
                header: 'What',
                render: (r) => (
                  <div>
                    <div className="num text-ink">{r.lines.map((l) => `${l.label} × ${l.qty}`).join(' · ')}</div>
                    <div className="text-[11.5px] text-muted">
                      Note {r.note_no}
                      {r.bill_no ? ` · bill ${r.bill_no}` : ''}
                      {r.note ? ` · ${r.note}` : ''}
                    </div>
                  </div>
                ),
              },
              { key: 'settled', header: 'Money', render: (r) => <span className="text-muted">{settledBy(r)}</span> },
              { key: 'gst', header: 'GST in it ₹', numeric: true, render: (r) => <Money value={Number(r.gst_amount)} exact bare /> },
              { key: 'amount', header: 'Amount ₹', numeric: true, render: (r) => <Money value={Number(r.amount)} exact bare /> },
              {
                key: 'delete',
                header: '',
                render: (r) => (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-bad" aria-label={`Delete return ${r.note_no}`} onClick={() => setDeleting(r)}>
                    <Trash2 size={14} />
                  </Button>
                ),
              },
            ]}
            data={rows}
            getRowKey={(r) => r.id}
          />
        )}
      </Card>
      <DeleteDialog
        open={deleting !== null}
        title="Delete this return?"
        what="The stock, the money and the dues go back to how they were before it."
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(remove.mutateAsync({ returnId: deleting?.id ?? '', data: { reason } }))
          await queryClient.invalidateQueries()
          return res
        }}
      />
    </AppShell>
  )
}
