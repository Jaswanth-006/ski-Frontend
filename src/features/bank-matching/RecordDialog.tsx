import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useListExpenseItemsV1ExpenseItemsGet } from '@/api/generated/catalog/catalog'
import { useCreateExpenseV1ExpensesPost } from '@/api/generated/expenses/expenses'
import type { BankLineOut, MoneyMovementCreateKind } from '@/api/generated/model'
import { useCreateMoneyMovementV1MoneyMovementsPost } from '@/api/generated/money/money'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { useSaveKey } from '@/lib/saveKey'

const NOTE_LENGTH = 280

/** Enter in the app what only the bank knew about: charges, interest, the owner's money. */
export function RecordDialog({ accountId, line, onClose }: { accountId: string; line: BankLineOut; onClose: () => void }) {
  const queryClient = useQueryClient()
  const isIn = Number(line.amount) > 0
  const [what, setWhat] = useState(isIn ? 'other_income' : '')
  const [error, setError] = useState<string | null>(null)
  const saveKey = useSaveKey()
  const expense = useCreateExpenseV1ExpensesPost({ request: saveKey.request })
  const movement = useCreateMoneyMovementV1MoneyMovementsPost({ request: saveKey.request })
  const itemsQuery = useListExpenseItemsV1ExpenseItemsGet({ active: 'true' }, { query: { enabled: !isIn } })
  const items = itemsQuery.data?.status === 200 ? itemsQuery.data.data : []

  const save = async () => {
    setError(null)
    const common = {
      business_date: line.date,
      amount: Math.abs(Number(line.amount)),
      method: 'digital' as const,
      bank_account_id: accountId,
      note: line.description.slice(0, NOTE_LENGTH),
    }
    const isExpense = items.some((i) => i.id === what)
    let res: { status: number; data: unknown }
    try {
      res = isExpense
        ? await expense.mutateAsync({ data: { ...common, item_id: what } })
        : await movement.mutateAsync({ data: { ...common, kind: what as MoneyMovementCreateKind } })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status !== 201) return setError(detailOf(res.data, 'Could not save it.'))
    await queryClient.invalidateQueries()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Enter it in the app">
      <div className="flex flex-col gap-3.5">
        <p className="text-[13px] text-muted">
          {line.description}: <Money value={Math.abs(Number(line.amount))} exact className="font-semibold text-ink" />{' '}
          {isIn ? 'came in' : 'went out'} on {line.date.split('-').reverse().join('-')}.
        </p>
        <div>
          <label htmlFor="r-what" className="mb-1.5 block text-[12.5px] font-medium text-ink">What was it?</label>
          <Select id="r-what" value={what} onChange={(e) => setWhat(e.target.value)}>
            {isIn ? (
              <>
                <option value="other_income">Other income, such as interest</option>
                <option value="owner_in">Owner put money in</option>
              </>
            ) : (
              <>
                <option value="">Select…</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>Expense: {i.name}</option>
                ))}
                <option value="owner_out">Owner took money out</option>
              </>
            )}
          </Select>
        </div>
        <p className="text-[12px] text-muted">
          {isIn
            ? 'If this is cash or UPI that was deposited, close this and enter it on the Deposits page.'
            : 'A payment to the plant or to another bank goes on the Deposits page, a salary on Owner & Staff. New expense names are added in Master Catalog.'}
        </p>
        {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!what || expense.isPending || movement.isPending}>
            {expense.isPending || movement.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
