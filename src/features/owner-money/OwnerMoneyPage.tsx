import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useDeleteMoneyMovementV1MoneyMovementsMovementIdDeletePost,
  useListMoneyMovementsV1MoneyMovementsGet,
  useListStaffV1StaffGet,
} from '@/api/generated/money/money'
import type { MoneyMovementOut } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { asResult, DeleteDialog } from '@/features/corrections/shared'
import { todayISO } from '@/lib/date'
import { EditMoney } from './EditMoney'
import { labelOf, moved } from './kinds'
import { MoneyForm } from './MoneyForm'
import { StaffCard } from './StaffCard'

const day = (iso: string) => iso.split('-').reverse().join('-')

/** Money that is neither a sale nor an expense: the owner's own, and the staff's. */
export function OwnerMoneyPage() {
  const queryClient = useQueryClient()
  const [start, setStart] = useState(`${todayISO().slice(0, 8)}01`)
  const [end, setEnd] = useState(todayISO())
  const [deleting, setDeleting] = useState<MoneyMovementOut | null>(null)
  const [editing, setEditing] = useState<MoneyMovementOut | null>(null)
  const staffQuery = useListStaffV1StaffGet()
  const listQuery = useListMoneyMovementsV1MoneyMovementsGet({ start, end })
  const remove = useDeleteMoneyMovementV1MoneyMovementsMovementIdDeletePost()
  const staff = staffQuery.data?.status === 200 ? staffQuery.data.data : []
  const entries = listQuery.data?.status === 200 ? listQuery.data.data : []

  return (
    <AppShell title="Owner & Staff" subtitle="Starting cash, the owner's money, salaries and advances">
      <MoneyForm staff={staff} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Entries"
            hint={`${entries.length} in this period`}
            className="flex-wrap gap-2 pb-3"
            right={
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                <Input type="date" aria-label="From" className="h-8 w-[140px]" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
                to
                <Input type="date" aria-label="To" className="h-8 w-[140px]" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />
              </div>
            }
          />
          {entries.length === 0 ? (
            <p className="px-[18px] pb-6 text-[13px] text-muted">
              {listQuery.isLoading ? 'Loading…' : 'Nothing entered in this period.'}
            </p>
          ) : (
            <DataTable
              columns={[
                { key: 'date', header: 'Date', render: (m) => <span className="num whitespace-nowrap">{day(m.business_date)}</span> },
                {
                  key: 'what',
                  header: 'What',
                  render: (m) => (
                    <div>
                      <div className="text-ink">
                        {labelOf(m.kind)}
                        {m.staff_name ? ` · ${m.staff_name}` : ''}
                        {m.holding_name ? ` · ${m.holding_name}` : ''}
                      </div>
                      <div className="text-[11.5px] text-muted">
                        {m.method === 'cash' ? 'Cash' : m.bank_account_id ? 'Bank' : 'UPI in the box'}
                        {Number(m.advance_cut) ? (
                          <>
                            {' '}· full salary <Money value={Number(m.amount)} exact />, <Money value={Number(m.advance_cut)} exact /> cut for advance
                          </>
                        ) : null}
                        {Number(m.interest) ? (
                          <>
                            {' '}· <Money value={Number(m.interest)} exact /> of it is interest
                          </>
                        ) : null}
                        {m.note ? ` · ${m.note}` : ''}
                      </div>
                    </div>
                  ),
                },
                { key: 'amount', header: 'In / out ₹', numeric: true, render: (m) => <Money value={moved(m)} exact bare className={moved(m) < 0 ? 'text-ink' : 'text-ok'} /> },
                {
                  key: 'actions',
                  header: '',
                  render: (m) => m.kind === 'refund' ? (
                    <Link to="/returns" className="whitespace-nowrap text-[12px] font-medium text-navy hover:text-orange">From a return</Link>
                  ) : (
                    <div className="flex justify-end gap-1.5">
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${labelOf(m.kind)} of ${day(m.business_date)}`} onClick={() => setEditing(m)}>
                      <Pencil size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-bad" aria-label={`Delete ${labelOf(m.kind)} of ${day(m.business_date)}`} onClick={() => setDeleting(m)}>
                      <Trash2 size={14} />
                    </Button>
                    </div>
                  ),
                },
              ]}
              data={entries}
              getRowKey={(m) => m.id}
            />
          )}
        </Card>
        <StaffCard staff={staff} />
      </div>
      {editing ? <EditMoney entry={editing} staff={staff} onClose={() => setEditing(null)} /> : null}
      <DeleteDialog
        open={deleting !== null}
        title="Delete this entry?"
        what="Only for an entry that should not be there. To correct one, use Edit."
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(remove.mutateAsync({ movementId: deleting?.id ?? '', data: { reason } }))
          await queryClient.invalidateQueries()
          return res
        }}
      />
    </AppShell>
  )
}
