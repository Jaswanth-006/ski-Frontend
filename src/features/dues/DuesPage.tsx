import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useGetDuesV1DuesGet } from '@/api/generated/dues/dues'
import type { DueRow } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatDay, todayISO } from '@/lib/date'
import { downloadCsv } from '@/features/reports/csv'
import { EmptiesCard } from './EmptiesCard'
import { reminderLink } from './reminder'
import { Statement } from './Statement'

/** Who owes money and empties, how old it is, and each one's statement. */
export function DuesPage() {
  const [search] = useSearchParams()
  const [kind, id] = (search.get('party') ?? '').split(':')
  if (id && (kind === 'customer' || kind === 'delivery')) {
    return <Statement key={id} partyKind={kind} partyId={id} />
  }
  return <DuesList />
}

const AGES = [
  { key: 'days_0_30', header: '0-30 days ₹' },
  { key: 'days_31_60', header: '31-60 days ₹' },
  { key: 'days_61_90', header: '61-90 days ₹' },
  { key: 'over_90', header: 'Over 90 days ₹' },
] as const

const isOverLimit = (r: DueRow) => r.credit_limit != null && Number(r.balance) > Number(r.credit_limit)

const COLUMNS = (asOf: string): Column<DueRow>[] => [
  {
    key: 'name',
    header: 'Name',
    render: (r) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        <Link to={`/dues?party=${r.party_kind}:${r.party_id}`} className="font-medium text-navy hover:text-orange">
          {r.name}
        </Link>
        {isOverLimit(r) ? <StatusPill variant="warn" size="sm">Over limit</StatusPill> : null}
      </span>
    ),
  },
  { key: 'balance', header: 'Owes ₹', numeric: true, render: (r) => <Money value={Number(r.balance)} exact bare /> },
  ...AGES.map(({ key, header }) => ({
    key,
    header,
    numeric: true,
    render: (r: DueRow) =>
      Number(r[key]) ? <Money value={Number(r[key])} exact bare className={key === 'over_90' ? 'text-bad' : ''} /> : '—',
  })),
  { key: 'empties', header: 'Empties', numeric: true, render: (r) => r.empties || '—' },
  { key: 'paid', header: 'Last paid', render: (r) => <span className="num">{r.last_paid ? formatDay(r.last_paid) : '—'}</span> },
  {
    key: 'remind',
    header: '',
    render: (r) => {
      const link = reminderLink({ ...r, balance: Number(r.balance), asOf })
      return link ? (
        <a href={link} target="_blank" rel="noreferrer" className="whitespace-nowrap text-[12.5px] font-semibold text-navy hover:text-orange">
          Remind
        </a>
      ) : null
    },
  },
]

function DuesList() {
  const [asOf, setAsOf] = useState(todayISO())
  const query = useGetDuesV1DuesGet({ as_of: asOf })
  const dues = query.data?.status === 200 ? query.data.data : null
  const total = (key: (typeof AGES)[number]['key']) => (dues?.rows ?? []).reduce((sum, r) => sum + Number(r[key]), 0)

  const exportCsv = () => {
    if (!dues) return
    downloadCsv(
      `dues_${asOf}`,
      ['Name', 'Phone', 'Owes', '0-30 days', '31-60 days', '61-90 days', 'Over 90 days', 'Empties', 'Last paid'],
      dues.rows.map((r) => [
        r.name, r.phone ?? '', r.balance, ...AGES.map((a) => r[a.key]), r.empties, r.last_paid ? formatDay(r.last_paid) : '',
      ]),
    )
  }

  return (
    <AppShell title="Dues" subtitle="Money and empty cylinders still to come back">
      <Card className="overflow-hidden">
        <CardHeader
          title="Who owes"
          hint="What was paid settles the oldest bill first. Open a name for the full statement."
          className="flex-wrap gap-2 pb-3"
          right={
            <div className="flex flex-wrap items-center gap-2">
              <Input type="date" aria-label="As on" className="h-9 w-[150px]" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
              <Button variant="ghost" className="h-9" onClick={exportCsv} disabled={!dues?.rows.length}>Download</Button>
              <Link to="/balance" className="text-[12.5px] font-semibold text-navy hover:text-orange">Enter a payment</Link>
            </div>
          }
        />
        {!dues ? (
          <p className="px-[18px] pb-6 text-[13px] text-muted">{query.isLoading ? 'Loading…' : 'Could not load the dues.'}</p>
        ) : dues.rows.length === 0 ? (
          <p className="px-[18px] pb-6 text-[13px] text-muted">Nobody owes anything on this day.</p>
        ) : (
          <DataTable
            columns={COLUMNS(asOf)}
            data={dues.rows}
            getRowKey={(r) => r.party_id}
            footer={[
              'Total',
              <Money key="b" value={Number(dues.balance)} exact bare />,
              ...AGES.map((a) => <Money key={a.key} value={total(a.key)} exact bare />),
              dues.empties,
              '',
              '',
            ]}
          />
        )}
      </Card>
      <EmptiesCard />
    </AppShell>
  )
}
