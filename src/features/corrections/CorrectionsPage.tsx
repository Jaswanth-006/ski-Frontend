import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  deleteCustomerBalanceV1CustomerBalancesEntryIdDeletePost,
  deleteDeliveryBalanceV1DeliveryBalancesEntryIdDeletePost,
  deleteExpenseV1ExpensesExpenseIdDeletePost,
  deleteStockEntryV1StockEntriesEntryIdDeletePost,
  deleteTransferV1TransfersTransferIdDeletePost,
  editCustomerBalanceV1CustomerBalancesEntryIdPut,
  editDeliveryBalanceV1DeliveryBalancesEntryIdPut,
  editStockEntryV1StockEntriesEntryIdPut,
  editTransferV1TransfersTransferIdPut,
  useListBalanceEntriesV1BalanceEntriesGet,
  useListStockEntriesV1StockEntriesGet,
} from '@/api/generated/corrections/corrections'
import { useListBankAccountsV1BankAccountsGet, useListVendorsV1VendorsGet } from '@/api/generated/banking/banking'
import { useListExpensesV1ExpensesGet } from '@/api/generated/expenses/expenses'
import type {
  BalanceEntryOut,
  BankAccountOut,
  ExpenseOut,
  StockEntryOut,
  TransferOut,
  VendorOut,
} from '@/api/generated/model'
import { useListTransfersV1TransfersGet } from '@/api/generated/transfers/transfers'
import { AppShell } from '@/components/app/AppShell'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/cn'
import { todayISO } from '@/lib/date'
import { ExpenseEditDialog } from './ExpenseEditDialog'
import { InvoicesTab } from './InvoicesTab'
import { asResult, DeleteDialog, EditDialog, Field, RowActions, type ApiResult } from './shared'

type Tab = 'invoices' | 'purchase' | 'expenses' | 'deposits' | 'balance'
const TABS: { key: Tab; label: string }[] = [
  { key: 'invoices', label: 'Invoices' },
  { key: 'purchase', label: 'Purchase' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'balance', label: 'Balance' },
]

const n = (v: string | number | null | undefined) => Number(v ?? 0)
const METHODS = ['cash', 'upi', 'transfer']
const dash = <span className="text-muted">—</span>

/** One place to correct any recorded entry. Every change needs a reason and is audited. */
export function CorrectionsPage() {
  const [search, setSearch] = useSearchParams()
  const flash = (useLocation().state as { flash?: string } | null)?.flash
  const tabParam = search.get('tab')
  const tab: Tab = TABS.some((t) => t.key === tabParam) ? (tabParam as Tab) : 'invoices'
  const date = search.get('date') ?? todayISO()
  const go = (patch: Partial<{ tab: Tab; date: string }>) =>
    setSearch({ tab, date, ...patch }, { replace: true })

  return (
    <AppShell
      title="Edit entries"
      subtitle="Correct a wrong entry — every change needs a reason and goes to the audit log"
    >
      {flash ? (
        <div
          className="flex items-center gap-2 rounded-lg bg-okbg px-3 py-2 text-[13px] text-ok"
          role="status"
        >
          <Check size={15} /> {flash}
        </div>
      ) : null}
      <Card className="overflow-hidden">
        <CardHeader
          title="Entries"
          hint="Closed days can only be changed by the owner"
          right={
            <Input
              type="date"
              value={date}
              onChange={(e) => go({ date: e.target.value })}
              className="h-9 w-[150px]"
            />
          }
        />
        <div className="px-[18px] pt-1 pb-3 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => go({ tab: t.key })}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors',
                tab === t.key ? 'bg-orange text-white' : 'text-muted hover:bg-surface',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'invoices' ? <InvoicesTab date={date} /> : null}
        {tab === 'purchase' ? <PurchaseTab date={date} /> : null}
        {tab === 'expenses' ? <ExpensesTab date={date} /> : null}
        {tab === 'deposits' ? <DepositsTab date={date} /> : null}
        {tab === 'balance' ? <BalanceTab date={date} /> : null}
      </Card>
    </AppShell>
  )
}

function Listing<T>({
  loading,
  rows,
  columns,
  rowKey,
  empty,
}: {
  loading: boolean
  rows: T[]
  columns: Column<T>[]
  rowKey: (r: T) => string
  empty: string
}) {
  if (loading)
    return (
      <div className="grid place-items-center py-14 text-muted">
        <Loader2 className="animate-spin text-orange" size={22} />
      </div>
    )
  if (rows.length === 0) return <div className="py-14 text-center text-[13px] text-muted">{empty}</div>
  return <DataTable columns={columns} data={rows} getRowKey={(r) => rowKey(r)} />
}

/** After any change every sheet and total may move, so refetch everything. */
function useRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries()
}

// ------------------------------------------------------------------ purchase

const KIND_LABEL: Record<string, string> = {
  ac4: 'ac4 · received',
  erv: 'erv · empties to plant',
  return: 'Return · damaged / lost',
  intake: 'Intake',
}

function lineText(l: StockEntryOut['lines'][number]) {
  return `${l.label}${l.condition ? ` (${l.condition})` : ''} × ${l.qty}`
}

function PurchaseTab({ date }: { date: string }) {
  const refresh = useRefresh()
  const q = useListStockEntriesV1StockEntriesGet({ date })
  const rows: StockEntryOut[] = q.data?.status === 200 ? q.data.data : []
  const [editing, setEditing] = useState<StockEntryOut | null>(null)
  const [deleting, setDeleting] = useState<StockEntryOut | null>(null)

  const columns: Column<StockEntryOut>[] = [
    {
      key: 'kind',
      header: 'Entry',
      render: (e) => (
        <div className="whitespace-nowrap">
          <span className="font-medium">{KIND_LABEL[e.kind] ?? e.kind}</span>
          {e.invoice_no ? (
            <div className="text-[11.5px] text-muted num">Invoice {e.invoice_no}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'lines',
      header: 'Lines',
      render: (e) => (
        <div className="flex flex-col">
          {e.lines.map((l, i) => (
            <span key={i} className="num">
              {lineText(l)}
              {l.note ? <span className="text-muted"> · {l.note}</span> : null}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: 'cost',
      header: 'Amount ₹',
      numeric: true,
      render: (e) =>
        e.payment_amount != null ? (
          <span title={e.payment_label ?? undefined}>
            <Money exact value={n(e.payment_amount)} bare />
          </span>
        ) : (
          <span className="text-muted">{e.kind === 'ac4' ? '—' : ''}</span>
        ),
    },
    {
      key: 'by',
      header: 'Recorded',
      render: (e) => (
        <span className="text-muted text-[12px] whitespace-nowrap">
          {e.created_by_name ?? '—'} ·{' '}
          {new Date(e.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (e) => <RowActions onEdit={() => setEditing(e)} onDelete={() => setDeleting(e)} />,
    },
  ]

  return (
    <>
      <Listing
        loading={q.isLoading}
        rows={rows}
        columns={columns}
        rowKey={(e) => e.entry_id}
        empty="No purchase entries on this date."
      />
      {editing ? (
        <PurchaseEdit
          key={editing.entry_id}
          entry={editing}
          onClose={() => setEditing(null)}
          onDone={refresh}
        />
      ) : null}
      <DeleteDialog
        open={!!deleting}
        title="Delete purchase entry"
        what={deleting ? `${KIND_LABEL[deleting.kind]}: ${deleting.lines.map(lineText).join(', ')}.` : ''}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(
            deleteStockEntryV1StockEntriesEntryIdDeletePost(deleting!.entry_id, { reason }),
          )
          if (res.status === 204) await refresh()
          return res
        }}
      />
    </>
  )
}

function PurchaseEdit({
  entry,
  onClose,
  onDone,
}: {
  entry: StockEntryOut
  onClose: () => void
  onDone: () => Promise<unknown>
}) {
  const [date, setDate] = useState(entry.business_date)
  const [invoice, setInvoice] = useState(entry.invoice_no ?? '')
  // The purchase amount (taken from a vendor's balance); older entries had a payment instead.
  const initialCost = entry.purchase_vendor_id ? String(Number(entry.payment_amount ?? 0)) : ''
  const [cost, setCost] = useState(initialCost)
  const initialGst = String(Number(entry.purchase_gst_amount ?? 0))
  const [gst, setGst] = useState(initialGst)
  const vendorsQuery = useListVendorsV1VendorsGet({ active: 'true' }, { query: { enabled: entry.kind === 'ac4' } })
  const vendors: VendorOut[] = vendorsQuery.data?.status === 200 ? vendorsQuery.data.data : []
  const [vendorPick, setVendorPick] = useState('')
  const vendorId =
    vendorPick ||
    entry.purchase_vendor_id ||
    (vendors.find((v) => /\bioc\b|indian oil/i.test(v.name)) ?? vendors[0])?.id ||
    ''
  const [qty, setQty] = useState(entry.lines.map((l) => String(l.qty)))
  const [notes, setNotes] = useState(entry.lines.map((l) => l.note ?? ''))
  const [costs, setCosts] = useState(entry.lines.map((l) => (l.cost == null ? '' : String(Number(l.cost)))))

  return (
    <EditDialog
      open
      title={`Edit ${KIND_LABEL[entry.kind] ?? entry.kind}`}
      onClose={onClose}
      onSave={async (reason) => {
        const lines = entry.lines
          .map((l, i) => ({
            cylinder_type_id: l.cylinder_type_id ?? null,
            accessory_id: l.accessory_id ?? null,
            condition: l.condition ?? null,
            qty: Number(qty[i]) || 0,
            note: notes[i].trim() || null,
            cost: entry.kind === 'ac4' && costs[i].trim() !== '' ? Number(costs[i]) : null,
          }))
          .filter((l) => l.qty > 0)
        if (lines.length === 0)
          return { status: 400, data: { detail: 'Every line is 0 — use Delete instead.' } }
        if (lines.some((l) => l.cost != null) && lines.some((l) => l.cost == null))
          return { status: 400, data: { detail: 'Type the bill amount of every item, or of none.' } }
        const costChanged = entry.kind === 'ac4' && (
          cost.trim() !== initialCost ||
          (Number(gst) || 0) !== Number(initialGst) ||
          (Number(cost) > 0 && vendorId !== (entry.purchase_vendor_id ?? ''))
        )
        const res = await asResult(
          editStockEntryV1StockEntriesEntryIdPut(entry.entry_id, {
            reason,
            business_date: date,
            invoice_no: entry.kind === 'ac4' ? invoice.trim() || null : null,
            lines,
            ...(costChanged
              ? {
                  purchase_amount: Number(cost) || 0,
                  purchase_gst_amount: Number(gst) || 0,
                  purchase_vendor_id: vendorId || null,
                }
              : {}),
          } as never),
        )
        if (res.status === 200) await onDone()
        return res
      }}
    >
      <div className={cn('grid gap-3', entry.kind === 'ac4' && 'grid-cols-2')}>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {entry.kind === 'ac4' ? (
          <Field label="IOC invoice no.">
            <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} maxLength={50} />
          </Field>
        ) : null}
      </div>
      {entry.kind === 'ac4' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Purchase amount ₹">
            <Input
              type="number"
              min={0}
              className="num text-right"
              placeholder="0"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </Field>
          <Field label="GST in it ₹">
            <Input
              type="number"
              min={0}
              className="num text-right"
              aria-label="Correct GST in the purchase"
              value={gst}
              onChange={(e) => setGst(e.target.value)}
            />
          </Field>
        </div>
      ) : null}
      {entry.kind === 'ac4' ? (
        <Field label="Taken from the money with">
          <Select value={vendorId} onChange={(e) => setVendorPick(e.target.value)}>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} — balance ₹{Number(v.balance).toLocaleString('en-IN')}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {entry.lines.map((l, i) => (
        <div key={i} className={cn('grid gap-2 items-end', entry.kind === 'ac4' ? 'grid-cols-[1fr_80px_110px]' : 'grid-cols-[1fr_90px]')}>
          <Field label={`${l.label}${l.condition ? ` (${l.condition})` : ''}`}>
            <Input
              value={notes[i]}
              placeholder="Note"
              onChange={(e) => setNotes((ns) => ns.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </Field>
          <Field label="Qty">
            <Input
              type="number"
              min={0}
              className="num text-right"
              value={qty[i]}
              onChange={(e) => setQty((qs) => qs.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </Field>
          {entry.kind === 'ac4' ? (
            <Field label="Bill ₹, no GST">
              <Input
                type="number"
                min={0}
                className="num text-right"
                aria-label={`Correct bill amount of ${l.label}`}
                value={costs[i]}
                onChange={(e) => setCosts((cs) => cs.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </Field>
          ) : null}
        </div>
      ))}
      <p className="text-[11.5px] text-muted">Set a line to 0 to remove it.</p>
    </EditDialog>
  )
}

// ------------------------------------------------------------------ expenses

const routeInvoice = (e: ExpenseOut) => {
  const m = /^route · invoice (.+)$/.exec(e.note ?? '')
  return m ? m[1] : null
}

function ExpensesTab({ date }: { date: string }) {
  const refresh = useRefresh()
  const q = useListExpensesV1ExpensesGet({ date })
  const rows: ExpenseOut[] = q.data?.status === 200 ? q.data.data : []
  const [editing, setEditing] = useState<ExpenseOut | null>(null)
  const [deleting, setDeleting] = useState<ExpenseOut | null>(null)

  const columns: Column<ExpenseOut>[] = [
    { key: 'item', header: 'Item', render: (e) => <span className="font-medium">{e.item_name}</span> },
    { key: 'amount', header: 'Amount ₹', numeric: true, render: (e) => <Money exact value={n(e.amount)} bare /> },
    { key: 'method', header: 'Paid by', render: (e) => <span className="capitalize">{e.method}</span> },
    { key: 'boy', header: 'Delivery person', render: (e) => e.delivery_name ?? dash },
    { key: 'note', header: 'Note', render: (e) => <span className="text-muted">{e.note || '—'}</span> },
    {
      key: 'actions',
      header: '',
      render: (e) => {
        const inv = routeInvoice(e)
        return (
          <RowActions
            onEdit={() => setEditing(e)}
            onDelete={() => setDeleting(e)}
            lockedNote={inv ? `Part of invoice ${inv} — edit the invoice` : undefined}
          />
        )
      },
    },
  ]

  return (
    <>
      <Listing loading={q.isLoading} rows={rows} columns={columns} rowKey={(e) => e.id} empty="No expenses on this date." />
      {editing ? (
        <ExpenseEditDialog key={editing.id} expense={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
      <DeleteDialog
        open={!!deleting}
        title="Delete expense"
        what={deleting ? `${deleting.item_name} · ₹${n(deleting.amount)}.` : ''}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(deleteExpenseV1ExpensesExpenseIdDeletePost(deleting!.id, { reason }))
          if (res.status === 204) await refresh()
          return res
        }}
      />
    </>
  )
}

// ------------------------------------------------------------------ deposits

function DepositsTab({ date }: { date: string }) {
  const refresh = useRefresh()
  const q = useListTransfersV1TransfersGet({ start: date, end: date })
  const rows: TransferOut[] = q.data?.status === 200 ? q.data.data : []
  const [editing, setEditing] = useState<TransferOut | null>(null)
  const [deleting, setDeleting] = useState<TransferOut | null>(null)

  const columns: Column<TransferOut>[] = [
    {
      key: 'route',
      header: 'From → to',
      render: (t) => (
        <span className="whitespace-nowrap">
          {t.source_label} <span className="text-muted">→</span> {t.dest_label}
        </span>
      ),
    },
    { key: 'amount', header: 'Amount ₹', numeric: true, render: (t) => <Money exact value={n(t.amount)} bare /> },
    { key: 'method', header: 'Method', render: (t) => <span className="capitalize">{t.method}</span> },
    { key: 'note', header: 'Note', render: (t) => <span className="text-muted">{t.note || '—'}</span> },
    {
      key: 'actions',
      header: '',
      render: (t) =>
        t.sale_id ? (
          <Link
            to={`/corrections?tab=invoices&date=${t.business_date}`}
            className="text-[12px] font-medium text-navy hover:text-orange whitespace-nowrap"
            title="Made by a sale — edit that invoice"
          >
            From {t.note?.match(/invoice (.+)$/)?.[1] ? `invoice ${t.note.match(/invoice (.+)$/)![1]}` : 'a sale'}
          </Link>
        ) : t.source_kind === 'goods_returned' ? (
          <Link to="/returns" className="text-[12px] font-medium text-navy hover:text-orange whitespace-nowrap" title="Goods sent back to a supplier — change the return">
            From a return
          </Link>
        ) : t.dest_kind === 'purchase' ? (
          <Link
            to={`/corrections?tab=purchase&date=${t.business_date}`}
            className="text-[12px] font-medium text-navy hover:text-orange whitespace-nowrap"
            title="The amount of an ac4 purchase — edit the purchase"
          >
            From a purchase
          </Link>
        ) : t.balance_entry_id ? (
          <Link
            to={`/corrections?tab=balance&date=${t.business_date}`}
            className="text-[12px] font-medium text-navy hover:text-orange whitespace-nowrap"
            title="A UPI repayment sent to the bank — edit the repayment"
          >
            From a repayment
          </Link>
        ) : (
          <RowActions onEdit={() => setEditing(t)} onDelete={() => setDeleting(t)} />
        ),
    },
  ]

  return (
    <>
      <Listing loading={q.isLoading} rows={rows} columns={columns} rowKey={(t) => t.id} empty="No deposits on this date." />
      {editing ? (
        <TransferEditDialog key={editing.id} transfer={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
      <DeleteDialog
        open={!!deleting}
        title="Delete deposit"
        what={deleting ? `${deleting.source_label} → ${deleting.dest_label} · ₹${n(deleting.amount)}.` : ''}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(deleteTransferV1TransfersTransferIdDeletePost(deleting!.id, { reason }))
          if (res.status === 204) await refresh()
          return res
        }}
      />
    </>
  )
}

function TransferEditDialog({
  transfer,
  onClose,
  onDone,
}: {
  transfer: TransferOut
  onClose: () => void
  onDone: () => Promise<unknown>
}) {
  const [date, setDate] = useState(transfer.business_date)
  const [amount, setAmount] = useState(String(n(transfer.amount)))
  const [method, setMethod] = useState(transfer.method)
  const [note, setNote] = useState(transfer.note ?? '')

  return (
    <EditDialog
      open
      title={`Edit deposit · ${transfer.source_label} → ${transfer.dest_label}`}
      onClose={onClose}
      onSave={async (reason) => {
        const res = await asResult(
          editTransferV1TransfersTransferIdPut(transfer.id, {
            reason,
            business_date: date,
            amount: Number(amount),
            method,
            note: note.trim() || null,
          }),
        )
        if (res.status === 204) await onDone()
        return res
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Amount ₹">
          <Input type="number" min={0} className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      </div>
      <Field label="Method">
        <Select aria-label="Method" value={method} onChange={(e) => setMethod(e.target.value)}>
          {[...new Set([...METHODS, transfer.method])].map((m) => (
            <option key={m} value={m}>
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note">
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>
      <p className="text-[11.5px] text-muted">To change where the money went, delete this and record it again.</p>
    </EditDialog>
  )
}

// ------------------------------------------------------------------ balance entries

function BalanceTab({ date }: { date: string }) {
  const refresh = useRefresh()
  const q = useListBalanceEntriesV1BalanceEntriesGet({ date })
  const rows: BalanceEntryOut[] = q.data?.status === 200 ? q.data.data : []
  const [editing, setEditing] = useState<BalanceEntryOut | null>(null)
  const [deleting, setDeleting] = useState<BalanceEntryOut | null>(null)

  const columns: Column<BalanceEntryOut>[] = [
    {
      key: 'party',
      header: 'Party',
      render: (b) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {b.party_name}
          {b.party_kind === 'customer' ? (
            <span className="rounded-full bg-surface px-[7px] py-[2px] text-[10px] font-semibold text-muted">
              Customer
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'kind',
      header: 'Type',
      render: (b) => (
        <span className={cn('font-medium', b.kind === 'repayment' || b.kind === 'return' ? 'text-ok' : 'text-bad')}>
          {b.kind === 'repayment'
            ? `Repaid · ${(b.method ?? 'cash').toUpperCase()}`
            : b.kind === 'write_off'
              ? 'Bad debt'
              : b.kind === 'return'
                ? 'Goods returned'
                : 'Owes'}
        </span>
      ),
    },
    { key: 'amount', header: 'Amount ₹', numeric: true, render: (b) => <Money exact value={n(b.amount)} bare /> },
    { key: 'note', header: 'Note', render: (b) => <span className="text-muted">{b.note || '—'}</span> },
    {
      key: 'actions',
      header: '',
      render: (b) => (
        <RowActions
          onEdit={() => setEditing(b)}
          onDelete={() => setDeleting(b)}
          lockedNote={
            b.kind === 'return'
              ? 'From a return — change it on the Goods Returned page'
              : b.invoice_no
                ? `From invoice ${b.invoice_no} — edit the invoice`
                : undefined
          }
        />
      ),
    },
  ]

  const call = (b: BalanceEntryOut) =>
    b.party_kind === 'delivery'
      ? {
          edit: editDeliveryBalanceV1DeliveryBalancesEntryIdPut,
          del: deleteDeliveryBalanceV1DeliveryBalancesEntryIdDeletePost,
        }
      : {
          edit: editCustomerBalanceV1CustomerBalancesEntryIdPut,
          del: deleteCustomerBalanceV1CustomerBalancesEntryIdDeletePost,
        }

  return (
    <>
      <Listing
        loading={q.isLoading}
        rows={rows}
        columns={columns}
        rowKey={(b) => b.id}
        empty="No balance entries on this date."
      />
      {editing ? (
        <BalanceEditDialog
          key={editing.id}
          entry={editing}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            const res = await asResult(call(editing).edit(editing.id, body as never))
            if (res.status === 204) await refresh()
            return res
          }}
        />
      ) : null}
      <DeleteDialog
        open={!!deleting}
        title="Delete balance entry"
        what={deleting ? `${deleting.party_name} · ${deleting.kind} · ₹${n(deleting.amount)}.` : ''}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(call(deleting!).del(deleting!.id, { reason }))
          if (res.status === 204) await refresh()
          return res
        }}
      />
    </>
  )
}

function BalanceEditDialog({
  entry,
  onClose,
  onSave,
}: {
  entry: BalanceEntryOut
  onClose: () => void
  onSave: (body: object) => Promise<ApiResult>
}) {
  const [date, setDate] = useState(entry.entry_date)
  const [amount, setAmount] = useState(String(n(entry.amount)))
  const [method, setMethod] = useState(entry.method ?? 'cash')
  const [note, setNote] = useState(entry.note ?? '')
  const repayment = entry.kind === 'repayment'
  // Changed to UPI, or sent to another account: the bank has to be told about it.
  const wasUpi = entry.method === 'upi'
  const accountsQuery = useListBankAccountsV1BankAccountsGet({ active: 'true' }, { query: { enabled: repayment } })
  const accounts: BankAccountOut[] = accountsQuery.data?.status === 200 ? accountsQuery.data.data : []
  const [accountPick, setAccountPick] = useState<string | null>(null)
  const upiAccount = accountPick ?? (wasUpi ? '' : (accounts[0]?.id ?? ''))

  return (
    <EditDialog
      open
      title={`Edit ${repayment ? 'repayment' : entry.kind === 'write_off' ? 'bad debt' : 'charge'} · ${entry.party_name}`}
      onClose={onClose}
      onSave={(reason) =>
        onSave({
          reason,
          entry_date: date,
          amount: Number(amount),
          method: repayment ? method : null,
          upi_account_id: repayment && method === 'upi' && upiAccount ? upiAccount : null,
          note: note.trim() || null,
        })
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Amount ₹">
          <Input type="number" min={0} className="num text-right" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      </div>
      {repayment ? (
        <Field label="Paid by">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
          </Select>
        </Field>
      ) : null}
      {repayment && method === 'upi' ? (
        <Field label="Went into">
          <Select aria-label="UPI went into" value={upiAccount} onChange={(e) => setAccountPick(e.target.value)}>
            <option value="">{wasUpi ? 'Same as before' : 'Keep in cashier box'}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.bank_name} · {a.account_type}
                {a.label ? ` (${a.label})` : ''}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Note">
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} />
      </Field>
    </EditDialog>
  )
}

