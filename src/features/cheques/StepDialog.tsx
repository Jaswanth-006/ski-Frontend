import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useMoveChequeV1ChequesChequeIdMovePost, useUndoChequeV1ChequesChequeIdUndoPost } from '@/api/generated/cheques/cheques'
import type { ChequeOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { BankAccountSelect } from './BankAccountSelect'
import type { Step } from './steps'

const LABEL = 'mb-1.5 block text-[12.5px] font-medium text-ink'

function meaning(cheque: ChequeOut, step: Step | 'undo'): string {
  if (step === 'undo') return 'Puts the cheque back one step. Any money entry that step made is taken out again.'
  if (step.status === 'cleared') {
    return cheque.direction === 'received'
      ? 'The amount is added to the bank account and taken off what they owe.'
      : 'The amount is taken out of the bank account.'
  }
  if (step.status === 'bounced' && cheque.status === 'cleared')
    return 'The money it moved in the bank is taken back, and the amount is owed again. Enter the bank’s bounce charge under Expenses.'
  if (step.status === 'bounced') return 'No money moves, so the amount is still owed. Enter the bank’s bounce charge under Expenses.'
  if (step.status === 'deposited') return 'It is not money yet. Mark it cleared when it shows on the bank statement.'
  return 'The cheque is closed and no money moves.'
}

/** One step in a cheque's life, or taking the last one back. */
export function StepDialog({ cheque, step, onClose }: { cheque: ChequeOut; step: Step | 'undo'; onClose: () => void }) {
  const queryClient = useQueryClient()
  const move = useMoveChequeV1ChequesChequeIdMovePost()
  const undo = useUndoChequeV1ChequesChequeIdUndoPost()
  const [on, setOn] = useState(todayISO())
  const [account, setAccount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const isUndo = step === 'undo'
  const needsReason = isUndo || step.status === 'bounced' || step.status === 'cancelled'
  const needsAccount = !isUndo && step.status === 'deposited'
  const isReady = (!needsReason || reason.trim().length >= 3) && (!needsAccount || !!account)

  const send = () =>
    isUndo
      ? undo.mutateAsync({ chequeId: cheque.id, data: { reason: reason.trim() } })
      : move.mutateAsync({
          chequeId: cheque.id,
          data: { status: step.status, on, bank_account_id: account || undefined, reason: reason.trim() || undefined },
        })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const res = await send()
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not save this.'))
    } catch {
      return setError(NO_ANSWER)
    }
    await queryClient.invalidateQueries()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={`${isUndo ? 'Undo the last step' : step.label}: cheque ${cheque.cheque_no}`}>
      <form onSubmit={save} className="flex flex-col gap-3.5">
        <p className="text-[13px] text-ink">
          {cheque.party_name}, <Money value={Number(cheque.amount)} exact className="font-semibold" />
        </p>
        <p className="text-[13px] text-muted">{meaning(cheque, step)}</p>
        {isUndo ? null : (
          <div>
            <label htmlFor="s-on" className={LABEL}>Date it happened</label>
            <Input id="s-on" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
          </div>
        )}
        {needsAccount ? (
          <div>
            <label htmlFor="s-account" className={LABEL}>Put into</label>
            <BankAccountSelect id="s-account" value={account} onChange={setAccount} />
          </div>
        ) : null}
        {needsReason ? (
          <div>
            <label htmlFor="s-reason" className={LABEL}>Reason</label>
            <Input id="s-reason" maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        ) : null}
        {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Not now</Button>
          <Button type="submit" disabled={!isReady || move.isPending || undo.isPending}>
            {move.isPending || undo.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
