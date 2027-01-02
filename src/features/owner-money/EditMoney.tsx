import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useEditMoneyMovementV1MoneyMovementsMovementIdPut } from '@/api/generated/money/money'
import type { MoneyMovementCreateKind, MoneyMovementOut, StaffOut } from '@/api/generated/model'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { asResult, EditDialog, Field } from '@/features/corrections/shared'
import { PaidFromSelect, pickedFor, usePaidFrom } from '@/features/expenses/PaidFromSelect'
import { HOLDING_NAME, KINDS, kindOf } from './kinds'
import { useHoldings } from './useHoldings'

/** Correct a saved entry. Only kinds of the same sort are offered: staff stays with staff, a loan with loans. */
export function EditMoney({ entry, staff, onClose }: { entry: MoneyMovementOut; staff: StaffOut[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const edit = useEditMoneyMovementV1MoneyMovementsMovementIdPut()
  const [date, setDate] = useState(entry.business_date)
  const [kind, setKind] = useState(entry.kind as MoneyMovementCreateKind)
  const [staffId, setStaffId] = useState(entry.staff_id ?? '')
  const [amount, setAmount] = useState(String(Number(entry.amount)))
  const [cut, setCut] = useState(String(Number(entry.advance_cut)))
  const [method, setMethod] = useState(entry.method as 'cash' | 'digital')
  const [picked, setPicked] = useState<string | null>(pickedFor(entry))
  const [note, setNote] = useState(entry.note ?? '')
  const paidFrom = usePaidFrom(method, picked)
  const isStaff = !!kindOf(entry.kind)?.isStaff
  const holdingKind = kindOf(entry.kind)?.holding
  const holdings = useHoldings(holdingKind)
  const [holdingId, setHoldingId] = useState(entry.holding_id ?? '')
  const [interest, setInterest] = useState(String(Number(entry.interest)))

  const save = async (reason: string) => {
    const res = await asResult(
      edit.mutateAsync({
        movementId: entry.id,
        data: {
          business_date: date,
          kind,
          amount: Number(amount),
          advance_cut: kind === 'salary' ? Number(cut) : 0,
          method,
          bank_account_id: kind === 'opening_cash' ? undefined : (paidFrom.accountId ?? undefined),
          staff_id: isStaff ? staffId : undefined,
          holding_id: holdingKind ? holdingId : undefined,
          interest: kind === 'loan_paid' ? Number(interest) : undefined,
          note: note || undefined,
          reason,
        },
      }),
    )
    await queryClient.invalidateQueries()
    return res
  }

  return (
    <EditDialog open title="Correct this entry" onClose={onClose} onSave={save}>
      <Field label="Date">
        <Input type="date" aria-label="Correct date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="What happened">
        <Select aria-label="Correct kind" value={kind} onChange={(e) => setKind(e.target.value as MoneyMovementCreateKind)}>
          {KINDS.filter((k) => !!k.isStaff === isStaff && k.holding === holdingKind).map((k) => (
            <option key={k.key} value={k.key}>{k.label}</option>
          ))}
        </Select>
      </Field>
      {isStaff ? (
        <Field label="Staff member">
          <Select aria-label="Correct staff member" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
        </Field>
      ) : null}
      {holdingKind ? (
        <Field label={HOLDING_NAME[holdingKind]}>
          <Select aria-label="Correct name" value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
            {holdings.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </Select>
        </Field>
      ) : null}
      {kind === 'loan_paid' ? (
        <Field label="Interest inside it ₹">
          <Input type="number" min={0} aria-label="Correct interest" className="num" value={interest} onChange={(e) => setInterest(e.target.value)} />
        </Field>
      ) : null}
      <Field label={kind === 'salary' ? 'Full salary ₹' : 'Amount ₹'}>
        <Input type="number" min={0} aria-label="Correct amount" className="num" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      {kind === 'salary' ? (
        <Field label="Cut for advance ₹">
          <Input type="number" min={0} aria-label="Correct advance cut" className="num" value={cut} onChange={(e) => setCut(e.target.value)} />
        </Field>
      ) : null}
      <Field label="Method">
        <Select aria-label="Correct method" value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'digital')}>
          <option value="cash">Cash</option>
          <option value="digital">Digital</option>
        </Select>
      </Field>
      {method === 'digital' && kind !== 'opening_cash' ? (
        <Field label={kindOf(kind)?.isIn ? 'Received in' : 'Paid from'}>
          <PaidFromSelect paidFrom={paidFrom} onPick={setPicked} />
        </Field>
      ) : null}
      <Field label="Note">
        <Input aria-label="Correct note" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </EditDialog>
  )
}
