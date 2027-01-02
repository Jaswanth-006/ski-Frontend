import { useState, type FormEvent } from 'react'
import { useCloseDayV1DaySheetOnDateClosePost } from '@/api/generated/day-sheet/day-sheet'
import type { DaySheetOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf } from '@/lib/apiError'
import { cn } from '@/lib/cn'

const paise = (n: number) => Math.round(n * 100) / 100

function Difference({ value }: { value: number }) {
  if (value === 0) return <span className="font-bold text-ok">Matches</span>
  return (
    <span className="font-bold text-bad">
      <Money value={Math.abs(value)} exact /> {value < 0 ? 'missing' : 'extra'}
    </span>
  )
}

interface CloseDayDialogProps {
  sheet: DaySheetOut
  onClose: () => void
  onDone: () => Promise<unknown>
}

/** Count the notes, compare with what the entries say should be there, then lock the day. */
export function CloseDayDialog({ sheet, onClose, onDone }: CloseDayDialogProps) {
  const close = useCloseDayV1DaySheetOnDateClosePost()
  const [counted, setCounted] = useState(sheet.counted_cash == null ? '' : String(Number(sheet.counted_cash)))
  const [note, setNote] = useState(sheet.cash_note ?? '')
  const [error, setError] = useState<string | null>(null)
  // Hidden from the office until the notes are counted, so nobody types what the app shows.
  const expected = sheet.expected_cash == null ? null : Number(sheet.expected_cash)
  const isCounted = counted.trim() !== ''
  const difference = isCounted && expected !== null ? paise(Number(counted) - expected) : null

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const res = await close.mutateAsync({
        onDate: sheet.business_date,
        data: isCounted ? { counted_cash: Number(counted), note: (difference !== 0 && note.trim()) || null } : {},
      })
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not close the day.'))
      await onDone()
      onClose()
    } catch {
      setError('Could not reach the server. Try again.')
    }
  }

  return (
    <Modal open onClose={onClose} title="Close the day">
      <form onSubmit={save} className="flex flex-col gap-4">
        {expected === null ? (
          <p className="text-[13px] text-muted">Count the notes in the box. After you close, the sheet shows if any are missing.</p>
        ) : (
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-muted">Cash that should be in the box</span>
            <Money value={expected} exact className="font-display text-[18px] font-bold text-ink" />
          </div>
        )}
        <div>
          <label htmlFor="counted-cash" className="mb-1.5 block text-[13px] font-medium text-ink">
            Cash you counted
          </label>
          <Input
            id="counted-cash"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            className="num text-right"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
          />
        </div>
        {difference !== null ? (
          <div className="flex items-center justify-between text-[13px]" role="status">
            <span className="text-muted">Difference</span>
            <Difference value={difference} />
          </div>
        ) : isCounted ? null : (
          <p className="text-[12px] text-muted">
            Without a count, missing cash can&apos;t be noticed. You can still close the day.
          </p>
        )}
        {isCounted && difference !== 0 ? (
          <div>
            <label htmlFor="cash-note" className="mb-1.5 block text-[13px] font-medium text-ink">
              What happened, if you know
            </label>
            <Input id="cash-note" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
            <p className="mt-1.5 text-[12px] text-muted">
              An alert stays open until the entries match the cash.
            </p>
          </div>
        ) : null}
        {error ? (
          <div className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad" role="alert">
            {error}
          </div>
        ) : null}
        <Button type="submit" disabled={close.isPending || Number(counted) < 0}>
          {close.isPending ? 'Closing…' : isCounted ? 'Close day' : 'Close without counting'}
        </Button>
      </form>
    </Modal>
  )
}

/** On a closed day: what was counted against what the entries say now. */
export function CashCount({ sheet }: { sheet: DaySheetOut }) {
  const expected = Number(sheet.expected_cash ?? 0)
  const counted = sheet.counted_cash == null ? null : Number(sheet.counted_cash)
  const difference = counted === null ? 0 : paise(counted - expected)
  return (
    <Card className={cn('px-[18px] py-3.5', difference !== 0 && 'border-bad/40')}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-1.5 text-[13px]">
        <span className="text-muted">
          Should be in the box <Money value={expected} exact className="font-semibold text-ink" />
        </span>
        {counted === null ? (
          <span className="text-warn">The cash was not counted when this day was closed.</span>
        ) : (
          <>
            <span className="text-muted">
              Counted <Money value={counted} exact className="font-semibold text-ink" />
            </span>
            <Difference value={difference} />
          </>
        )}
        {sheet.cash_note ? <span className="text-muted">Note: {sheet.cash_note}</span> : null}
      </div>
    </Card>
  )
}
