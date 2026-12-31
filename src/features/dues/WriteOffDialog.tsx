import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useWriteOffDueV1DuesWriteOffPost } from '@/api/generated/dues/dues'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Field } from '@/features/corrections/shared'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'

interface WriteOffDialogProps {
  partyKind: 'customer' | 'delivery'
  partyId: string
  name: string
  owes: number
  onClose: () => void
}

/** The due stops being owed and becomes a loss (a bad debt). Owner only. */
export function WriteOffDialog({ partyKind, partyId, name, owes, onClose }: WriteOffDialogProps) {
  const queryClient = useQueryClient()
  const save = useWriteOffDueV1DuesWriteOffPost()
  const [amount, setAmount] = useState(String(owes))
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setError(null)
    try {
      const data = { party_kind: partyKind, party_id: partyId, amount: Number(amount), entry_date: date, note: note.trim() }
      const res = await save.mutateAsync({ data })
      if (res.status !== 204) return setError(detailOf(res.data, 'Could not save it.'))
    } catch {
      return setError(NO_ANSWER)
    }
    await queryClient.invalidateQueries()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={`Bad debt · ${name}`}>
      <div className="flex flex-col gap-3.5">
        <p className="text-[13px] text-muted">
          The amount leaves their account and is counted as a loss in your profit. No money comes in.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount ₹">
            <Input type="number" min={0} step="0.01" aria-label="Amount" className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Date">
            <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Why it will never be paid *">
          <Input aria-label="Reason" maxLength={280} placeholder="e.g. shop closed, cannot be reached" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={confirm} disabled={save.isPending || !(Number(amount) > 0) || note.trim().length < 3}>
            {save.isPending ? 'Saving…' : 'Count it as a loss'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
