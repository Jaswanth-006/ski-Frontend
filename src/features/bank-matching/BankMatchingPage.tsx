import { Loader2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  useGetAccountV1BankMatchingAccountIdGet,
  useListAccountsV1BankMatchingGet,
} from '@/api/generated/bank-matching/bank-matching'
import type { AccountMatchOut } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { Money } from '@/components/app/Money'
import { StatusPill } from '@/components/app/StatusPill'
import { Card, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { Matched, Statements } from './Matched'
import { Unmatched } from './Unmatched'
import { UploadStatement } from './UploadStatement'

const day = (iso: string) => iso.split('-').reverse().join('-')

/** The bank's own statement against the app's entries, one bank account at a time. */
export function BankMatchingPage() {
  const [search, setSearch] = useSearchParams()
  const listQuery = useListAccountsV1BankMatchingGet()
  const accounts = listQuery.data?.status === 200 ? listQuery.data.data : []
  const chosen = accounts.find((a) => a.account_id === search.get('account')) ?? accounts[0]

  return (
    <AppShell title="Bank Matching" subtitle="Checks every bank entry against the app, account by account">
      {listQuery.isLoading ? <Spinner /> : null}
      {listQuery.data?.status === 200 && !accounts.length ? (
        <Card className="p-[18px] text-[13px] text-muted">
          No bank accounts yet. <Link to="/banking" className="font-semibold text-orange hover:underline">Add them in Banking</Link>, then upload a statement for each.
        </Card>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {accounts.map((a) => (
          <AccountTile key={a.account_id} account={a} isChosen={a === chosen} onPick={() => setSearch({ account: a.account_id }, { replace: true })} />
        ))}
      </div>
      {chosen ? <Account key={chosen.account_id} account={chosen} /> : null}
    </AppShell>
  )
}

function Spinner() {
  return (
    <Card className="grid place-items-center py-14">
      <Loader2 className="animate-spin text-orange" size={22} />
    </Card>
  )
}

function status(a: AccountMatchOut): { ok: boolean; text: string } {
  if (!a.statement_until) return { ok: false, text: 'No statement yet' }
  const left = a.not_in_app + a.not_in_bank
  return left ? { ok: false, text: `${left} to check` } : { ok: true, text: 'All matched' }
}

function AccountTile({ account, isChosen, onPick }: { account: AccountMatchOut; isChosen: boolean; onPick: () => void }) {
  const s = status(account)
  return (
    <button
      type="button"
      aria-pressed={isChosen}
      onClick={onPick}
      className={cn(
        'flex flex-col items-start gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:border-navy/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isChosen ? 'border-navy' : 'border-line',
      )}
    >
      <span className="text-[13.5px] font-semibold text-ink">{account.name}</span>
      <StatusPill size="sm" variant={s.ok ? 'ok' : 'warn'}>{s.text}</StatusPill>
      <span className="text-[11.5px] text-muted">
        {account.statement_until ? `Statement up to ${day(account.statement_until)}` : 'Upload one to begin'}
      </span>
    </button>
  )
}

function Account({ account }: { account: AccountMatchOut }) {
  const query = useGetAccountV1BankMatchingAccountIdGet(account.account_id)
  const detail = query.data?.status === 200 ? query.data.data : null
  return (
    <>
      <Card>
        <CardHeader title={account.name} hint={account.statement_until ? undefined : 'Upload its statement to see what is missing'} />
        <div className="flex flex-col gap-4 p-[18px]">
          <UploadStatement account={account} />
          {account.bank_balance !== null && account.app_balance !== null && account.statement_until ? <Balances account={account} /> : null}
        </div>
      </Card>
      {query.isLoading ? <Spinner /> : null}
      {detail ? (
        <>
          {detail.statements.length ? <Unmatched detail={detail} /> : null}
          {detail.statements.length ? <Matched detail={detail} /> : null}
          <Statements statements={detail.statements} />
        </>
      ) : null}
    </>
  )
}

function Balances({ account }: { account: AccountMatchOut }) {
  const bank = Number(account.bank_balance)
  const app = Number(account.app_balance)
  const difference = Math.round((bank - app) * 100) / 100
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t border-line pt-4">
      {[
        ['Bank says', bank],
        ['App says', app],
        ['Difference', difference],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-[12px] text-muted">{label}</dt>
          <dd className={cn('font-display text-[18px] font-bold', label === 'Difference' && difference ? 'text-bad' : 'text-ink')}>
            <Money value={Number(value)} exact />
          </dd>
        </div>
      ))}
      <p className="basis-full text-[12px] text-muted">
        On {account.statement_until ? day(account.statement_until) : ''}.{' '}
        {difference
          ? 'If nothing below explains the difference, check the opening balance of this account in Banking.'
          : 'The two agree.'}
      </p>
    </dl>
  )
}
