import type { ReactNode } from 'react'
import type { BalanceSheetOut, ProfitLossOut, StatementRow, TradingOut, TrialBalanceOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Card, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import type { OpenAccount } from './AccountingPage'

function AccountLink({ code, name, party, onOpen }: { code: string; name: string; party?: string | null; onOpen: OpenAccount }) {
  if (!code) return <span className="text-ink">{name}</span>
  return (
    <button
      type="button"
      onClick={() => onOpen(code, party)}
      className="text-left text-ink underline-offset-2 hover:text-orange hover:underline focus-visible:underline focus-visible:outline-none"
    >
      {name}
    </button>
  )
}

function Rows({ rows, onOpen }: { rows: StatementRow[]; onOpen: OpenAccount }) {
  if (rows.length === 0) return <p className="py-1.5 text-[13px] text-muted">Nothing in this period.</p>
  return rows.map((r) => (
    <div key={`${r.code}${r.party_id ?? r.name}`} className="flex items-baseline justify-between gap-4 py-1.5 text-[13px]">
      <AccountLink code={r.code} name={r.name} party={r.party_id} onOpen={onOpen} />
      <Money value={Number(r.amount)} bare exact className={Number(r.amount) < 0 ? 'text-bad' : 'text-ink'} />
    </div>
  ))
}

function Total({ label, value, strong }: { label: ReactNode; value: number; strong?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-4 border-t border-line py-2 font-display font-bold text-ink',
        strong ? 'text-[18px]' : 'text-[13.5px]',
      )}
    >
      <span>{label}</span>
      <Money value={value} bare exact />
    </div>
  )
}

const OTHER_INCOME = '4900'

export function ProfitLoss({ data, onOpen }: { data: ProfitLossOut; onOpen: OpenAccount }) {
  const net = Number(data.net_profit)
  const isOther = (r: StatementRow) => r.code === OTHER_INCOME
  const sold = [{ code: '5000', name: 'Cost of the cylinders sold', amount: data.cost_of_sales }]
  return (
    <Card className="max-w-[640px]">
      <CardHeader title="Profit & Loss" hint="Only what was sold counts as a cost; unsold stock stays an asset" />
      <div className="px-[18px] pb-4 pt-2">
        <Rows rows={data.income.filter((r) => !isOther(r))} onOpen={onOpen} />
        <Rows rows={sold} onOpen={onOpen} />
        <Total label="Gross profit" value={Number(data.gross_profit)} />
        {data.income.some(isOther) ? <Rows rows={data.income.filter(isOther)} onOpen={onOpen} /> : null}
        <Rows rows={data.expenses} onOpen={onOpen} />
        <Total label="Expenses and losses" value={Number(data.total_expenses)} />
        <div className={cn('mt-2 rounded-xl px-4', net < 0 ? 'bg-badbg' : 'bg-okbg')}>
          <Total strong label={net < 0 ? 'Net loss' : 'Net profit'} value={Math.abs(net)} />
        </div>
      </div>
    </Card>
  )
}

export function BalanceSheet({ data, onOpen }: { data: BalanceSheetOut; onOpen: OpenAccount }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="What the agency has" hint="Assets" />
        <div className="px-[18px] pb-3 pt-2">
          <Rows rows={data.assets} onOpen={onOpen} />
          <Total strong label="Total" value={Number(data.total_assets)} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Where it came from" hint="Liabilities and the owner's share" />
        <div className="px-[18px] pb-3 pt-2">
          <Rows rows={data.liabilities} onOpen={onOpen} />
          <Total label="Owed to others" value={Number(data.total_liabilities)} />
          <Rows rows={data.equity} onOpen={onOpen} />
          <Total label="Owner's share" value={Number(data.total_equity)} />
          <Total strong label="Total" value={Number(data.total_liabilities) + Number(data.total_equity)} />
        </div>
      </Card>
    </div>
  )
}

export function TrialBalance({ data, onOpen }: { data: TrialBalanceOut; onOpen: OpenAccount }) {
  const isTallied = data.total_debit === data.total_credit
  const amount = (v: string) => (Number(v) ? <Money value={Number(v)} bare exact /> : '')
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Trial Balance"
        hint="Every account's balance; both sides must be equal"
        className="pb-3"
        right={
          <StatusPill variant={isTallied ? 'ok' : 'warn'} size="sm">
            {isTallied ? 'Tallied' : 'Does not tally'}
          </StatusPill>
        }
      />
      <DataTable
        columns={[
          { key: 'code', header: 'No.', render: (r) => <span className="num text-muted">{r.code}</span> },
          { key: 'name', header: 'Account', render: (r) => <AccountLink code={r.code} name={r.name} onOpen={onOpen} /> },
          { key: 'debit', header: 'Debit ₹', numeric: true, render: (r) => amount(r.debit) },
          { key: 'credit', header: 'Credit ₹', numeric: true, render: (r) => amount(r.credit) },
        ]}
        data={data.rows}
        getRowKey={(r) => r.code}
        footer={['', 'Total', amount(data.total_debit), amount(data.total_credit)]}
      />
    </Card>
  )
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[13px] text-ink">
      <span>{label}</span>
      <Money value={value} bare exact />
    </div>
  )
}

/** The two-sided trading account, as a CA or an exam paper lays it out. */
export function TradingAccount({ data }: { data: TradingOut }) {
  const gross = Number(data.gross_profit)
  const stockLost = Number(data.stock_lost)
  const debit = [
    ['To opening stock', Number(data.opening_stock)],
    ['To purchases', Number(data.purchases)],
    ...(gross > 0 ? [['To gross profit', gross] as const] : []),
  ] as [string, number][]
  const credit = [
    ['By sales', Number(data.sales)],
    ...(stockLost ? [['By stock lost or corrected', stockLost] as const] : []),
    ['By closing stock', Number(data.closing_stock)],
    ...(gross < 0 ? [['By gross loss', -gross] as const] : []),
  ] as [string, number][]
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {[{ title: 'Dr', rows: debit }, { title: 'Cr', rows: credit }].map((side) => (
        <Card key={side.title}>
          <CardHeader title={side.title} hint={side.title === 'Dr' ? 'What the goods cost' : 'What they brought in, and what is left'} />
          <div className="px-[18px] pb-3 pt-2">
            {side.rows.map(([label, value]) => (
              <Line key={label} label={label} value={value} />
            ))}
            <Total strong label="Total" value={side.rows.reduce((sum, [, v]) => sum + v, 0)} />
          </div>
        </Card>
      ))}
    </div>
  )
}
