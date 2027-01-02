import {
  useAccountLedgerV1AccountingLedgerCodeGet,
  useTrialBalanceV1AccountingTrialBalanceGet,
} from '@/api/generated/accounting/accounting'
import type { AccountLedgerOut, LedgerRow } from '@/api/generated/model'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Card, CardHeader } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Loaded, type OpenAccount } from './AccountingPage'

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('-')

/** "1,200 Dr" / "1,200 Cr": which side the balance is on. */
function Balance({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap">
      <Money value={Math.abs(value)} bare exact />
      {value ? <span className="ml-1 text-[11px] font-normal text-muted">{value > 0 ? 'Dr' : 'Cr'}</span> : null}
    </span>
  )
}

const amount = (v: string) => (Number(v) ? <Money value={Number(v)} bare exact /> : '')

const COLUMNS: Column<LedgerRow>[] = [
  { key: 'date', header: 'Date', render: (r) => <span className="num whitespace-nowrap">{ddmmyyyy(r.entry_date)}</span> },
  {
    key: 'what',
    header: 'Entry',
    render: (r) => (
      <span className={r.is_reversal ? 'text-muted' : undefined}>
        {r.narration}
        {r.party_name ? <span className="text-muted"> · {r.party_name}</span> : null}
      </span>
    ),
  },
  { key: 'debit', header: 'Debit ₹', numeric: true, render: (r) => amount(r.debit) },
  { key: 'credit', header: 'Credit ₹', numeric: true, render: (r) => amount(r.credit) },
  { key: 'balance', header: 'Balance ₹', numeric: true, render: (r) => <Balance value={Number(r.balance)} /> },
]

interface AccountLedgerProps {
  code: string
  party: string | null
  start: string
  end: string
  onOpen: OpenAccount
}

export function AccountLedger({ code, party, start, end, onOpen }: AccountLedgerProps) {
  const accountsQuery = useTrialBalanceV1AccountingTrialBalanceGet({ as_of: end })
  const accounts = accountsQuery.data?.status === 200 ? accountsQuery.data.data.rows : []
  const q = useAccountLedgerV1AccountingLedgerCodeGet(code, { start, end, party_id: party ?? undefined })
  const data = q.data?.status === 200 ? q.data.data : null
  const parties = (data?.parties ?? []).filter((p) => p.party_id)

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Select aria-label="Account" className="h-9 w-[280px]" value={code} onChange={(e) => onOpen(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.code} value={a.code}>
              {a.code} · {a.name}
            </option>
          ))}
        </Select>
        {parties.length > 0 ? (
          <Select
            aria-label="Only for"
            className="h-9 w-[240px]"
            value={party ?? ''}
            onChange={(e) => onOpen(code, e.target.value || null)}
          >
            <option value="">Everyone / everything</option>
            {parties.map((p) => (
              <option key={p.party_id} value={p.party_id ?? ''}>
                {p.name}
              </option>
            ))}
          </Select>
        ) : null}
      </div>
      <Loaded isLoading={q.isLoading}>{data ? <LedgerCard data={data} /> : null}</Loaded>
    </>
  )
}

function LedgerCard({ data }: { data: AccountLedgerOut }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={data.name}
        hint="Dr = debit balance, Cr = credit balance"
        className="pb-3"
        right={
          <span className="text-[12.5px] text-muted">
            Opening <b className="num text-ink"><Balance value={Number(data.opening)} /></b>
          </span>
        }
      />
      {data.rows.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-muted">No entries between these dates.</p>
      ) : (
        <DataTable
          columns={COLUMNS}
          data={data.rows}
          getRowKey={(r, i) => `${r.entry_id}-${i}`}
          footer={[
            'Closing',
            '',
            amount(data.total_debit),
            amount(data.total_credit),
            <Balance key="b" value={Number(data.closing)} />,
          ]}
        />
      )}
    </Card>
  )
}
