import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCreateMoneyMovementV1MoneyMovementsPost } from '@/api/generated/money/money'
import type { MoneyMovementCreateKind, StaffOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { PaidFromSelect, usePaidFrom } from '@/features/expenses/PaidFromSelect'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'
import { HOLDING_NAME, KINDS, kindOf } from './kinds'
import { useHoldings } from './useHoldings'

const LABEL = 'mb-1 block text-[12.5px] text-muted'

export function MoneyForm({ staff }: { staff: StaffOut[] }) {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayISO())
  // The vehicles page opens this form with the kind and the name already picked.
  const [search] = useSearchParams()
  const [kind, setKind] = useState((kindOf(search.get('kind') ?? '')?.key ?? 'owner_out') as MoneyMovementCreateKind)
  const [holdingId, setHoldingId] = useState(search.get('holding') ?? '')
  const [interest, setInterest] = useState('')
  const [staffId, setStaffId] = useState('')
  const [amount, setAmount] = useState('')
  const [cut, setCut] = useState('')
  const [method, setMethod] = useState<'cash' | 'digital'>('cash')
  const [picked, setPicked] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const paidFrom = usePaidFrom(method, picked)
  const saveKey = useSaveKey()
  const create = useCreateMoneyMovementV1MoneyMovementsPost({ request: saveKey.request })

  const chosen = kindOf(kind)
  const holdings = useHoldings(chosen?.holding)
  const person = staff.find((s) => s.id === staffId)
  const advanceCut = kind === 'salary' ? Number(cut) : 0

  const pickStaff = (id: string, forKind = kind) => {
    setStaffId(id)
    const s = staff.find((x) => x.id === id)
    if (forKind !== 'salary' || !s) return
    setAmount(s.monthly_salary ? String(Number(s.monthly_salary)) : '')
    setCut('')
  }

  const save = async () => {
    setError(null)
    if (!(Number(amount) > 0)) return setError('Enter an amount above zero.')
    if (chosen?.isStaff && !staffId) return setError('Pick the staff member. Add them in the list below first.')
    if (chosen?.holding && !holdings.some((h) => h.id === holdingId)) return setError('Pick which one it is for.')
    if (kind === 'loan_paid' && Number(interest) > Number(amount)) return setError('The interest can not be more than the instalment.')
    if (advanceCut > Number(amount)) return setError('The advance cut can not be more than the salary.')
    let res
    try {
      res = await create.mutateAsync({
        data: {
          business_date: date,
          kind,
          amount: Number(amount),
          advance_cut: advanceCut,
          method,
          bank_account_id: kind === 'opening_cash' ? undefined : (paidFrom.accountId ?? undefined),
          staff_id: chosen?.isStaff ? staffId : undefined,
          holding_id: chosen?.holding ? holdingId : undefined,
          interest: kind === 'loan_paid' ? Number(interest) : undefined,
          note: note || undefined,
        },
      })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status !== 201) return setError(detailOf(res.data, 'Could not save it.'))
    saveKey.renew()
    setAmount('')
    setCut('')
    setInterest('')
    setNote('')
    await queryClient.invalidateQueries()
  }

  return (
    <Card>
      <CardHeader title="New entry" hint={chosen?.hint} />
      <div className="flex flex-wrap items-end gap-3 p-[18px]">
        <div>
          <label htmlFor="m-date" className={LABEL}>Date</label>
          <Input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-[150px]" />
        </div>
        <div className="min-w-[200px]">
          <label htmlFor="m-kind" className={LABEL}>What happened</label>
          <Select
            id="m-kind"
            className="h-9"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as MoneyMovementCreateKind
              setKind(next)
              setError(null)
              if (next === 'salary') pickStaff(staffId, next)
            }}
          >
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>{k.label}</option>
            ))}
          </Select>
        </div>
        {chosen?.isStaff ? (
          <div className="min-w-[170px]">
            <label htmlFor="m-staff" className={LABEL}>Staff member</label>
            <Select id="m-staff" className="h-9" value={staffId} onChange={(e) => pickStaff(e.target.value)}>
              <option value="">Select…</option>
              {staff.filter((s) => s.is_active || Number(s.advance_balance)).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </div>
        ) : null}
        {chosen?.holding ? (
          <div className="min-w-[180px]">
            <label htmlFor="m-holding" className={LABEL}>{HOLDING_NAME[chosen.holding]}</label>
            <Select id="m-holding" className="h-9" value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
              <option value="">Select…</option>
              {holdings.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </Select>
          </div>
        ) : null}
        <div>
          <label htmlFor="m-amount" className={LABEL}>{kind === 'salary' ? 'Full salary ₹' : 'Amount ₹'}</label>
          <Input id="m-amount" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className="num h-9 w-[130px] text-right" />
        </div>
        {kind === 'loan_paid' ? (
          <div>
            <label htmlFor="m-interest" className={LABEL}>Interest inside it ₹</label>
            <Input id="m-interest" type="number" min={0} value={interest} onChange={(e) => setInterest(e.target.value)} className="num h-9 w-[130px] text-right" />
          </div>
        ) : null}
        {kind === 'salary' && Number(person?.advance_balance ?? 0) > 0 ? (
          <div>
            <label htmlFor="m-cut" className={LABEL}>Cut for advance ₹</label>
            <Input id="m-cut" type="number" min={0} value={cut} onChange={(e) => setCut(e.target.value)} className="num h-9 w-[130px] text-right" />
          </div>
        ) : null}
        <div>
          <label htmlFor="m-method" className={LABEL}>Method</label>
          <Select id="m-method" className="h-9 w-[120px]" value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'digital')}>
            <option value="cash">Cash</option>
            <option value="digital">Digital</option>
          </Select>
        </div>
        {method === 'digital' && kind !== 'opening_cash' ? (
          <div className="min-w-[180px]">
            <label htmlFor="m-account" className={LABEL}>{chosen?.isIn ? 'Received in' : 'Paid from'}</label>
            <PaidFromSelect id="m-account" className="h-9" paidFrom={paidFrom} onPick={setPicked} />
          </div>
        ) : null}
        <div className="min-w-[160px] flex-1">
          <label htmlFor="m-note" className={LABEL}>Note (optional)</label>
          <Input id="m-note" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} className="h-9" />
        </div>
        <Button variant="primary" className="h-9" onClick={save} disabled={create.isPending}>
          <Plus size={16} />
          Save
        </Button>
      </div>
      {chosen?.holding && !holdings.length ? (
        <p className="px-[18px] pb-[18px] text-[12.5px] text-muted">
          Add it first on the{' '}
          <Link to="/holdings" className="font-semibold text-navy hover:text-orange">Vehicles &amp; Loans</Link> page.
        </p>
      ) : null}
      {person && chosen?.isStaff ? (
        <p className="px-[18px] pb-[18px] text-[12.5px] text-muted">
          {person.name} owes <Money value={Number(person.advance_balance)} exact className="font-semibold text-ink" /> of advances.
          {kind === 'salary' && Number(amount) > 0 ? (
            <> You pay <Money value={Number(amount) - advanceCut} exact className="font-semibold text-ink" /> now.</>
          ) : null}
        </p>
      ) : null}
      {error ? (
        <div role="alert" className="mx-[18px] mb-[18px] rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div>
      ) : null}
    </Card>
  )
}
