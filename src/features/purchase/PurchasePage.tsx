import { useQueryClient } from '@tanstack/react-query'
import { Check, FileText, PackagePlus, PackageX, Plus, RotateCcw, Wallet, X, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useListStockEntriesV1StockEntriesGet } from '@/api/generated/corrections/corrections'
import {
  useStockAc4V1StockAc4Post,
  useStockErvV1StockErvPost,
  useStockOverviewV1StockOverviewGet,
  useStockReturnV1StockReturnPost,
} from '@/api/generated/stock/stock'
import { useListAccessoriesV1AccessoriesGet } from '@/api/generated/accessories/accessories'
import { useListVendorsV1VendorsGet } from '@/api/generated/banking/banking'
import type {
  AccessoryOut,
  CylinderStockRow,
  StockEntryOut,
  VendorOut,
} from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/cn'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'
import { ItemCostNote } from './ItemCostNote'
import { itemCostProblem } from './itemCost'

const today = todayISO
const num = (v: string | undefined) => Number(v) || 0
const rupees = (v: string | number) => `₹${Number(v).toLocaleString('en-IN')}`

/** A product choice in a dropdown. `id` encodes kind + condition so lines stay distinct. */
interface Product {
  id: string
  label: string
  inStock: number
  /** What the dropdown shows after the name, e.g. "opening stock 341". */
  stockText?: string
  cylinderTypeId?: string
  accessoryId?: string
  condition?: 'full' | 'empty'
}

interface Line {
  product: Product
  qty: number
  note: string
  /** ac4: this item's amount on the bill, before GST; blank when not split. */
  cost: string
}

export function PurchasePage() {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(today())
  // The IOC invoice the next ac4 entry belongs to.
  const [invoice, setInvoice] = useState('')
  // What the purchase cost, taken from the vendor's balance (blank = not known yet).
  const [payAmount, setPayAmount] = useState('')
  const [payGst, setPayGst] = useState('') // the GST inside that amount, to be claimed
  const [payVendor, setPayVendor] = useState('')
  // After a save: how much was taken and what is left.
  const [notice, setNotice] = useState<string | null>(null)
  const vendorsQuery = useListVendorsV1VendorsGet({ active: 'true' })
  const vendors: VendorOut[] = vendorsQuery.data?.status === 200 ? vendorsQuery.data.data : []
  // Default to the IOC vendor when there is one.
  const vendorId =
    payVendor || (vendors.find((v) => /\bioc\b|indian oil/i.test(v.name)) ?? vendors[0])?.id || ''

  const overviewQuery = useStockOverviewV1StockOverviewGet({ date })
  const accessoriesQuery = useListAccessoriesV1AccessoriesGet()
  const ac4Key = useSaveKey()
  const ac4Mutation = useStockAc4V1StockAc4Post({ request: ac4Key.request })
  const ervKey = useSaveKey()
  const returnKey = useSaveKey()
  const ervMutation = useStockErvV1StockErvPost({ request: ervKey.request })
  const returnMutation = useStockReturnV1StockReturnPost({ request: returnKey.request })

  const overview = overviewQuery.data?.status === 200 ? overviewQuery.data.data : null
  const cylinders: CylinderStockRow[] = overview?.cylinders ?? []
  const accessories: AccessoryOut[] = (
    accessoriesQuery.data?.status === 200 ? accessoriesQuery.data.data : []
  ).filter((a) => a.is_active)
  const accRow = (id: string) => overview?.accessories.find((a) => a.accessory_id === id)
  const accClosing = (id: string) => accRow(id)?.closing ?? 0

  const fullCylinders: Product[] = cylinders.map((c) => ({
    id: `full:${c.cylinder_type_id}`,
    label: `${c.label} (${c.code}) · Full`,
    inStock: c.full_closing,
    cylinderTypeId: c.cylinder_type_id,
    condition: 'full',
  }))
  const emptyCylinders: Product[] = cylinders.map((c) => ({
    id: `empty:${c.cylinder_type_id}`,
    label: `${c.label} (${c.code}) · Empty`,
    inStock: c.empty_closing,
    cylinderTypeId: c.cylinder_type_id,
    condition: 'empty',
  }))
  const accessoryProducts: Product[] = accessories.map((a) => ({
    id: `acc:${a.id}`,
    label: a.name,
    inStock: accClosing(a.id),
    accessoryId: a.id,
  }))
  // ac4: show the opening stock (A) for the date next to each product.
  const ac4Products: Product[] = [
    ...cylinders.map((c) => ({
      id: `full:${c.cylinder_type_id}`,
      label: c.label,
      inStock: c.full_closing,
      stockText: `opening stock ${c.full_opening}${c.full_received ? ` · received today ${c.full_received}` : ''}`,
      cylinderTypeId: c.cylinder_type_id,
      condition: 'full' as const,
    })),
    ...accessories.map((a) => ({
      id: `acc:${a.id}`,
      label: a.name,
      inStock: accClosing(a.id),
      stockText: `opening stock ${accRow(a.id)?.opening ?? 0}`,
      accessoryId: a.id,
    })),
  ]
  // erv: empties for the date — opening (A) + back from customers (B) − sent to plant (C).
  const ervProducts: Product[] = cylinders.map((c) => {
    const left = c.empty_opening + c.empty_returned_by_customers - c.empty_sent_to_plant
    const other = c.empty_closing - left // damaged / lost empties written off
    return {
      id: `empty:${c.cylinder_type_id}`,
      label: c.label,
      inStock: c.empty_closing,
      stockText:
        `opening ${c.empty_opening} + ${c.empty_returned_by_customers} from customers` +
        ` − ${c.empty_sent_to_plant} to plant = ${c.empty_closing} empties` +
        (other ? ` (${other < 0 ? other : `+${other}`} damaged / other)` : ''),
      cylinderTypeId: c.cylinder_type_id,
      condition: 'empty' as const,
    }
  })

  // Stock figures, purchase list and sheets all move after an entry.
  const invalidate = () => queryClient.invalidateQueries()

  const errorOf = (data: unknown) => {
    const detail = (data as { detail?: unknown })?.detail
    return typeof detail === 'string' ? detail : 'Could not record — check the entries.'
  }

  const paying = num(payAmount) > 0
  const payBlocked = !paying
    ? num(payGst) > 0 ? 'Enter the purchase amount too, not only its GST' : null
    : !vendorId
      ? 'Pick the vendor whose balance pays for it'
      : num(payGst) >= num(payAmount) ? 'The GST must be less than the purchase amount' : null

  const recordAc4 = async (lines: Line[]) => {
    const problem = itemCostProblem(lines)
    if (problem) return problem
    const costOf = (l: Line) => (l.cost.trim() === '' ? undefined : Number(l.cost))
    const res = await ac4Mutation.mutateAsync({
      data: {
        invoice_no: invoice.trim(),
        business_date: date,
        purchase: paying ? { amount: num(payAmount), gst_amount: num(payGst), vendor_id: vendorId } : undefined,
        cylinders: lines
          .filter((l) => l.product.cylinderTypeId)
          .map((l) => ({ cylinder_type_id: l.product.cylinderTypeId!, qty: l.qty, cost: costOf(l) })),
        accessories: lines
          .filter((l) => l.product.accessoryId)
          .map((l) => ({ accessory_id: l.product.accessoryId!, qty: l.qty, cost: costOf(l) })),
      },
    })
    if (res.status !== 201) return errorOf(res.data)
    ac4Key.renew()
    const vendor = vendors.find((v) => v.id === vendorId)
    setNotice(
      paying && vendor
        ? `Recorded. ${rupees(num(payAmount))} taken from ${vendor.name} — ${rupees(num(vendor.balance) - num(payAmount))} left.`
        : 'Recorded — no amount entered yet.',
    )
    setInvoice('')
    setPayAmount('')
    setPayGst('')
    await invalidate()
    return null
  }

  const recordErv = async (lines: Line[]) => {
    const res = await ervMutation.mutateAsync({
      data: {
        business_date: date,
        lines: lines.map((l) => ({ cylinder_type_id: l.product.cylinderTypeId!, qty: l.qty })),
      },
    })
    if (res.status !== 201) return errorOf(res.data)
    ervKey.renew()
    await invalidate()
    return null
  }

  const recordReturn = async (lines: Line[]) => {
    const res = await returnMutation.mutateAsync({
      data: {
        business_date: date,
        lines: lines.map((l) => ({
          cylinder_type_id: l.product.cylinderTypeId ?? null,
          accessory_id: l.product.accessoryId ?? null,
          condition: l.product.condition ?? null,
          qty: l.qty,
          note: l.note.trim() || null,
        })),
      },
    })
    if (res.status !== 201) return errorOf(res.data)
    returnKey.renew()
    await invalidate()
    return null
  }

  return (
    <AppShell
      title="Purchase"
      subtitle="ac4 received · erv empties to plant · return damaged or lost"
      topbarActions={
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-9 w-[150px]"
        />
      }
    >
      <EntryCard
        title="ac4 · Stock received"
        hint="Full cylinders and accessories received from the plant — adds to stock"
        icon={PackagePlus}
        action="Record ac4"
        products={ac4Products}
        renderCosts={(lines) => <ItemCostNote lines={lines} amount={num(payAmount)} gst={num(payGst)} />}
        pending={ac4Mutation.isPending}
        onRecord={recordAc4}
        blocked={invoice.trim() ? payBlocked : 'Enter the IOC invoice number first'}
        before={
          <div className="max-w-[260px]">
            <label className="block text-[12px] font-medium text-ink mb-1">
              IOC invoice no. <span className="text-bad">*</span>
            </label>
            <Input
              value={invoice}
              onChange={(e) => setInvoice(e.target.value)}
              maxLength={50}
              placeholder="e.g. 9012345678"
              className="h-9"
            />
          </div>
        }
        beforeRecord={
          <PurchaseCostBox
            amount={payAmount}
            onAmount={(v) => {
              setPayAmount(v)
              setNotice(null)
            }}
            gst={payGst}
            onGst={setPayGst}
            vendorId={vendorId}
            onVendor={setPayVendor}
            vendors={vendors}
            notice={notice}
          />
        }
        after={<PurchasesOnDate date={date} />}
      />
      <EntryCard
        title="erv · Empty return"
        hint="Empties = opening (A) + back from customers (B) − sent to plant (C)"
        icon={RotateCcw}
        action="Record erv"
        products={ervProducts}
        pending={ervMutation.isPending}
        onRecord={recordErv}
      />
      <EntryCard
        title="Return · Damaged or lost"
        hint="Cylinders or accessories that were damaged or lost — taken out of stock"
        icon={PackageX}
        action="Record return"
        products={[...fullCylinders, ...emptyCylinders, ...accessoryProducts]}
        withNote
        pending={returnMutation.isPending}
        onRecord={recordReturn}
      />
    </AppShell>
  )
}

/**
 * Dropdown line entry: pick a product, type a quantity, Add — repeat — then Record saves all
 * lines at once. `onRecord` resolves to an error message, or null on success.
 */
function EntryCard({
  title,
  hint,
  icon: Icon,
  action,
  products,
  withNote = false,
  renderCosts,
  pending,
  onRecord,
  blocked = null,
  before,
  beforeRecord,
  after,
}: {
  title: string
  hint: string
  icon: LucideIcon
  action: string
  products: Product[]
  withNote?: boolean
  /** Given for ac4: each line then takes its amount on the bill, and this is shown under them. */
  renderCosts?: (lines: Line[]) => ReactNode
  pending: boolean
  onRecord: (lines: Line[]) => Promise<string | null>
  /** Why Record can't run yet (e.g. the invoice is missing), or null. */
  blocked?: string | null
  before?: ReactNode
  /** Shown between the lines and the Record button (ac4: the payment). */
  beforeRecord?: ReactNode
  after?: ReactNode
}) {
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null)

  const selected = products.find((p) => p.id === productId)
  const canAdd = !!selected && num(qty) > 0

  const addLine = () => {
    if (!selected || num(qty) <= 0) return
    const trimmed = note.trim()
    setLines((ls) => {
      // Same product (and same reason) adds up instead of making a duplicate line.
      const i = ls.findIndex((l) => l.product.id === selected.id && l.note === trimmed)
      if (i === -1) return [...ls, { product: selected, qty: num(qty), note: trimmed, cost: '' }]
      return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + num(qty) } : l))
    })
    setProductId('')
    setQty('')
    setNote('')
    setStatus(null)
  }

  const record = async () => {
    if (lines.length === 0 || blocked) return
    const error = await onRecord(lines)
    if (error) return setStatus({ ok: false, message: error })
    setLines([])
    setStatus({ ok: true, message: 'Recorded' })
  }

  const totalQty = lines.reduce((s, l) => s + l.qty, 0)

  return (
    <Card>
      <CardHeader title={title} hint={hint} />
      <div className="px-[18px] pb-5 pt-3 flex flex-col gap-3">
        {before}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[12px] font-medium text-muted mb-1">Product</label>
            <Select value={productId} onChange={(e) => setProductId(e.target.value)} className="h-9">
              <option value="">Select product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.stockText ?? `in stock ${p.inStock}`}
                </option>
              ))}
            </Select>
            {selected ? (
              <p className="text-[12px] text-ink mt-1">
                <span className="text-muted">{selected.label}:</span>{' '}
                <span className="font-semibold num">{selected.stockText ?? `in stock ${selected.inStock}`}</span>
              </p>
            ) : null}
          </div>
          <div>
            <label className="block text-[12px] font-medium text-muted mb-1">Quantity</label>
            <Input
              type="number"
              min={1}
              className="h-9 w-[110px] num text-right"
              placeholder="0"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addLine()
              }}
            />
          </div>
          {withNote ? (
            <div className="min-w-[180px] flex-1 sm:flex-none">
              <label className="block text-[12px] font-medium text-muted mb-1">Reason</label>
              <Input
                className="h-9 w-full sm:w-[200px]"
                placeholder="Damaged / lost…"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addLine()
                }}
              />
            </div>
          ) : null}
          <Button variant="ghost" className="h-9 px-3" onClick={addLine} disabled={!canAdd}>
            <Plus size={15} /> Add
          </Button>
        </div>

        {lines.length === 0 ? (
          <p className="text-[12.5px] text-muted py-1">
            {products.length === 0
              ? 'No products yet — add cylinder types or accessories under Master Catalog.'
              : 'No lines yet. Pick a product, enter the quantity and click Add.'}
          </p>
        ) : (
          <div className="rounded-lg border border-line">
            {lines.map((l, i) => (
              <div
                key={`${l.product.id}|${l.note}`}
                className="flex items-center justify-between gap-3 px-3 py-2 border-b border-line last:border-0"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-ink truncate">{l.product.label}</div>
                  {l.note ? <div className="text-[11.5px] text-muted truncate">{l.note}</div> : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className="num font-display font-bold text-ink">{l.qty}</span>
                  {renderCosts ? (
                    <Input
                      type="number"
                      min={0}
                      className="h-8 w-[130px] num text-right"
                      placeholder="Bill ₹, no GST"
                      aria-label={`Bill amount of ${l.product.label} before GST`}
                      value={l.cost}
                      onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))}
                    />
                  ) : null}
                  <Button
                    variant="ghost"
                    className="h-8 px-2"
                    aria-label={`Remove ${l.product.label}`}
                    onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                  >
                    <X size={15} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {lines.length > 0 ? renderCosts?.(lines) : null}
        {beforeRecord}

        <div className="flex items-center justify-between gap-3">
          <div className="text-[12.5px]">
            {status ? (
              <span
                className={cn('inline-flex items-center gap-1.5', status.ok ? 'text-ok' : 'text-bad')}
                role="status"
              >
                {status.ok ? <Check size={15} /> : null}
                {status.message}
              </span>
            ) : lines.length > 0 ? (
              <span className="text-muted num">
                {lines.length} line{lines.length === 1 ? '' : 's'} · {totalQty} total
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {blocked && lines.length > 0 ? (
              <span className="text-[12.5px] text-bad">{blocked}</span>
            ) : null}
            <Button
              variant="primary"
              className="h-9"
              onClick={record}
              disabled={pending || lines.length === 0 || !!blocked}
            >
              <Icon size={16} />
              {pending ? 'Recording…' : action}
            </Button>
          </div>
        </div>
        {after}
      </div>
    </Card>
  )
}

/** The ac4 entries recorded for the date, grouped under their IOC invoice. */
function PurchasesOnDate({ date }: { date: string }) {
  const q = useListStockEntriesV1StockEntriesGet({ date })
  const entries: StockEntryOut[] = (q.data?.status === 200 ? q.data.data : []).filter(
    (e) => e.kind === 'ac4',
  )
  if (entries.length === 0) return null
  return (
    <div className="rounded-xl border border-line">
      <div className="px-3 pt-2.5 pb-1 text-[12.5px] font-semibold text-ink">Purchases on this date</div>
      {entries.map((e) => (
        <div key={e.entry_id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 border-t border-line">
          <span className="inline-flex items-center gap-1.5 font-semibold text-navy text-[13px]">
            <FileText size={14} /> Invoice {e.invoice_no ?? '—'}
          </span>
          <span className="text-[13px] text-ink num">
            {e.lines.map((l) => `${l.label} × ${l.qty}`).join(' · ')}
          </span>
          {e.payment_amount != null ? (
            <span className="inline-flex items-center gap-1 text-[12.5px] text-ok font-medium num">
              <Wallet size={13} /> {rupees(e.payment_amount)} ·{' '}
              {e.purchase_vendor_id
                ? `from ${e.payment_label?.split(' → ')[0] ?? 'vendor'} balance`
                : e.payment_label}
            </span>
          ) : (
            <span className="text-[12.5px] text-muted">No amount entered</span>
          )}
          <span className="text-[11.5px] text-muted ml-auto">
            {e.created_by_name ?? ''} ·{' '}
            {new Date(e.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * ac4: what this purchase cost. It is taken from the money already deposited with the vendor
 * (IOC), so nothing leaves the cashier box or a bank here. Shows the balance before and after.
 */
function PurchaseCostBox({
  amount,
  onAmount,
  gst,
  onGst,
  vendorId,
  onVendor,
  vendors,
  notice,
}: {
  amount: string
  onAmount: (v: string) => void
  gst: string
  onGst: (v: string) => void
  vendorId: string
  onVendor: (v: string) => void
  vendors: VendorOut[]
  notice: string | null
}) {
  const cost = num(amount)
  const vendor = vendors.find((v) => v.id === vendorId)
  const balance = num(vendor?.balance)
  const after = balance - cost
  const label = 'block text-[12px] font-medium text-muted mb-1'
  return (
    <div className="rounded-xl border border-line bg-surface/60 p-3">
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink mb-2">
        <Wallet size={14} className="text-orange" /> Purchase amount
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className={label}>Amount ₹</label>
          <Input
            type="number"
            min={0}
            className="h-9 w-[140px] num text-right"
            placeholder="0"
            aria-label="Purchase amount"
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
          />
        </div>
        <div>
          <label className={label}>GST in it ₹ (from the bill)</label>
          <Input
            type="number"
            min={0}
            className="h-9 w-[140px] num text-right"
            placeholder="0"
            aria-label="GST in the purchase amount"
            value={gst}
            onChange={(e) => onGst(e.target.value)}
          />
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className={label}>Taken from the money with</label>
          <Select value={vendorId} onChange={(e) => onVendor(e.target.value)} className="h-9" aria-label="Vendor">
            {vendors.length === 0 ? <option value="">No vendors — add one in Banking</option> : null}
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} — balance {rupees(v.balance)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {cost > 0 && vendor ? (
        <p className={cn('text-[12px] mt-2 num', after < 0 ? 'text-bad font-medium' : 'text-ink')}>
          {vendor.name} balance {rupees(balance)} − {rupees(cost)} = {rupees(after)} left after this purchase.
          {after < 0
            ? ` Not enough with ${vendor.name}: short by ${rupees(-after)} — deposit more on the Deposits page.`
            : ''}
        </p>
      ) : (
        <p className="text-[11.5px] mt-2 text-muted">
          Leave blank if you don't have the amount yet — only the stock is recorded; add it later in
          Corrections.
        </p>
      )}
      {notice ? (
        <p role="status" className="text-[12px] mt-1.5 text-ok font-medium num inline-flex items-center gap-1">
          <Check size={13} /> {notice}
        </p>
      ) : null}
    </div>
  )
}
