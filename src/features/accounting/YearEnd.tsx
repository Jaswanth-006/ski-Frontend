import { useState } from 'react'
import { useAnnualStatementsV1AccountingAnnualStartYearGet } from '@/api/generated/accounting/accounting'
import type { AnnualLine, AnnualOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Card, CardHeader } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/cn'
import { todayISO } from '@/lib/date'
import { Loaded, type OpenAccount } from './AccountingPage'

const APRIL = 4
const YEARS_SHOWN = 6
const day = (iso: string) => iso.split('-').reverse().join('-')

/** The financial year (its first April) that a date falls in. */
const yearOf = (iso: string) => Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) < APRIL ? 1 : 0)

type OpenAccountIn = (code: string, start: string, end: string) => void

export function YearEnd({ onOpen }: { onOpen: OpenAccountIn }) {
  const thisYear = yearOf(todayISO())
  const [year, setYear] = useState(thisYear)
  const q = useAnnualStatementsV1AccountingAnnualStartYearGet(year)
  // The ledger behind a figure shows the same year as the figure.
  const openInYear =
    (data: AnnualOut): OpenAccount =>
    (code) =>
      onOpen(code, data.start, data.end)
  return (
    <>
      <Card className="flex flex-wrap items-end justify-between gap-4 p-[18px]">
        <div>
          <label htmlFor="financial-year" className="mb-1 block text-[12.5px] text-muted">
            Financial year
          </label>
          <Select id="financial-year" className="h-9 w-[190px]" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {Array.from({ length: YEARS_SHOWN }, (_, i) => thisYear - i).map((y) => (
              <option key={y} value={y}>
                {y}-{String(y + 1).slice(2)}
                {y === thisYear ? ' (so far)' : ''}
              </option>
            ))}
          </Select>
        </div>
        <p className="max-w-[640px] text-[12.5px] text-muted">
          GST, loans and depreciation are in here as far as you entered them in the app. Income tax and anything kept
          outside the app are not. Give this page to your CA as the starting point.
        </p>
      </Card>
      <Loaded isLoading={q.isLoading}>
        {q.data?.status === 200 ? <YearStatements data={q.data.data} onOpen={openInYear(q.data.data)} /> : null}
      </Loaded>
    </>
  )
}

function YearStatements({ data, onOpen }: { data: AnnualOut; onOpen: OpenAccount }) {
  const dates: [string, string] = [day(data.end), day(data.previous_end)]
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <Card className="min-w-0 overflow-x-auto">
        <CardHeader title="Balance Sheet" hint={`As at ${dates[0]}`} />
        <Statement dates={dates} caption="Balance Sheet">
          <Heading>Owner's funds and liabilities</Heading>
          <Row line={data.capital_closing} />
          <Lines lines={data.liabilities} onOpen={onOpen} />
          <Row line={data.total_liabilities} total />
          <Heading>Assets</Heading>
          <Lines lines={data.assets} onOpen={onOpen} />
          <Row line={data.total_assets} total />
        </Statement>
      </Card>
      <div className="flex min-w-0 flex-col gap-5">
        <Card className="min-w-0 overflow-x-auto">
          <CardHeader title="Statement of Profit and Loss" hint={`${day(data.start)} to ${dates[0]}`} />
          <Statement dates={dates} caption="Statement of Profit and Loss">
            <Lines lines={data.income} onOpen={onOpen} />
            <Row line={data.total_income} total />
            <Heading>Expenses</Heading>
            <Lines lines={data.expenses} onOpen={onOpen} />
            <Row line={data.total_expenses} total />
            <Row line={data.profit} total />
          </Statement>
        </Card>
        <Card className="min-w-0 overflow-x-auto">
          <CardHeader title="Owner's capital account" hint="What the owner put in, took out and earned" />
          <Statement dates={dates} caption="Owner's capital account">
            <Lines lines={data.capital} onOpen={onOpen} />
            <Row line={{ ...data.capital_closing, name: 'Closing balance' }} total />
          </Statement>
        </Card>
      </div>
    </div>
  )
}

function Statement({ dates, caption, children }: { dates: [string, string]; caption: string; children: React.ReactNode }) {
  return (
    <table className="mb-3 mt-1 w-full min-w-[420px] text-[13px]">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-[11.5px] text-muted">
          <th scope="col" className="px-[18px] py-1.5 text-left font-medium">
            Particulars
          </th>
          {dates.map((d) => (
            <th key={d} scope="col" className="num whitespace-nowrap px-3 py-1.5 text-right font-medium last:pr-[18px]">
              {d} ₹
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <th scope="rowgroup" colSpan={3} className="px-[18px] pb-1 pt-3 text-left font-display font-bold text-ink">
        {children}
      </th>
    </tr>
  )
}

function Amounts({ amount, previous }: { amount: string; previous: string }) {
  return [amount, previous].map((v, i) => (
    <td key={i} className="whitespace-nowrap px-3 py-1.5 text-right last:pr-[18px]">
      <Money value={Number(v)} bare exact className={Number(v) < 0 ? 'text-bad' : undefined} />
    </td>
  ))
}

function Row({ line, total }: { line: AnnualLine; total?: boolean }) {
  return (
    <tr className={cn(total && 'border-t border-line font-display font-bold text-ink')}>
      <th scope="row" className={cn('px-[18px] py-1.5 text-left text-ink', !total && 'font-medium')}>
        {line.name}
      </th>
      <Amounts {...line} />
    </tr>
  )
}

function Lines({ lines, onOpen }: { lines: AnnualLine[]; onOpen: OpenAccount }) {
  return lines.flatMap((line) => [
    <Row key={line.name} line={line} />,
    ...line.parts.map((p) => (
      <tr key={`${line.name}${p.code}`} className="text-[12px] text-muted">
        <th scope="row" className="py-1 pl-8 pr-3 text-left font-normal">
          <button
            type="button"
            onClick={() => onOpen(p.code)}
            className="text-left underline-offset-2 hover:text-orange hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {p.name}
          </button>
        </th>
        <Amounts {...p} />
      </tr>
    )),
  ])
}
