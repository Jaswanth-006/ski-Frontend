import { useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useListAccessoriesV1AccessoriesGet } from '@/api/generated/accessories/accessories'
import { useListVendorsV1VendorsGet } from '@/api/generated/banking/banking'
import { useListCylinderTypesV1CylinderTypesGet } from '@/api/generated/catalog/catalog'
import { useListCustomersV1CustomersGet } from '@/api/generated/customers/customers'
import type { ReturnInPartyKind } from '@/api/generated/model'
import { useCreateReturnV1ReturnsPost } from '@/api/generated/returns/returns'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Field } from '@/features/corrections/shared'
import { PaidFromSelect, usePaidFrom } from '@/features/expenses/PaidFromSelect'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'
import { EMPTY_LINE, lineProblem, toLineIn, type DraftLine } from './draft'

/** One credit note (customer) or debit note (supplier): stock, dues, GST and profit follow it. */
export function ReturnForm() {
  const queryClient = useQueryClient()
  const saveKey = useSaveKey()
  const create = useCreateReturnV1ReturnsPost({ request: saveKey.request })
  const [partyKind, setPartyKind] = useState<ReturnInPartyKind>('customer')
  const [partyId, setPartyId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [noteNo, setNoteNo] = useState('')
  const [billNo, setBillNo] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([EMPTY_LINE])
  const [refund, setRefund] = useState<'due' | 'cash' | 'digital'>('due')
  const [picked, setPicked] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const isCustomer = partyKind === 'customer'
  const paidFrom = usePaidFrom(refund, picked)
  const customers = useListCustomersV1CustomersGet({ active_only: true })
  const vendors = useListVendorsV1VendorsGet({ active: 'true' })
  const cylinders = useListCylinderTypesV1CylinderTypesGet()
  const accessories = useListAccessoriesV1AccessoriesGet()
  const parties = (isCustomer ? customers : vendors).data
  const total = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0)

  const items = [
    ...(cylinders.data?.status === 200 ? cylinders.data.data : []).map((c) => ({ value: `cylinder:${c.id}`, label: c.label })),
    ...(!isCustomer && accessories.data?.status === 200 ? accessories.data.data : []).map((a) => ({ value: `accessory:${a.id}`, label: a.name })),
  ]
  const change = (i: number, part: Partial<DraftLine>) => setLines((all) => all.map((line, j) => (j === i ? { ...line, ...part } : line)))

  const switchTo = (kind: ReturnInPartyKind) => {
    setPartyKind(kind)
    setPartyId('')
    setLines([EMPTY_LINE])
    setMessage(null)
  }

  const save = async () => {
    const problem = !partyId ? 'Pick who it is.' : !noteNo.trim() ? 'Enter the note number.' : lines.map(lineProblem).find(Boolean)
    if (problem) return setMessage({ ok: false, text: problem })
    setMessage(null)
    try {
      const res = await create.mutateAsync({
        data: {
          party_kind: partyKind,
          party_id: partyId,
          business_date: date,
          note_no: noteNo.trim(),
          bill_no: billNo.trim() || null,
          lines: lines.map((line) => toLineIn(line, isCustomer)),
          refund_method: isCustomer && refund !== 'due' ? refund : null,
          bank_account_id: isCustomer ? paidFrom.accountId : null,
          note: note.trim() || null,
        },
      })
      if (res.status !== 201) return setMessage({ ok: false, text: detailOf(res.data, 'Could not save the return.') })
    } catch {
      return setMessage({ ok: false, text: NO_ANSWER })
    }
    saveKey.renew()
    setNoteNo('')
    setBillNo('')
    setNote('')
    setLines([EMPTY_LINE])
    setMessage({ ok: true, text: 'Saved. Stock, dues, GST and profit are changed.' })
    await queryClient.invalidateQueries()
  }

  return (
    <Card>
      <CardHeader title="Enter a return" hint="Full cylinders only. Empties are counted in Sales Entry and Purchase." />
      <div className="flex flex-col gap-4 p-[18px]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Field label="What happened">
            <Select aria-label="What happened" value={partyKind} onChange={(e) => switchTo(e.target.value as ReturnInPartyKind)}>
              <option value="customer">A customer brought goods back</option>
              <option value="vendor">We sent goods back to a supplier</option>
            </Select>
          </Field>
          <Field label={isCustomer ? 'Customer' : 'Supplier'}>
            <Select aria-label={isCustomer ? 'Customer' : 'Supplier'} value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              <option value="">Select…</option>
              {(parties?.status === 200 ? parties.data : []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={isCustomer ? 'Credit note no.' : 'Debit note no.'}>
            <Input aria-label="Note number" maxLength={50} value={noteNo} onChange={(e) => setNoteNo(e.target.value)} />
          </Field>
          <Field label="On which bill (if known)">
            <Input aria-label="Bill number" maxLength={50} value={billNo} onChange={(e) => setBillNo(e.target.value)} />
          </Field>
        </div>
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-3 border-t border-line pt-3 sm:grid-cols-[minmax(0,2fr)_90px_130px_130px_36px]">
            <Field label="Item">
              <Select aria-label={`Item ${i + 1}`} value={line.item} onChange={(e) => change(i, { item: e.target.value })}>
                <option value="">Select…</option>
                {items.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
              </Select>
            </Field>
            <Field label="How many">
              <Input type="number" min={1} aria-label={`Quantity ${i + 1}`} className="num text-right" value={line.qty} onChange={(e) => change(i, { qty: e.target.value })} />
            </Field>
            <Field label="Amount with GST ₹">
              <Input type="number" min={0} aria-label={`Amount ${i + 1}`} className="num text-right" value={line.amount} onChange={(e) => change(i, { amount: e.target.value })} />
            </Field>
            {isCustomer ? (
              <Field label="Empties given back">
                <Input type="number" min={0} aria-label={`Empties given ${i + 1}`} placeholder="0" className="num text-right" value={line.empties} onChange={(e) => change(i, { empties: e.target.value })} />
              </Field>
            ) : (
              <Field label="GST in it ₹">
                <Input type="number" min={0} aria-label={`GST ${i + 1}`} placeholder="0" className="num text-right" value={line.gst} onChange={(e) => change(i, { gst: e.target.value })} />
              </Field>
            )}
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Remove item ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((all) => all.filter((_, j) => j !== i))}>
              <X size={15} />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <Button variant="ghost" onClick={() => setLines((all) => [...all, EMPTY_LINE])}><Plus size={15} /> Another item</Button>
          {isCustomer ? (
            <Field label="The money">
              <Select aria-label="The money" value={refund} onChange={(e) => setRefund(e.target.value as typeof refund)}>
                <option value="due">Take it off what they owe</option>
                <option value="cash">Paid back in cash</option>
                <option value="digital">Paid back by UPI or bank</option>
              </Select>
            </Field>
          ) : null}
          {isCustomer && refund === 'digital' ? (
            <Field label="Paid from"><PaidFromSelect paidFrom={paidFrom} onPick={setPicked} /></Field>
          ) : null}
          <div className="min-w-[180px] flex-1">
            <Field label="Note"><Input aria-label="Note" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <Button variant="primary" onClick={save} disabled={create.isPending}>
            {create.isPending ? 'Saving…' : <>Save · <Money value={total} exact /></>}
          </Button>
        </div>
        {message ? (
          <div role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-[12.5px] font-medium text-ok' : 'rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad'}>
            {message.text}
          </div>
        ) : null}
      </div>
    </Card>
  )
}
