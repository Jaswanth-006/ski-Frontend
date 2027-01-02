import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useListExpenseItemsV1ExpenseItemsGet } from '@/api/generated/catalog/catalog'
import {
  useCreateExpenseV1ExpensesPost,
  useListExpensesV1ExpensesGet,
} from '@/api/generated/expenses/expenses'
import { useListUsersV1UsersGet } from '@/api/generated/users/users'
import type { ExpenseItemOut, ExpenseOut, UserOut } from '@/api/generated/model'
import { PaidFromSelect, usePaidFrom } from './PaidFromSelect'
import { AppShell } from '@/components/app/AppShell'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'

const today = todayISO

export function ExpensesPage() {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(today())
  const [itemId, setItemId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [picked, setPicked] = useState<string | null>(null)
  const paidFrom = usePaidFrom(method, picked)
  const [note, setNote] = useState('')
  const [deliveryId, setDeliveryId] = useState('')
  const [error, setError] = useState<string | null>(null)

  const itemsQuery = useListExpenseItemsV1ExpenseItemsGet({ active: 'true' })
  const listQuery = useListExpensesV1ExpensesGet({ date })
  const driversQuery = useListUsersV1UsersGet({ role: 'delivery', active: true })
  const saveKey = useSaveKey()
  const createMutation = useCreateExpenseV1ExpensesPost({ request: saveKey.request })

  const items: ExpenseItemOut[] =
    itemsQuery.data?.status === 200 ? itemsQuery.data.data : []
  const expenses: ExpenseOut[] = listQuery.data?.status === 200 ? listQuery.data.data : []
  const drivers: UserOut[] = driversQuery.data?.status === 200 ? driversQuery.data.data : []

  const add = async () => {
    setError(null)
    if (!itemId || Number(amount) <= 0) return setError('Pick an item and a positive amount.')
    let res
    try {
      res = await createMutation.mutateAsync({
        data: {
          business_date: date,
          item_id: itemId,
          amount: Number(amount),
          method,
          note: note || undefined,
          delivery_id: deliveryId || undefined,
          bank_account_id: paidFrom.accountId ?? undefined,
        },
      })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status === 201) {
      saveKey.renew()
      await queryClient.invalidateQueries()
      setAmount('')
      setNote('')
      setDeliveryId('')
    } else {
      setError(detailOf(res.data, 'Could not save the expense.'))
    }
  }

  return (
    <AppShell title="Expenses" subtitle="Daily outflows">
      <Card>
        <CardHeader title="Log an expense" hint="Cash comes out of the cashier box, digital out of the bank account you pick" />
        <div className="p-[18px] flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[12.5px] text-muted mb-1">Date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-[150px]" />
          </div>
          <div className="min-w-[180px]">
            <label className="block text-[12.5px] text-muted mb-1">Item</label>
            <Select value={itemId} onChange={(e) => setItemId(e.target.value)} className="h-9">
              <option value="">Select…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12.5px] text-muted mb-1">Amount ₹</label>
            <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-[120px] num text-right" />
          </div>
          <div>
            <label className="block text-[12.5px] text-muted mb-1">Method</label>
            <Select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 w-[120px]">
              <option value="cash">Cash</option>
              <option value="digital">Digital</option>
            </Select>
          </div>
          {method === 'digital' ? (
            <div className="min-w-[180px]">
              <label htmlFor="paid-from" className="block text-[12.5px] text-muted mb-1">
                Paid from
              </label>
              <PaidFromSelect id="paid-from" className="h-9" paidFrom={paidFrom} onPick={setPicked} />
            </div>
          ) : null}
          <div className="min-w-[170px]">
            <label className="block text-[12.5px] text-muted mb-1">Delivery boy (optional)</label>
            <Select
              value={deliveryId}
              onChange={(e) => setDeliveryId(e.target.value)}
              className="h-9"
            >
              <option value="">— agency —</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex-1 min-w-[160px]">
            <label className="block text-[12.5px] text-muted mb-1">Note (optional)</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} className="h-9" />
          </div>
          <Button variant="primary" className="h-9" onClick={add} disabled={createMutation.isPending}>
            <Plus size={16} />
            Add
          </Button>
        </div>
        {error ? (
          <div className="mx-[18px] mb-[18px] text-[12.5px] text-bad bg-badbg rounded-lg px-3 py-2">{error}</div>
        ) : null}
      </Card>

      <Card>
        <CardHeader title="Today's expenses" hint={`${expenses.length} entries`} />
        {expenses.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-muted">No expenses logged for this date.</div>
        ) : (
          <div className="px-[18px] pb-4 pt-1 flex flex-col">
            {expenses.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 py-2.5 border-b border-line last:border-0">
                <div>
                  <div className="text-[13.5px] font-medium text-ink">{e.item_name}</div>
                  <div className="text-[11.5px] text-muted">
                    {e.method}
                    {e.delivery_name ? ` · ${e.delivery_name}` : ''}
                    {e.note ? ` · ${e.note}` : ''}
                  </div>
                </div>
                <Money value={Number(e.amount)} className="font-display font-semibold text-ink" />
              </div>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  )
}
