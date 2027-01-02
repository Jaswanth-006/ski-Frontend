import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useListPeopleV1PeopleGet, useListVendorsV1VendorsGet } from '@/api/generated/banking/banking'
import { useCreateChequeV1ChequesPost } from '@/api/generated/cheques/cheques'
import { useListCustomersV1CustomersGet } from '@/api/generated/customers/customers'
import { useListExpenseItemsV1ExpenseItemsGet } from '@/api/generated/catalog/catalog'
import type { ChequeCreateDirection, ChequeCreatePartyKind } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { BankAccountSelect } from './BankAccountSelect'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'

const LABEL = 'mb-1 block text-[12.5px] text-muted'
const KIND_LABEL: Record<ChequeCreatePartyKind, string> = {
  customer: 'Customer',
  person: 'Debtor / creditor',
  vendor: 'Vendor',
  expense: 'Expense',
}
const KINDS: Record<ChequeCreateDirection, ChequeCreatePartyKind[]> = {
  received: ['customer', 'person'],
  given: ['vendor', 'expense', 'person'],
}

function useParties(kind: ChequeCreatePartyKind): { id: string; name: string }[] {
  const customers = useListCustomersV1CustomersGet(undefined, { query: { enabled: kind === 'customer' } })
  const people = useListPeopleV1PeopleGet(undefined, { query: { enabled: kind === 'person' } })
  const vendors = useListVendorsV1VendorsGet(undefined, { query: { enabled: kind === 'vendor' } })
  const items = useListExpenseItemsV1ExpenseItemsGet(undefined, { query: { enabled: kind === 'expense' } })
  const q = { customer: customers, person: people, vendor: vendors, expense: items }[kind]
  return q.data?.status === 200 ? q.data.data : []
}

export function ChequeForm() {
  const queryClient = useQueryClient()
  const [direction, setDirection] = useState<ChequeCreateDirection>('received')
  const [kind, setKind] = useState<ChequeCreatePartyKind>('customer')
  const [party, setParty] = useState('')
  const [number, setNumber] = useState('')
  const [chequeDate, setChequeDate] = useState(todayISO())
  const [entryDate, setEntryDate] = useState(todayISO())
  const [amount, setAmount] = useState('')
  const [drawnOn, setDrawnOn] = useState('')
  const [account, setAccount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const saveKey = useSaveKey()
  const create = useCreateChequeV1ChequesPost({ request: saveKey.request })
  const parties = useParties(kind)
  const isReceived = direction === 'received'

  const pickKind = (next: ChequeCreatePartyKind) => {
    setKind(next)
    setParty('')
  }

  const problem = () => {
    if (!party) return `Pick the ${KIND_LABEL[kind].toLowerCase()}.`
    if (!/^\d{6}$/.test(number)) return 'Enter the 6-digit cheque number, printed at the bottom left.'
    if (!(Number(amount) > 0)) return 'Enter an amount above zero.'
    if (isReceived && !drawnOn.trim()) return 'Enter the bank named on the cheque.'
    if (!isReceived && !account) return 'Pick the bank account the cheque is from.'
    return null
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const wrong = problem()
    setError(wrong)
    if (wrong) return
    let res
    try {
      res = await create.mutateAsync({
        data: {
          direction,
          cheque_no: number,
          cheque_date: chequeDate,
          entry_date: entryDate,
          amount: Number(amount),
          party_kind: kind,
          party_id: party,
          drawn_on: isReceived ? drawnOn : undefined,
          bank_account_id: isReceived ? undefined : account,
          note: note || undefined,
        },
      })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status !== 201) return setError(detailOf(res.data, 'Could not save the cheque.'))
    saveKey.renew()
    setNumber('')
    setAmount('')
    setNote('')
    await queryClient.invalidateQueries()
  }

  return (
    <Card>
      <CardHeader title="New cheque" hint="It counts as money only when you mark it cleared" />
      <form onSubmit={save} className="flex flex-wrap items-end gap-3 p-[18px]" noValidate>
        <div>
          <label htmlFor="c-direction" className={LABEL}>Cheque was</label>
          <Select
            id="c-direction"
            className="h-9 w-[130px]"
            value={direction}
            onChange={(e) => {
              const next = e.target.value as ChequeCreateDirection
              setDirection(next)
              pickKind(KINDS[next][0])
            }}
          >
            <option value="received">Received</option>
            <option value="given">Given</option>
          </Select>
        </div>
        <div>
          <label htmlFor="c-kind" className={LABEL}>{isReceived ? 'From' : 'For'}</label>
          <Select id="c-kind" className="h-9 w-[165px]" value={kind} onChange={(e) => pickKind(e.target.value as ChequeCreatePartyKind)}>
            {KINDS[direction].map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </Select>
        </div>
        <div className="min-w-[180px]">
          <label htmlFor="c-party" className={LABEL}>Name</label>
          <Select id="c-party" className="h-9" value={party} onChange={(e) => setParty(e.target.value)}>
            <option value="">Select…</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="c-number" className={LABEL}>Cheque number</label>
          <Input id="c-number" inputMode="numeric" maxLength={6} className="num h-9 w-[120px]" value={number} onChange={(e) => setNumber(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-amount" className={LABEL}>Amount ₹</label>
          <Input id="c-amount" type="number" min={0} className="num h-9 w-[130px] text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-date" className={LABEL}>Date on the cheque</label>
          <Input id="c-date" type="date" className="h-9 w-[150px]" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-entry" className={LABEL}>{isReceived ? 'Received on' : 'Given on'}</label>
          <Input id="c-entry" type="date" className="h-9 w-[150px]" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
        </div>
        {isReceived ? (
          <div className="min-w-[160px]">
            <label htmlFor="c-bank" className={LABEL}>Bank on the cheque</label>
            <Input id="c-bank" maxLength={80} className="h-9" value={drawnOn} onChange={(e) => setDrawnOn(e.target.value)} />
          </div>
        ) : (
          <div className="min-w-[180px]">
            <label htmlFor="c-account" className={LABEL}>From our account</label>
            <BankAccountSelect id="c-account" className="h-9" value={account} onChange={setAccount} />
          </div>
        )}
        <div className="min-w-[150px] flex-1">
          <label htmlFor="c-note" className={LABEL}>Note (optional)</label>
          <Input id="c-note" maxLength={280} className="h-9" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <Button type="submit" variant="primary" className="h-9" disabled={create.isPending}>
          <Plus size={16} />
          Save
        </Button>
      </form>
      {error ? (
        <div role="alert" className="mx-[18px] mb-[18px] rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div>
      ) : null}
    </Card>
  )
}
