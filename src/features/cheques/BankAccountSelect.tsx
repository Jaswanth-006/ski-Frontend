import { useListBankAccountsV1BankAccountsGet } from '@/api/generated/banking/banking'
import { Select } from '@/components/ui/select'

interface Props {
  id: string
  className?: string
  value: string
  onChange: (id: string) => void
}

export function BankAccountSelect({ id, className, value, onChange }: Props) {
  const query = useListBankAccountsV1BankAccountsGet()
  const accounts = query.data?.status === 200 ? query.data.data : []
  return (
    <Select id={id} className={className} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select…</option>
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.bank_name} · {a.account_type}
          {a.label ? ` (${a.label})` : ''}
        </option>
      ))}
    </Select>
  )
}
