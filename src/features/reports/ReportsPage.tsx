import { ChevronRight, Download, Loader2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  useDeliveryReportV1ReportsDeliveryGet,
  useDepositReportV1ReportsDepositsGet,
  useExpenseReportV1ReportsExpensesGet,
  usePurchaseReportV1ReportsPurchasesGet,
  useSalesReportV1ReportsSalesGet,
  useStockReportV1ReportsStockGet,
} from '@/api/generated/reports/reports'
import type {
  DepositReportRow,
  PurchaseReportOut,
  SalesReportOut,
  StockReportRow,
} from '@/api/generated/model'
import { PLACE_KIND } from './DepositLedgerPage'
import { AppShell } from '@/components/app/AppShell'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'
import { downloadCsv } from './csv'
import { todayISO } from '@/lib/date'

const today = todayISO
const monthStart = () => today().slice(0, 8) + '01'

type Tab = 'stock' | 'delivery' | 'expenses' | 'deposits' | 'purchases' | 'sales'
const TABS: { key: Tab; label: string }[] = [
  { key: 'stock', label: 'Stock' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'purchases', label: 'Purchases' },
  { key: 'sales', label: 'Sales' },
]
const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.')

export function ReportsPage() {
  const [search, setSearch] = useSearchParams()
  const tabParam = search.get('tab')
  const tab: Tab = TABS.some((t) => t.key === tabParam) ? (tabParam as Tab) : 'stock'
  const start = search.get('start') ?? monthStart()
  const end = search.get('end') ?? today()
  const update = (patch: Partial<{ tab: Tab; start: string; end: string }>) =>
    setSearch({ tab, start, end, ...patch }, { replace: true })
  const setTab = (t: Tab) => update({ tab: t })
  const setStart = (v: string) => update({ start: v })
  const setEnd = (v: string) => update({ end: v })
  const params = { start, end }

  const stockQ = useStockReportV1ReportsStockGet(params, { query: { enabled: tab === 'stock' } })
  const delivQ = useDeliveryReportV1ReportsDeliveryGet(params, {
    query: { enabled: tab === 'delivery' },
  })
  const expQ = useExpenseReportV1ReportsExpensesGet(params, {
    query: { enabled: tab === 'expenses' },
  })
  const depQ = useDepositReportV1ReportsDepositsGet(params, {
    query: { enabled: tab === 'deposits' },
  })

  const purQ = usePurchaseReportV1ReportsPurchasesGet(params, {
    query: { enabled: tab === 'purchases' },
  })
  const salQ = useSalesReportV1ReportsSalesGet(params, { query: { enabled: tab === 'sales' } })
  const purchases: PurchaseReportOut | null = purQ.data?.status === 200 ? purQ.data.data : null
  const sales: SalesReportOut | null = salQ.data?.status === 200 ? salQ.data.data : null

  const active = {
    stock: stockQ,
    delivery: delivQ,
    expenses: expQ,
    deposits: depQ,
    purchases: purQ,
    sales: salQ,
  }[tab]
  const rows: unknown[] =
    tab === 'purchases'
      ? (purchases?.rows ?? [])
      : tab === 'sales'
        ? (sales?.rows ?? [])
        : active.data?.status === 200
          ? (active.data.data as unknown[])
          : []

  const exportCsv = () => {
    if (tab === 'stock') {
      const r = rows as StockReportRow[]
      downloadCsv(
        `stock_${start}_${end}`,
        ['Cylinder', 'Full / Empty', 'Opening (A)', 'Received (B)', 'Issue (C)', 'Damaged / other', 'Closing (A+B-C)'],
        r.map((x) => [x.label, x.condition, x.opening, x.received, x.issue, x.other, x.closing]),
      )
    } else if (tab === 'delivery') {
      const r = rows as { delivery_name: string; sales: string; full_cylinders: number; empty_cylinders: number }[]
      downloadCsv(`delivery_${start}_${end}`, ['Delivery staff', 'Sales', 'Full cylinders', 'Empty cylinders'],
        r.map((x) => [x.delivery_name, x.sales, x.full_cylinders, x.empty_cylinders]))
    } else if (tab === 'expenses') {
      const r = rows as { item_name: string; total: string; count: number }[]
      downloadCsv(`expenses_${start}_${end}`, ['Item', 'Total', 'Count'],
        r.map((x) => [x.item_name, x.total, x.count]))
    } else if (tab === 'purchases' && purchases) {
      downloadCsv(
        `purchases_${start}_${end}`,
        ['Date', 'Invoice', 'Items', 'Cylinders', 'Accessories', 'Amount', 'From balance of', 'Entered by'],
        [
          ...purchases.rows.map((x) => [
            x.business_date,
            x.invoice_no ?? '',
            x.items,
            x.cylinders,
            x.accessories,
            x.amount ?? '',
            x.vendor_name ?? '',
            x.entered_by ?? '',
          ]),
          ['Total', '', '', purchases.cylinders, purchases.accessories, purchases.amount, '', ''],
        ],
      )
    } else if (tab === 'sales' && sales) {
      downloadCsv(
        `sales_${start}_${end}`,
        ['Date', 'Invoices', 'Cylinders', 'Sales', 'Cash', 'UPI', 'Online', 'Unpaid'],
        [
          ...sales.rows.map((x) => [x.business_date, x.invoices, x.cylinders, x.amount, x.cash, x.upi, x.online, x.balance]),
          ['Total', sales.invoices, sales.cylinders, sales.amount, sales.cash, sales.upi, sales.online, sales.balance],
          ...(sales.profit != null
            ? [
                [],
                ['Sales', '', '', sales.amount],
                ['Less goods returned', '', '', sales.returned ?? ''],
                ['Less GST in the sales', '', '', sales.gst ?? ''],
                ['Less cost of the cylinders sold', '', '', sales.cost_of_sales ?? ''],
                ['Less damaged or lost stock', '', '', sales.stock_losses ?? ''],
                ['Less expenses', '', '', sales.expenses ?? ''],
                ['Less salaries', '', '', sales.salaries ?? ''],
                ['Less bad debts and other costs', '', '', sales.other_costs ?? ''],
                ['Add other income', '', '', sales.other_income ?? ''],
                [Number(sales.profit) < 0 ? 'Loss' : 'Profit', '', '', sales.profit],
              ]
            : []),
        ],
      )
    } else {
      const r = rows as DepositReportRow[]
      downloadCsv(`deposits_${start}_${end}`, ['Place', 'Type', 'Money in', 'Money out', 'Count'],
        r.map((x) => [x.name, PLACE_KIND[x.kind], x.money_in, x.money_out, x.count]))
    }
  }

  const money = (v: unknown, className?: string) =>
    Number(v) ? <Money exact value={Number(v)} bare className={className} /> : <span className="text-muted">—</span>

  const columns: Column<Record<string, unknown>>[] =
    tab === 'purchases'
      ? [
          { key: 'date', header: 'Date', render: (r) => <span className="num">{ddmmyyyy(r.business_date as string)}</span> },
          { key: 'invoice', header: 'Invoice', render: (r) => <span className="num font-medium text-ink">{(r.invoice_no as string | null) ?? '—'}</span> },
          { key: 'items', header: 'Items', render: (r) => <span className="num">{r.items as string}</span> },
          { key: 'cyl', header: 'Cylinders', numeric: true, render: (r) => (r.cylinders as number) || '—' },
          {
            key: 'amount',
            header: 'Amount ₹',
            numeric: true,
            render: (r) =>
              r.amount == null ? (
                <span className="text-warn text-[12px]">not entered</span>
              ) : (
                <Money exact value={Number(r.amount)} bare className="font-medium text-ink" />
              ),
          },
          { key: 'vendor', header: 'From balance of', render: (r) => <span className="text-muted">{(r.vendor_name as string | null) ?? '—'}</span> },
          { key: 'by', header: 'Entered by', render: (r) => <span className="text-muted">{(r.entered_by as string | null) ?? '—'}</span> },
        ]
      : tab === 'sales'
        ? [
            { key: 'date', header: 'Date', render: (r) => <span className="num">{ddmmyyyy(r.business_date as string)}</span> },
            { key: 'inv', header: 'Invoices', numeric: true, render: (r) => r.invoices as number },
            { key: 'cyl', header: 'Cylinders', numeric: true, render: (r) => r.cylinders as number },
            { key: 'amount', header: 'Sales ₹', numeric: true, render: (r) => <Money exact value={Number(r.amount)} bare className="font-medium text-ink" /> },
            { key: 'cash', header: 'Cash ₹', numeric: true, render: (r) => money(r.cash) },
            { key: 'upi', header: 'UPI ₹', numeric: true, render: (r) => money(r.upi) },
            { key: 'online', header: 'Online ₹', numeric: true, render: (r) => money(r.online) },
            { key: 'balance', header: 'Unpaid ₹', numeric: true, render: (r) => money(r.balance, 'text-bad') },
          ]
        : tab === 'stock'
      ? [
          {
            key: 'label',
            header: 'Cylinder',
            render: (r) =>
              r.condition === 'full' ? (
                <span className="font-medium text-ink">
                  {r.label as string} <span className="text-[11.5px] font-semibold text-orange">Full</span>
                </span>
              ) : (
                <span className="pl-4 text-[11.5px] font-semibold text-navy">Empty</span>
              ),
          },
          { key: 'opening', header: 'Opening (A)', numeric: true, render: (r) => r.opening as number },
          {
            key: 'received',
            header: 'Received (B)',
            numeric: true,
            render: (r) => r.received as number,
          },
          {
            key: 'issue',
            header: 'Issue (C)',
            numeric: true,
            render: (r) => r.issue as number,
          },
          ...((rows as StockReportRow[]).some((x) => x.other !== 0)
            ? [
                {
                  key: 'other',
                  header: 'Damaged / other',
                  numeric: true,
                  render: (r: Record<string, unknown>) =>
                    r.other ? <span className="text-warn">{r.other as number}</span> : <span className="text-muted">—</span>,
                },
              ]
            : []),
          {
            key: 'closing',
            header: 'Closing (A+B−C)',
            numeric: true,
            render: (r) => <span className="font-display font-bold text-ink">{r.closing as number}</span>,
          },
        ]
      : tab === 'delivery'
        ? [
            {
              key: 'name',
              header: 'Delivery staff',
              render: (r) => (
                <Link
                  to={`/reports/delivery/${r.delivery_id as string}?start=${start}&end=${end}`}
                  className="group inline-flex items-center gap-1 font-medium text-navy hover:text-orange"
                >
                  {r.delivery_name as string}
                  <ChevronRight size={14} className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-orange" />
                </Link>
              ),
            },
            { key: 'sales', header: 'Sales ₹', numeric: true, render: (r) => <Money exact value={Number(r.sales)} bare /> },
            { key: 'full', header: 'Full cylinders', numeric: true, render: (r) => r.full_cylinders as number },
            { key: 'empty', header: 'Empty cylinders', numeric: true, render: (r) => r.empty_cylinders as number },
          ]
        : tab === 'expenses'
          ? [
              {
                key: 'item',
                header: 'Expense item',
                render: (r) => (
                  <Link
                    to={`/reports/expenses/${r.item_id as string}?start=${start}&end=${end}`}
                    className="group inline-flex items-center gap-1 font-medium text-navy hover:text-orange"
                  >
                    {r.item_name as string}
                    <ChevronRight size={14} className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-orange" />
                  </Link>
                ),
              },
              { key: 'total', header: 'Total ₹', numeric: true, render: (r) => <Money exact value={Number(r.total)} bare /> },
              { key: 'count', header: 'Count', numeric: true, render: (r) => r.count as number },
            ]
          : [
              {
                key: 'name',
                header: 'Place',
                render: (r) => (
                  <Link
                    to={`/reports/deposits/${r.kind as string}/${(r.ref_id as string | null) ?? 'box'}?start=${start}&end=${end}`}
                    className="group inline-flex items-center gap-1 font-medium text-navy hover:text-orange"
                  >
                    {r.name as string}
                    <ChevronRight size={14} className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-orange" />
                  </Link>
                ),
              },
              { key: 'kind', header: 'Type', render: (r) => <span className="text-muted">{PLACE_KIND[r.kind as DepositReportRow['kind']]}</span> },
              {
                key: 'in',
                header: 'Money in ₹',
                numeric: true,
                render: (r) => (Number(r.money_in) ? <Money exact value={Number(r.money_in)} bare className="text-ok" /> : <span className="text-muted">—</span>),
              },
              {
                key: 'out',
                header: 'Money out ₹',
                numeric: true,
                render: (r) => (Number(r.money_out) ? <Money exact value={Number(r.money_out)} bare className="text-bad" /> : <span className="text-muted">—</span>),
              },
              { key: 'count', header: 'Entries', numeric: true, render: (r) => r.count as number },
            ]

  return (
    <AppShell title="Reports" subtitle="Date-range summaries">
      <Card className="overflow-hidden">
        <CardHeader
          title="Report"
          hint={
            tab === 'stock'
              ? 'Full: received = ac4, issue = sales · Empty: received = from sales, issue = erv'
              : tab === 'purchases'
              ? 'Every ac4 entry — the amount is taken from the vendor (IOC) balance'
              : tab === 'sales'
                ? 'Approved sales per day'
                : 'Pick a type and a date range'
          }
          right={
            <div className="flex items-center gap-3">
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-9 w-[150px]" />
              <span className="text-muted text-[13px]">→</span>
              <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-9 w-[150px]" />
              <Button variant="ghost" className="h-9" onClick={exportCsv} disabled={rows.length === 0}>
                <Download size={16} /> CSV
              </Button>
            </div>
          }
        />
        <div className="px-[18px] pt-1 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors',
                tab === t.key ? 'bg-orange text-white' : 'text-muted hover:bg-surface',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {active.isLoading ? (
          <div className="grid place-items-center py-14 text-muted">
            <Loader2 className="animate-spin text-orange" size={22} />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-14 text-center text-[13px] text-muted">No data for this range.</div>
        ) : (
          <DataTable
            columns={columns}
            data={rows as Record<string, unknown>[]}
            getRowKey={(_r, i) => i}
            footer={
              tab === 'purchases' && purchases
                ? purchaseFooter(purchases)
                : tab === 'sales' && sales
                  ? salesFooter(sales)
                  : undefined
            }
          />
        )}
        {tab === 'purchases' && purchases && Number(purchases.sent_back) ? (
          <div className="border-t border-line px-[18px] py-2.5 text-[12.5px] text-muted">
            Goods worth <Money value={Number(purchases.sent_back)} exact /> were sent back to suppliers. That is not taken off the total above.
          </div>
        ) : null}
        {tab === 'purchases' && purchases && purchases.missing_amount > 0 ? (
          <p className="px-[18px] py-3 text-[12.5px] text-warn border-t border-line">
            {purchases.missing_amount} {purchases.missing_amount === 1 ? 'entry has' : 'entries have'} no amount yet —
            add it in Corrections → Purchase.
          </p>
        ) : null}
        {tab === 'sales' && sales && sales.profit != null ? <ProfitPanel sales={sales} /> : null}
      </Card>
    </AppShell>
  )
}

function purchaseFooter(p: PurchaseReportOut) {
  return [
    'Total',
    '',
    p.accessories ? `${p.accessories} accessories` : '',
    p.cylinders,
    <Money exact key="a" value={Number(p.amount)} bare className="font-display font-bold text-ink" />,
    '',
    '',
  ]
}

function salesFooter(s: SalesReportOut) {
  return [
    'Total',
    s.invoices,
    s.cylinders,
    <Money exact key="a" value={Number(s.amount)} bare className="font-display font-bold text-ink" />,
    <Money exact key="c" value={Number(s.cash)} bare />,
    <Money exact key="u" value={Number(s.upi)} bare />,
    <Money exact key="o" value={Number(s.online)} bare />,
    <Money exact key="b" value={Number(s.balance)} bare className={Number(s.balance) ? 'text-bad' : undefined} />,
  ]
}

/** Owner only: sales − what they cost − losses − expenses over the range, from the ledger. */
function ProfitPanel({ sales }: { sales: SalesReportOut }) {
  const profit = Number(sales.profit)
  const loss = profit < 0
  const line = (label: string, value: number, sign: string) => (
    <div className="flex items-center justify-between gap-6 py-1">
      <span className="text-muted">{label}</span>
      <span className="num">
        {sign} <Money exact value={value} bare />
      </span>
    </div>
  )
  return (
    <div className="border-t border-line px-[18px] py-4 flex justify-end">
      <div className="w-full max-w-[360px] text-[13px]">
        {line('Sales', Number(sales.amount), '')}
        {Number(sales.returned ?? 0) ? line('Goods returned', Number(sales.returned), '−') : null}
        {Number(sales.gst ?? 0) ? line('GST in the sales', Number(sales.gst), '−') : null}
        {line('Cost of the cylinders sold', Number(sales.cost_of_sales ?? 0), '−')}
        {Number(sales.stock_losses ?? 0) ? line('Damaged or lost stock', Number(sales.stock_losses), '−') : null}
        {line('Expenses', Number(sales.expenses ?? 0), '−')}
        {Number(sales.salaries ?? 0) ? line('Salaries', Number(sales.salaries), '−') : null}
        {Number(sales.other_costs ?? 0) ? line('Bad debts and other costs', Number(sales.other_costs), '−') : null}
        {Number(sales.other_income ?? 0) ? line('Other income', Number(sales.other_income), '+') : null}
        <div
          className={cn(
            'mt-1 flex items-center justify-between gap-6 border-t border-line pt-2 font-display font-bold text-[15px]',
            loss ? 'text-bad' : 'text-ok',
          )}
        >
          <span>{loss ? 'Loss' : 'Profit'}</span>
          <Money exact value={Math.abs(profit)} bare />
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted">
          Only what the sold cylinders cost is taken off. Unsold stock (bought for{' '}
          <Money exact value={Number(sales.purchases ?? 0)} /> in this period) is still yours, so it is not a loss.
        </p>
      </div>
    </div>
  )
}
