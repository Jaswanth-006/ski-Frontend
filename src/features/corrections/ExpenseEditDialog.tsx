import { useState } from 'react'
import { useListExpenseItemsV1ExpenseItemsGet } from '@/api/generated/catalog/catalog'
import { editExpenseV1ExpensesExpenseIdPut } from '@/api/generated/corrections/corrections'
import type { ExpenseOut } from '@/api/generated/model'
import { useListUsersV1UsersGet } from '@/api/generated/users/users'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PaidFromSelect, pickedFor, usePaidFrom } from '@/features/expenses/PaidFromSelect'
import { asResult, EditDialog, Field } from './shared'

/** Change a saved expense; where it was paid from stays unless changed here. */
export function ExpenseEditDialog({
  expense,
  onClose,
  onDone,
}: {
  expense: ExpenseOut
  onClose: () => void
  onDone: () => Promise<unknown>
}) {
  const itemsQ = useListExpenseItemsV1ExpenseItemsGet({ active: 'all' })
  const driversQ = useListUsersV1UsersGet({ role: 'delivery' })
  const items = itemsQ.data?.status === 200 ? itemsQ.data.data : []
  const drivers = driversQ.data?.status === 200 ? driversQ.data.data : []
  const [date, setDate] = useState(expense.business_date)
  const [itemId, setItemId] = useState(expense.item_id)
  const [amount, setAmount] = useState(String(Number(expense.amount)))
  const [method, setMethod] = useState(expense.method)
  const [picked, setPicked] = useState(pickedFor(expense))
  const paidFrom = usePaidFrom(method, picked)
  const [deliveryId, setDeliveryId] = useState(expense.delivery_id ?? '')
  const [note, setNote] = useState(expense.note ?? '')

  return (
    <EditDialog
      open
      title="Edit expense"
      onClose={onClose}
      onSave={async (reason) => {
        const res = await asResult(
          editExpenseV1ExpensesExpenseIdPut(expense.id, {
            reason,
            business_date: date,
            item_id: itemId,
            amount: Number(amount),
            method,
            bank_account_id: paidFrom.accountId,
            note: note.trim() || null,
            delivery_id: deliveryId || null,
          } as never),
        )
        if (res.status === 204) await onDone()
        return res
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Amount ₹">
          <Input type="number" min={0} className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Item">
          <Select value={itemId} onChange={(e) => setItemId(e.target.value)}>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Paid by">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option>
            <option value="digital">Digital</option>
          </Select>
        </Field>
      </div>
      {method === 'digital' ? (
        <Field label="Paid from">
          <PaidFromSelect paidFrom={paidFrom} onPick={setPicked} />
        </Field>
      ) : null}
      <Field label="Delivery person (optional)">
        <Select value={deliveryId} onChange={(e) => setDeliveryId(e.target.value)}>
          <option value="">—</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note">
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>
    </EditDialog>
  )
}
