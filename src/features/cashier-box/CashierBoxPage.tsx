import { Banknote, Loader2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGetCashierBoxV1CashierBoxOnDateGet } from '@/api/generated/cashier-box/cashier-box'
import { AppShell } from '@/components/app/AppShell'
import { Money } from '@/components/app/Money'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { todayISO } from '@/lib/date'

const today = todayISO

function Line({ label, value, sign }: { label: string; value: number; sign?: '+' | '−' }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-line last:border-0">
      <span className="text-[13px] text-muted">
        {sign ? <span className="text-muted mr-1">{sign}</span> : null}
        {label}
      </span>
      <Money exact value={value} className="font-display font-semibold text-ink" />
    </div>
  )
}

/** Hidden from the office until the notes are counted, so nobody types what the app shows. */
function Closing({ value }: { value: string | null }) {
  if (value == null)
    return (
      <Link to="/day-sheet" className="text-[13px] font-semibold text-navy underline underline-offset-2">
        Count the cash first
      </Link>
    )
  return <Money exact value={Number(value)} className="font-display font-extrabold text-[20px] text-ink" />
}

export function CashierBoxPage() {
  const [date, setDate] = useState(today())
  const query = useGetCashierBoxV1CashierBoxOnDateGet(date)
  const box = query.data?.status === 200 ? query.data.data : null

  return (
    <AppShell
      title="Cashier Box"
      subtitle="Cash in hand — carries over until you deposit it"
      topbarActions={
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-9 w-[150px]"
        />
      }
    >
      {query.isLoading ? (
        <div className="grid place-items-center py-14 text-muted">
          <Loader2 className="animate-spin text-orange" size={22} />
        </div>
      ) : box ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader title="Box balance" hint="Cash + UPI · opening carries from the previous day" />
            <div className="px-[18px] pb-4 pt-1">
              <Line label="Opening balance" value={Number(box.opening)} />
              <Line label="Collected (cash + UPI)" value={Number(box.collected)} sign="+" />
              <Line label="Balance repaid" value={Number(box.repaid)} sign="+" />
              <Line label="Put in (debtors, creditors, bank)" value={Number(box.received ?? 0)} sign="+" />
              {Number(box.other_in ?? 0) ? (
                <Line label="Starting cash, owner's money, other income" value={Number(box.other_in)} sign="+" />
              ) : null}
              <Line label="Expenses" value={Number(box.expenses)} sign="−" />
              <Line label="Deposited out" value={Number(box.deposited)} sign="−" />
              {Number(box.upi_to_bank ?? 0) ? (
                <Line label="UPI sent to bank (sales, repayments)" value={Number(box.upi_to_bank)} sign="−" />
              ) : null}
              {Number(box.other_out ?? 0) ? (
                <Line label="Taken by the owner, staff pay and advances" value={Number(box.other_out)} sign="−" />
              ) : null}
              <div className="flex items-center justify-between pt-3.5 mt-1.5 border-t-2 border-line">
                <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <Wallet size={16} className="text-orange" /> Closing balance
                </span>
                <Closing value={box.closing} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Current hand cash" hint="Physical notes only — excludes UPI" />
            <div className="px-[18px] pb-4 pt-1">
              <Line label="Opening hand cash" value={Number(box.hand_cash_opening)} />
              <Line label="Cash collected" value={Number(box.hand_cash_collected)} sign="+" />
              <Line label="Cash repaid" value={Number(box.hand_cash_repaid)} sign="+" />
              {box.hand_cash_closing == null ? null : (() => {
                // Everything else that moved notes: cash expenses, cash deposits, cash put in.
                const other =
                  Number(box.hand_cash_closing) -
                  Number(box.hand_cash_opening) -
                  Number(box.hand_cash_collected) -
                  Number(box.hand_cash_repaid)
                return other ? (
                  <Line
                    label={other < 0 ? 'Cash paid out & deposited' : 'Cash put in'}
                    value={Math.abs(other)}
                    sign={other < 0 ? '−' : '+'}
                  />
                ) : null
              })()}
              <div className="flex items-center justify-between pt-3.5 mt-1.5 border-t-2 border-line">
                <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <Banknote size={16} className="text-orange" /> Hand cash now
                </span>
                <Closing value={box.hand_cash_closing} />
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <div className="py-14 text-center text-[13px] text-bad">Could not load the cashier box.</div>
      )}
    </AppShell>
  )
}
