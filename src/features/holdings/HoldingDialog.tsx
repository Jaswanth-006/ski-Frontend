import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useBuyOnLoanV1HoldingsHoldingIdFinancedPost,
  useCloseHoldingV1HoldingsHoldingIdClosePost,
  useDeleteHoldingMoveV1HoldingMovesMoveIdDeletePost,
  useGetHoldingV1HoldingsHoldingIdGet,
  useUpdateHoldingV1HoldingsHoldingIdPut,
} from '@/api/generated/holdings/holdings'
import type { HoldingDetail, HoldingLine, HoldingOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { asResult, DeleteDialog, Field, type ApiResult } from '@/features/corrections/shared'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { formatDay, todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'

const MONEY: Record<HoldingOut['kind'], { kind: string; label: string }[]> = {
  asset: [{ kind: 'asset_buy', label: 'Paid for it' }, { kind: 'asset_sold', label: 'Sold it' }],
  loan: [{ kind: 'loan_paid', label: 'Paid an instalment' }, { kind: 'loan_in', label: 'Got more loan' }],
  deposit: [{ kind: 'deposit_given', label: 'Gave more' }, { kind: 'deposit_back', label: 'Got it back' }],
}

/** One vehicle, loan or deposit: its history, and what can be done with it. */
export function HoldingDialog({ id, loans, onClose }: { id: string; loans: HoldingOut[]; onClose: () => void }) {
  const query = useGetHoldingV1HoldingsHoldingIdGet(id)
  const data = query.data?.status === 200 ? query.data.data : null
  const [deleting, setDeleting] = useState<HoldingLine | null>(null)
  const queryClient = useQueryClient()
  const remove = useDeleteHoldingMoveV1HoldingMovesMoveIdDeletePost()

  if (deleting) {
    return (
      <DeleteDialog
        open
        title="Delete this entry?"
        what={`${deleting.what} · ₹${Number(deleting.change)}.`}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(remove.mutateAsync({ moveId: deleting.id, data: { reason } }))
          await queryClient.invalidateQueries()
          return res
        }}
      />
    )
  }
  return (
    <Modal open onClose={onClose} title={data?.name ?? 'Loading…'}>
      {data ? (
        <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
          <History data={data} onDelete={setDeleting} />
          {data.closed_on ? null : <Actions data={data} loans={loans} />}
        </div>
      ) : (
        <p className="text-[13px] text-muted">{query.isLoading ? 'Loading…' : 'Could not load it.'}</p>
      )}
    </Modal>
  )
}

function History({ data, onDelete }: { data: HoldingDetail; onDelete: (line: HoldingLine) => void }) {
  if (!data.lines.length) return <p className="text-[13px] text-muted">Nothing entered for it yet.</p>
  return (
    <ul className="text-[13px]">
      {data.lines.map((line) => (
        <li key={line.id} className="flex items-start justify-between gap-3 border-b border-line py-2 last:border-0">
          <span>
            {line.what}
            <span className="block text-[11.5px] text-muted">
              {line.date ? formatDay(line.date) : 'Before this app'}
              {Number(line.interest) ? <> · interest <Money value={Number(line.interest)} exact /></> : null}
              {line.with_money || !line.date ? null : (
                <button type="button" className="ml-2 font-semibold text-bad" onClick={() => onDelete(line)}>Delete</button>
              )}
            </span>
          </span>
          <span className="text-right">
            <Money value={Number(line.change)} exact className="block font-semibold text-ink" />
            <span className="text-[11.5px] text-muted">leaves <Money value={Number(line.balance)} exact /></span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Actions({ data, loans }: { data: HoldingDetail; loans: HoldingOut[] }) {
  const queryClient = useQueryClient()
  const saveKey = useSaveKey()
  const update = useUpdateHoldingV1HoldingsHoldingIdPut()
  const finance = useBuyOnLoanV1HoldingsHoldingIdFinancedPost({ request: saveKey.request })
  const close = useCloseHoldingV1HoldingsHoldingIdClosePost()
  const [name, setName] = useState(data.name)
  const [rate, setRate] = useState(data.depreciation_rate == null ? '' : String(Number(data.depreciation_rate)))
  const [loanId, setLoanId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState<string | null>(null)
  const isAsset = data.kind === 'asset'

  const run = async (call: Promise<ApiResult>) => {
    setError(null)
    try {
      const res = await call
      if (res.status >= 300) return setError(detailOf(res.data, 'Could not save it.'))
    } catch {
      return setError(NO_ANSWER)
    }
    saveKey.renew()
    setAmount('')
    await queryClient.invalidateQueries()
  }

  return (
    <>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {MONEY[data.kind].map((m) => (
          <Link key={m.kind} to={`/owner-money?kind=${m.kind}&holding=${data.id}`} className="font-semibold text-navy hover:text-orange">{m.label}</Link>
        ))}
      </div>
      <div className="grid grid-cols-2 items-end gap-3 border-t border-line pt-3">
        <Field label="Name">
          <Input aria-label="Change name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {isAsset ? (
          <Field label="Loses a year %">
            <Input type="number" min={0} max={100} step="0.01" aria-label="Change yearly rate" className="num text-right" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
        ) : null}
        <Button
          variant="ghost"
          disabled={update.isPending || !name.trim()}
          onClick={() => run(asResult(update.mutateAsync({ holdingId: data.id, data: { name: name.trim(), depreciation_rate: isAsset && rate !== '' ? Number(rate) : null } })))}
        >
          Save changes
        </Button>
      </div>
      {isAsset ? (
        <div className="grid grid-cols-2 items-end gap-3 border-t border-line pt-3">
          <Field label="Date">
            <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button variant="ghost" disabled={close.isPending} onClick={() => run(asResult(close.mutateAsync({ holdingId: data.id, data: { entry_date: date } })))}>
            Sold or gone: close it
          </Button>
          {loans.length ? (
            <>
              <Field label="Loan paid the seller">
                <Select aria-label="Loan" value={loanId} onChange={(e) => setLoanId(e.target.value)}>
                  <option value="">Select…</option>
                  {loans.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              </Field>
              <Field label="Amount ₹">
                <Input type="number" min={0} aria-label="Loan amount" className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Button
                variant="ghost"
                disabled={finance.isPending || !loanId || !(Number(amount) > 0)}
                onClick={() => run(asResult(finance.mutateAsync({ holdingId: data.id, data: { loan_id: loanId, entry_date: date, amount: Number(amount) } })))}
              >
                Bought on loan
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
    </>
  )
}
