import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useBalanceSheetV1AccountingBalanceSheetGet,
  useProfitLossV1AccountingProfitLossGet,
  useTradingAccountV1AccountingTradingGet,
  useTrialBalanceV1AccountingTrialBalanceGet,
} from '@/api/generated/accounting/accounting'
import { AppShell } from '@/components/app/AppShell'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'
import { todayISO } from '@/lib/date'
import { AccountLedger } from './AccountLedger'
import { YearEnd } from './YearEnd'
import { Journal } from './Journal'
import { BalanceSheet, ProfitLoss, TradingAccount, TrialBalance } from './Statements'

const TABS = [
  { key: 'trading', label: 'Trading', range: true },
  { key: 'profit', label: 'Profit & Loss', range: true },
  { key: 'balance', label: 'Balance Sheet', range: false },
  { key: 'annual', label: 'Year end (ICAI)', range: null },
  { key: 'trial', label: 'Trial Balance', range: false },
  { key: 'ledger', label: 'Account ledger', range: true },
  { key: 'journal', label: 'Journal', range: true },
] as const

const monthStart = () => `${todayISO().slice(0, 8)}01`
const DEFAULT_ACCOUNT = '1000'

interface Dates {
  start: string
  end: string
}
export type OpenAccount = (code: string, party?: string | null) => void

/** The books, for the owner. Everything here is posted automatically from the daily entries. */
export function AccountingPage() {
  const [search, setSearch] = useSearchParams()
  const account = search.get('account')
  // A link with an account (from an alert) opens that account's ledger over all time.
  const wanted = search.get('tab') ?? (account ? 'ledger' : 'profit')
  const tab = TABS.find((t) => t.key === wanted) ?? TABS[1]
  const start = search.get('start') ?? (account && !search.get('tab') ? '2000-01-01' : monthStart())
  const end = search.get('end') ?? todayISO()
  const party = search.get('party')

  const update = (patch: Record<string, string | null>) => {
    const next = { tab: tab.key as string, start, end, account, party, ...patch }
    setSearch(
      Object.fromEntries(Object.entries(next).filter((kv): kv is [string, string] => !!kv[1])),
      { replace: true },
    )
  }
  const openAccount: OpenAccount = (code, partyId = null) =>
    update({ tab: 'ledger', account: code, party: partyId })

  return (
    <AppShell title="Accounting" subtitle="Double-entry books, posted by themselves from your daily entries">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div role="tablist" aria-label="Statements" className="flex flex-wrap gap-1 rounded-xl border border-line bg-card p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === tab.key}
              onClick={() => update({ tab: t.key })}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                t.key === tab.key ? 'bg-orange text-white' : 'text-muted hover:bg-surface',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab.range === null ? null : (
        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          {tab.range ? (
            <>
              <DateInput label="From" value={start} onChange={(v) => update({ start: v })} />
              <span>to</span>
            </>
          ) : (
            <span>As on</span>
          )}
          <DateInput label={tab.range ? 'To' : 'As on'} value={end} onChange={(v) => update({ end: v })} />
        </div>
        )}
      </div>

      {tab.key === 'trading' ? <TradingTab start={start} end={end} /> : null}
      {tab.key === 'profit' ? <ProfitTab start={start} end={end} onOpen={openAccount} /> : null}
      {tab.key === 'balance' ? <BalanceTab asOf={end} onOpen={openAccount} /> : null}
      {tab.key === 'annual' ? <YearEnd onOpen={(code, from, to) => update({ tab: 'ledger', account: code, party: null, start: from, end: to })} /> : null}
      {tab.key === 'trial' ? <TrialTab asOf={end} onOpen={openAccount} /> : null}
      {tab.key === 'ledger' ? (
        <AccountLedger code={account ?? DEFAULT_ACCOUNT} party={party} start={start} end={end} onOpen={openAccount} />
      ) : null}
      {tab.key === 'journal' ? <Journal start={start} end={end} /> : null}
    </AppShell>
  )
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Input
      type="date"
      aria-label={label}
      className="h-9 w-[150px]"
      value={value}
      onChange={(e) => {
        if (e.target.value) onChange(e.target.value)
      }}
    />
  )
}

/** Spinner, then the statement; a failed load is explained by the banner at the top. */
export function Loaded({ isLoading, children }: { isLoading: boolean; children: ReactNode }) {
  if (!isLoading) return children
  return (
    <Card className="grid place-items-center py-14">
      <Loader2 className="animate-spin text-orange" size={22} />
    </Card>
  )
}

function ProfitTab({ start, end, onOpen }: Dates & { onOpen: OpenAccount }) {
  const q = useProfitLossV1AccountingProfitLossGet({ start, end })
  return (
    <Loaded isLoading={q.isLoading}>
      {q.data?.status === 200 ? <ProfitLoss data={q.data.data} onOpen={onOpen} /> : null}
    </Loaded>
  )
}

function TradingTab({ start, end }: Dates) {
  const q = useTradingAccountV1AccountingTradingGet({ start, end })
  return (
    <Loaded isLoading={q.isLoading}>{q.data?.status === 200 ? <TradingAccount data={q.data.data} /> : null}</Loaded>
  )
}

function BalanceTab({ asOf, onOpen }: { asOf: string; onOpen: OpenAccount }) {
  const q = useBalanceSheetV1AccountingBalanceSheetGet({ as_of: asOf })
  return (
    <Loaded isLoading={q.isLoading}>
      {q.data?.status === 200 ? <BalanceSheet data={q.data.data} onOpen={onOpen} /> : null}
    </Loaded>
  )
}

function TrialTab({ asOf, onOpen }: { asOf: string; onOpen: OpenAccount }) {
  const q = useTrialBalanceV1AccountingTrialBalanceGet({ as_of: asOf })
  return (
    <Loaded isLoading={q.isLoading}>
      {q.data?.status === 200 ? <TrialBalance data={q.data.data} onOpen={onOpen} /> : null}
    </Loaded>
  )
}
