import { useListBankAccountsV1BankAccountsGet } from '@/api/generated/banking/banking'
import type { BankAccountOut } from '@/api/generated/model'
import { Select } from '@/components/ui/select'

/** UPI money still in the cashier box, not yet in any bank account. */
const BOX = 'box'

interface PaidFrom {
  accounts: BankAccountOut[]
  /** What the select shows. */
  selected: string
  /** What to send: the bank account, or null for cash and money in the box. */
  accountId: string | null
}

/** Which bank account a digital expense came out of; the first account until one is picked. */
export function usePaidFrom(method: string, picked: string | null): PaidFrom {
  const query = useListBankAccountsV1BankAccountsGet({ active: 'all' })
  const all = query.data?.status === 200 ? query.data.data : []
  const accounts = all.filter((a) => a.is_active || a.id === picked)
  const selected = picked ?? accounts[0]?.id ?? BOX
  return { accounts, selected, accountId: method === 'digital' && selected !== BOX ? selected : null }
}

/** The starting choice when editing: keep where the money came from. */
export const pickedFor = (expense: { method: string; bank_account_id?: string | null }): string | null =>
  expense.method === 'digital' ? (expense.bank_account_id ?? BOX) : null

interface PaidFromSelectProps {
  id?: string
  className?: string
  paidFrom: PaidFrom
  onPick: (value: string) => void
}

export function PaidFromSelect({ id, className, paidFrom, onPick }: PaidFromSelectProps) {
  return (
    <Select id={id} className={className} value={paidFrom.selected} onChange={(e) => onPick(e.target.value)}>
      {paidFrom.accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.bank_name} · {a.account_type}
          {a.label ? ` (${a.label})` : ''}
        </option>
      ))}
      <option value={BOX}>UPI in the cashier box</option>
    </Select>
  )
}
