import { useState, type ReactNode } from 'react'
import { useListChequesV1ChequesGet } from '@/api/generated/cheques/cheques'
import type { ChequeOut } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { todayISO } from '@/lib/date'
import { ChequeForm } from './ChequeForm'
import { StepDialog } from './StepDialog'
import { day, isOpen, nextSteps, statusText, type Step } from './steps'

interface Doing {
  cheque: ChequeOut
  step: Step | 'undo'
}

const total = (list: ChequeOut[]) => list.reduce((sum, c) => sum + Number(c.amount), 0)

/** Cheques received and given, and where each one stands. */
export function ChequesPage() {
  const [start, setStart] = useState(`${todayISO().slice(0, 8)}01`)
  const [end, setEnd] = useState(todayISO())
  const [doing, setDoing] = useState<Doing | null>(null)
  const query = useListChequesV1ChequesGet({ start, end })
  const all = query.data?.status === 200 ? query.data.data : []
  const received = all.filter((c) => isOpen(c) && c.direction === 'received')
  const given = all.filter((c) => isOpen(c) && c.direction === 'given')
  const settled = all.filter((c) => !isOpen(c))

  return (
    <AppShell title="Cheques" subtitle="Received and given, until each one clears">
      <ChequeForm />
      <Cheques title="Received, not cleared" none="No received cheques are waiting." list={received} isLoading={query.isLoading} onStep={setDoing} />
      <Cheques title="Given, not cleared" none="No cheques you gave are waiting." list={given} isLoading={query.isLoading} onStep={setDoing} />
      <Cheques
        title="Finished"
        none="Nothing cleared, bounced or was cancelled in this period."
        list={settled}
        isLoading={query.isLoading}
        onStep={setDoing}
        right={
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <Input type="date" aria-label="From" className="h-8 w-[140px]" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
            to
            <Input type="date" aria-label="To" className="h-8 w-[140px]" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />
          </div>
        }
      />
      {doing ? <StepDialog cheque={doing.cheque} step={doing.step} onClose={() => setDoing(null)} /> : null}
    </AppShell>
  )
}

interface ChequesProps {
  title: string
  none: string
  list: ChequeOut[]
  isLoading: boolean
  onStep: (doing: Doing) => void
  right?: ReactNode
}

function Cheques({ title, none, list, isLoading, onStep, right }: ChequesProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={title}
        className="flex-wrap gap-2 pb-3"
        right={right ?? (list.length ? <Money value={total(list)} exact className="text-[14px] font-bold text-ink" /> : null)}
      />
      {list.length === 0 ? (
        <p className="px-[18px] pb-6 text-[13px] text-muted">{isLoading ? 'Loading…' : none}</p>
      ) : (
        <DataTable
          columns={[
            { key: 'date', header: 'Cheque date', render: (c) => <span className="num whitespace-nowrap">{day(c.cheque_date)}</span> },
            { key: 'number', header: 'Number', render: (c) => <span className="num">{c.cheque_no}</span> },
            { key: 'party', header: 'Name', render: (c) => <Party cheque={c} /> },
            { key: 'status', header: 'Status', render: (c) => <Status cheque={c} /> },
            { key: 'amount', header: 'Amount ₹', numeric: true, render: (c) => <Money value={Number(c.amount)} exact bare /> },
            {
              key: 'steps',
              header: '',
              render: (c) => (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {nextSteps(c).map((s) => (
                    <Button key={s.status} variant="ghost" className="h-8 whitespace-nowrap px-2.5 text-[12.5px]" onClick={() => onStep({ cheque: c, step: s })}>
                      {s.label}
                    </Button>
                  ))}
                  {c.status === 'pending' ? null : (
                    <Button variant="ghost" className="h-8 px-2.5 text-[12.5px] text-muted" onClick={() => onStep({ cheque: c, step: 'undo' })}>
                      Undo
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
          data={list}
          getRowKey={(c) => c.id}
        />
      )}
    </Card>
  )
}

function Party({ cheque: c }: { cheque: ChequeOut }) {
  const bank = c.direction === 'received' ? c.drawn_on : c.bank_account_name
  return (
    <div>
      <div className="text-ink">{c.party_name}</div>
      <div className="text-[11.5px] text-muted">
        {c.direction === 'received' ? 'Received' : 'Given'} · {bank}
        {c.note ? ` · ${c.note}` : ''}
      </div>
    </div>
  )
}

function Status({ cheque: c }: { cheque: ChequeOut }) {
  const today = todayISO()
  const isLate = c.status === 'pending' && today > c.valid_until
  const isWaiting = isOpen(c) && !isLate // money not in or out yet: neither good nor bad
  return (
    <div>
      <StatusPill size="sm" variant={c.status === 'cleared' ? 'ok' : 'warn'} className={isWaiting ? 'bg-line text-muted' : undefined}>{isLate ? 'Out of date' : statusText(c)}</StatusPill>
      <div className="num mt-1 text-[11.5px] text-muted">
        {c.settled_on ? day(c.settled_on) : c.cheque_date > today ? `Bank takes it from ${day(c.cheque_date)}` : `Good until ${day(c.valid_until)}`}
        {c.reason ? ` · ${c.reason}` : ''}
      </div>
    </div>
  )
}
