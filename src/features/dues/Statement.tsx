import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGetStatementV1DuesPartyKindPartyIdGet } from '@/api/generated/dues/dues'
import type { DueStatementOut } from '@/api/generated/model'
import { useAuth } from '@/auth/useAuth'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { downloadCsv } from '@/features/reports/csv'
import { formatDay, todayISO, yearStart } from '@/lib/date'
import { reminderLink } from './reminder'
import { WriteOffDialog } from './WriteOffDialog'

type PartyKind = 'customer' | 'delivery'

/** One party's account: every bill, payment and empty, with what is left after each. */
export function Statement({ partyKind, partyId }: { partyKind: PartyKind; partyId: string }) {
  const { role } = useAuth()
  const [start, setStart] = useState(yearStart())
  const [end, setEnd] = useState(todayISO())
  const [isWritingOff, setIsWritingOff] = useState(false)
  const query = useGetStatementV1DuesPartyKindPartyIdGet(partyKind, partyId, { start, end })
  const data = query.data?.status === 200 ? query.data.data : null
  const link = data
    ? reminderLink({ name: data.name, phone: data.phone, balance: Number(data.closing), empties: data.closing_empties, asOf: end })
    : null

  return (
    <AppShell title={data?.name ?? 'Statement'} subtitle="Statement of account">
      <Card className="overflow-hidden">
        <CardHeader
          title={`Statement${data ? ` of ${data.name}` : ''}`}
          hint={`${formatDay(start)} to ${formatDay(end)}${data?.phone ? ` · ${data.phone}` : ''}`}
          className="flex-wrap gap-2 pb-3"
          right={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Input type="date" aria-label="From" className="h-9 w-[150px]" value={start} max={end} onChange={(e) => e.target.value && setStart(e.target.value)} />
              <Input type="date" aria-label="To" className="h-9 w-[150px]" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} />
              <Button variant="ghost" className="h-9" onClick={() => window.print()} disabled={!data}>Print</Button>
              <Button variant="ghost" className="h-9" onClick={() => data && exportCsv(data)} disabled={!data}>Download</Button>
            </div>
          }
        />
        {data ? (
          <Rows data={data} />
        ) : (
          <p className="px-[18px] pb-6 text-[13px] text-muted">{query.isLoading ? 'Loading…' : 'Could not load this statement.'}</p>
        )}
      </Card>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link to="/dues" className="mr-auto text-[13px] font-semibold text-navy hover:text-orange">Back to all dues</Link>
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-navy hover:text-orange">
            Remind on WhatsApp
          </a>
        ) : null}
        {role === 'super_admin' && data && Number(data.closing) > 0 ? (
          <Button variant="ghost" onClick={() => setIsWritingOff(true)}>Will never be paid</Button>
        ) : null}
      </div>
      {isWritingOff && data ? (
        <WriteOffDialog partyKind={partyKind} partyId={partyId} name={data.name} owes={Number(data.closing)} onClose={() => setIsWritingOff(false)} />
      ) : null}
    </AppShell>
  )
}

const amount = (value: string) => (Number(value) ? <Money value={Number(value)} exact bare /> : '')
const count = (value: number) => value || ''

function Rows({ data }: { data: DueStatementOut }) {
  const opening = {
    date: data.start, what: 'Brought forward', billed: '0', received: '0', balance: data.opening,
    cylinders: 0, empties_back: 0, empties_owed: data.opening_empties,
  }
  return (
    <DataTable
      columns={[
        { key: 'date', header: 'Date', render: (r) => <span className="num whitespace-nowrap">{formatDay(r.date)}</span> },
        { key: 'what', header: 'What', render: (r) => r.what },
        { key: 'billed', header: 'Billed ₹', numeric: true, render: (r) => amount(r.billed) },
        { key: 'received', header: 'Received ₹', numeric: true, render: (r) => amount(r.received) },
        { key: 'balance', header: 'Left to pay ₹', numeric: true, render: (r) => <Money value={Number(r.balance)} exact bare /> },
        { key: 'full', header: 'Full taken', numeric: true, render: (r) => count(r.cylinders) },
        { key: 'back', header: 'Empties back', numeric: true, render: (r) => count(r.empties_back) },
        { key: 'owed', header: 'Empties owed', numeric: true, render: (r) => r.empties_owed },
      ]}
      data={[opening, ...data.rows]}
      getRowKey={(_, i) => i}
      footer={[
        'Total',
        '',
        <Money key="b" value={Number(data.billed)} exact bare />,
        <Money key="r" value={Number(data.received)} exact bare />,
        <Money key="c" value={Number(data.closing)} exact bare />,
        data.rows.reduce((sum, r) => sum + r.cylinders, 0),
        data.rows.reduce((sum, r) => sum + r.empties_back, 0),
        data.closing_empties,
      ]}
    />
  )
}

function exportCsv(data: DueStatementOut) {
  downloadCsv(
    `statement_${data.name.replace(/\s+/g, '_')}_${data.start}_${data.end}`,
    ['Date', 'What', 'Billed', 'Received', 'Left to pay', 'Full taken', 'Empties back', 'Empties owed'],
    [
      [formatDay(data.start), 'Brought forward', '', '', data.opening, '', '', data.opening_empties],
      ...data.rows.map((r) => [
        formatDay(r.date), r.what, r.billed, r.received, r.balance, r.cylinders, r.empties_back, r.empties_owed,
      ]),
      ['Total', '', data.billed, data.received, data.closing, '', '', data.closing_empties],
    ],
  )
}
