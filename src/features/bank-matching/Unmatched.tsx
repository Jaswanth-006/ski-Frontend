import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useMatchByHandV1BankMatchingAccountIdMatchesPost } from '@/api/generated/bank-matching/bank-matching'
import type { AccountDetailOut, BankLineOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { RecordDialog } from './RecordDialog'

const day = (iso: string) => iso.split('-').reverse().join('-')
/** Whole paise, so that sums of many amounts compare exactly. */
const paise = (rows: { amount: string }[]) => rows.reduce((t, r) => t + Math.round(Number(r.amount) * 100), 0)
const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])

/** What is on one side only, with ticks to match by hand. */
export function Unmatched({ detail }: { detail: AccountDetailOut }) {
  const queryClient = useQueryClient()
  const [lineIds, setLineIds] = useState<string[]>([])
  const [entryIds, setEntryIds] = useState<string[]>([])
  const [recording, setRecording] = useState<BankLineOut | null>(null)
  const [error, setError] = useState<string | null>(null)
  const match = useMatchByHandV1BankMatchingAccountIdMatchesPost()

  // Ticks on rows that were matched meanwhile no longer count.
  const lines = detail.lines.filter((x) => lineIds.includes(x.id))
  const entries = detail.entries.filter((x) => entryIds.includes(x.id))
  const difference = paise(lines) - paise(entries)
  const ticked = lines.length + entries.length

  const save = async () => {
    setError(null)
    try {
      const res = await match.mutateAsync({
        accountId: detail.account.account_id,
        data: { line_ids: lines.map((x) => x.id), entry_ids: entries.map((x) => x.id) },
      })
      if (res.status !== 204) return setError(detailOf(res.data, 'Could not match them.'))
    } catch {
      return setError(NO_ANSWER)
    }
    setLineIds([])
    setEntryIds([])
    await queryClient.invalidateQueries()
  }

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <Side title="In the bank, not in the app" hint="Enter these: charges, interest, or a payment someone forgot" empty="Nothing. Every bank entry is in the app.">
          {detail.lines.map((x) => (
            <Item key={x.id} label={x.description} sub={[day(x.date), x.reference].filter(Boolean).join(' · ')} amount={x.amount} isTicked={lineIds.includes(x.id)} onTick={() => setLineIds(toggled(lineIds, x.id))}>
              <Button variant="ghost" className="h-8 px-2.5 text-[12.5px]" onClick={() => setRecording(x)}>
                Enter it
              </Button>
            </Item>
          ))}
        </Side>
        <Side title="In the app, not in the bank" hint="Late ones should have reached the bank already: ask who made them" empty="Nothing. The bank has everything the app has.">
          {detail.entries.map((x) => (
            <Item key={x.id} label={x.description} sub={day(x.date)} amount={x.amount} isTicked={entryIds.includes(x.id)} onTick={() => setEntryIds(toggled(entryIds, x.id))}>
              <StatusPill variant={x.is_late ? 'warn' : 'ok'} size="sm">{x.is_late ? 'Late' : 'Waiting'}</StatusPill>
            </Item>
          ))}
        </Side>
      </div>
      {ticked ? (
        <Card className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 p-[14px]">
          <p className="text-[13px] text-ink">
            {ticked} ticked.{' '}
            {difference ? (
              <>The two sides differ by <Money value={Math.abs(difference) / 100} exact className="font-semibold" />.</>
            ) : (
              'The two sides are equal.'
            )}
          </p>
          {error ? <span role="alert" className="text-[12.5px] text-bad">{error}</span> : null}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => { setLineIds([]); setEntryIds([]); setError(null) }}>Clear</Button>
            <Button variant="primary" onClick={save} disabled={ticked < 2 || difference !== 0 || match.isPending}>
              These are the same money
            </Button>
          </div>
        </Card>
      ) : null}
      {recording ? <RecordDialog accountId={detail.account.account_id} line={recording} onClose={() => setRecording(null)} /> : null}
    </>
  )
}

function Side({ title, hint, empty, children }: { title: string; hint: string; empty: string; children: ReactNode[] }) {
  return (
    <Card>
      <CardHeader title={title} hint={children.length ? hint : undefined} />
      {children.length ? (
        <ul className="max-h-[460px] overflow-y-auto px-[18px] pb-3 pt-1">{children}</ul>
      ) : (
        <p className="px-[18px] pb-5 pt-2 text-[13px] text-muted">{empty}</p>
      )}
    </Card>
  )
}

interface ItemProps {
  label: string
  sub: string
  amount: string
  isTicked: boolean
  onTick: () => void
  children: ReactNode
}

function Item({ label, sub, amount, isTicked, onTick, children }: ItemProps) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={isTicked} onChange={onTick} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-ink" title={label}>{label}</span>
          <span className="block text-[11.5px] text-muted">{sub}</span>
        </span>
      </label>
      <Money value={Number(amount)} exact className="font-display text-[13px] font-semibold text-ink" />
      {children}
    </li>
  )
}
