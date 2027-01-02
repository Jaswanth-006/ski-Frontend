import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Loader2, Pencil, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  createSaleV1SalesPost,
  editSaleV1SalesSaleIdEditPost,
  useGetSaleV1SalesSaleIdGet,
} from '@/api/generated/sales/sales'
import { useGetPricesV1PricesGet } from '@/api/generated/pricing/pricing'
import { useListDeliveryOtherSalesV1DeliveryOtherSalesGet } from '@/api/generated/delivery-other-sales/delivery-other-sales'
import { useListExpenseItemsV1ExpenseItemsGet } from '@/api/generated/catalog/catalog'
import { useListCustomersV1CustomersGet } from '@/api/generated/customers/customers'
import { useListUsersV1UsersGet } from '@/api/generated/users/users'
import {
  useListBankAccountsV1BankAccountsGet,
  useListVendorsV1VendorsGet,
} from '@/api/generated/banking/banking'
import type {
  BankAccountOut,
  CustomerOut,
  ExpenseItemOut,
  PriceOut,
  SaleLineOut,
  UserOut,
  VendorOut,
} from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/cn'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'

const NOTES = [500, 200, 100, 50, 20, 10, 1]
const today = todayISO
const num = (v: string | undefined) => Number(v ?? '') || 0
// Whole paise, so browser floats (979.1 × 3 = 2937.2999…) match the server's sums.
const paise = (n: number) => Math.round(n * 100) / 100

type PartyKind = 'delivery' | 'customer'
interface ExpenseRow {
  itemId: string
  amount: string
}

/** ?edit=<sale id> corrects a posted sale: the form is pre-filled and saving replaces it. */
export function SalesEntryPage() {
  const [search] = useSearchParams()
  const editId = search.get('edit') ?? ''
  // A form of its own per sale: leaving Edit must not leave that sale's figures in a new one.
  return <SaleForm key={editId || 'new'} editId={editId} />
}

function SaleForm({ editId }: { editId: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const isEdit = !!editId
  const [editReason, setEditReason] = useState('')
  const [loadedEditId, setLoadedEditId] = useState('')
  const [pendingOnline, setPendingOnline] = useState(0)
  const [date, setDate] = useState(today())
  const [partyKind, setPartyKind] = useState<PartyKind>('delivery')
  const [driverId, setDriverId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [invoiceNo, setInvoiceNo] = useState('')
  // Cylinder lines, in the order they were added from the dropdown.
  const [lineIds, setLineIds] = useState<string[]>([])
  const [pickId, setPickId] = useState('')
  const [pickQty, setPickQty] = useState('')
  const [qty, setQty] = useState<Record<string, string>>({})
  const [empties, setEmpties] = useState<Record<string, string>>({})
  const [damaged, setDamaged] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [upi, setUpi] = useState('')
  // Where the money went: the UPI's bank account ('box' = it stays in the cashier box) and the
  // vendor the online payment went to. Empty = the default below.
  const [upiAccount, setUpiAccount] = useState('')
  const [onlineVendor, setOnlineVendor] = useState('')
  const [onlineQty, setOnlineQty] = useState<Record<string, string>>({})
  const [expenseRows, setExpenseRows] = useState<ExpenseRow[]>([])
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  const isDelivery = partyKind === 'delivery'

  const pricesQuery = useGetPricesV1PricesGet({ date })
  const driversQuery = useListUsersV1UsersGet({ role: 'delivery', active: true })
  const customersQuery = useListCustomersV1CustomersGet()
  const otherSalesQuery = useListDeliveryOtherSalesV1DeliveryOtherSalesGet({ on_date: date, include_inactive: true })
  const itemsQuery = useListExpenseItemsV1ExpenseItemsGet({ active: 'true' })
  const accountsQuery = useListBankAccountsV1BankAccountsGet({ active: 'true' })
  const vendorsQuery = useListVendorsV1VendorsGet({ active: 'true' })
  const accounts: BankAccountOut[] = accountsQuery.data?.status === 200 ? accountsQuery.data.data : []
  const vendors: VendorOut[] = vendorsQuery.data?.status === 200 ? vendorsQuery.data.data : []
  const upiTo = upiAccount || accounts[0]?.id || 'box'
  const onlineTo =
    onlineVendor || (vendors.find((v) => /\bioc\b|indian oil/i.test(v.name)) ?? vendors[0])?.id || ''

  const saleQuery = useGetSaleV1SalesSaleIdGet(editId, { query: { enabled: isEdit } })
  const editSale = saleQuery.data?.status === 200 ? saleQuery.data.data : null

  const otherSales = otherSalesQuery.data?.status === 200 ? otherSalesQuery.data.data : []
  const boyExtra = isDelivery
    ? Number(otherSales.find((o) => o.delivery_id === driverId)?.amount_per_cylinder ?? 0)
    : 0

  const priced: PriceOut[] = (
    pricesQuery.data?.status === 200 ? pricesQuery.data.data : []
  ).filter((p) => p.unit_price != null)
  // Only the cylinders added as lines take part in the sale.
  const lines: PriceOut[] = lineIds
    .map((id) => priced.find((p) => p.cylinder_type_id === id))
    .filter((p): p is PriceOut => p !== undefined)
  const unpriced = pricesQuery.isLoading
    ? []
    : lineIds.filter((id) => !priced.some((p) => p.cylinder_type_id === id))
  const labelOf = (id: string) => editSale?.lines.find((l) => l.cylinder_type_id === id)?.label ?? 'A cylinder'
  const activeDrivers: UserOut[] = driversQuery.data?.status === 200 ? driversQuery.data.data : []
  // A sale being edited keeps its delivery boy in the list even if he has been deactivated.
  const drivers: UserOut[] =
    editSale?.delivery_id && !activeDrivers.some((d) => d.id === editSale.delivery_id)
      ? [
          ...activeDrivers,
          {
            id: editSale.delivery_id,
            name: `${editSale.party_name} (inactive)`,
            phone: '',
            role: 'delivery',
            is_active: false,
          } as UserOut,
        ]
      : activeDrivers
  const customers: CustomerOut[] = customersQuery.data?.status === 200 ? customersQuery.data.data : []
  const items: ExpenseItemOut[] = itemsQuery.data?.status === 200 ? itemsQuery.data.data : []

  const revenue = useMemo(
    () =>
      lines.reduce(
        (sum, p) => sum + num(qty[p.cylinder_type_id]) * (Number(p.unit_price) + boyExtra),
        0,
      ),
    [lines, qty, boyExtra],
  )
  const cashTotal = useMemo(() => NOTES.reduce((sum, n) => sum + n * num(notes[n]), 0), [notes])
  // Online is billed per cylinder: count them and the amount works itself out.
  const onlineAmount = useMemo(
    () =>
      lines.reduce(
        (sum, p) => sum + num(onlineQty[p.cylinder_type_id]) * (Number(p.unit_price) + boyExtra),
        0,
      ),
    [lines, onlineQty, boyExtra],
  )
  const settled = cashTotal + num(upi) // cash + upi handed in
  // Whatever isn't paid becomes the balance the boy / customer owes — worked out, not typed.
  // Route expenses (delivery sales): spent by the boy out of this collection.
  const routeExpenses = isDelivery
    ? expenseRows.filter((r) => r.itemId && num(r.amount) > 0)
    : []
  const expensesTotal = routeExpenses.reduce((s, r) => s + num(r.amount), 0)
  const balance = Math.max(
    0,
    paise(revenue - settled - onlineAmount - expensesTotal),
  )
  // full sale = cash + upi + online + route expenses + balance
  const collected = settled + onlineAmount + expensesTotal + balance
  const cylindersSold = lines.reduce((s, p) => s + num(qty[p.cylinder_type_id]), 0)
  // Only an overpayment can leave the sale unbalanced now.
  const reconciled = revenue > 0 && Math.abs(collected - revenue) < 0.005
  const difference = collected - revenue
  const invoice = invoiceNo.trim()
  const onlineOver = lines.some((p) => num(onlineQty[p.cylinder_type_id]) > num(qty[p.cylinder_type_id]))
  // The online part of an edited sale must be entered again; leaving it out would turn it into a due.
  const onlineMissing = pendingOnline > 0 && Math.abs(onlineAmount - pendingOnline) >= 0.005
  const blocker =
    isEdit && editSale?.status === 'cancelled'
      ? 'This sale is already cancelled'
      : unpriced.length > 0
      ? `${labelOf(unpriced[0])} has no price on this date. Set its price or take it out.`
      : cylindersSold === 0
      ? 'Add at least one cylinder'
      : isDelivery && !driverId
        ? 'Select a delivery person'
        : !isDelivery && !customerId
          ? 'Select a customer'
          : !invoice
            ? 'Enter the invoice number'
            : onlineOver
              ? 'Online is more than the quantity'
            : onlineMissing
              ? 'Enter the online cylinders again'
            : isDelivery && expenseRows.some((r) => num(r.amount) > 0 && !r.itemId)
              ? 'Pick the item for each expense'
            : !reconciled
              ? 'Payment is more than the sale'
              : isEdit && editReason.trim().length < 3
                ? 'Say why you are changing this sale'
                : null

  // Fill the form once from the sale being edited.
  useEffect(() => {
    if (!editSale || loadedEditId === editSale.id) return
    setLoadedEditId(editSale.id)
    setDate(editSale.business_date)
    setPartyKind(editSale.party_kind === 'customer' ? 'customer' : 'delivery')
    setDriverId(editSale.delivery_id ?? '')
    setCustomerId(editSale.customer_id ?? '')
    setInvoiceNo(editSale.invoice_no ?? '')
    const perLine = (pick: (l: SaleLineOut) => number) =>
      Object.fromEntries(
        editSale.lines.filter((l) => pick(l) > 0).map((l) => [l.cylinder_type_id, String(pick(l))]),
      )
    setLineIds(editSale.lines.map((l) => l.cylinder_type_id))
    setQty(perLine((l) => l.qty))
    setEmpties(
      // The usual number stays blank, so it follows when the quantity is corrected.
      Object.fromEntries(
        editSale.lines
          .filter((l) => l.empty_qty !== l.qty - l.damaged_qty)
          .map((l) => [l.cylinder_type_id, String(l.empty_qty)]),
      ),
    )
    setDamaged(perLine((l) => l.damaged_qty))
    setNotes(
      Object.fromEntries(
        (editSale.denominations ?? []).map((d) => [d.note_value, String(d.note_count)]),
      ),
    )
    setUpi(Number(editSale.upi_total) ? String(Number(editSale.upi_total)) : '')
    setUpiAccount(editSale.upi_account_id ?? (Number(editSale.upi_total) ? 'box' : ''))
    setOnlineVendor(editSale.online_vendor_id ?? '')
    setOnlineQty({})
    setPendingOnline(Number(editSale.online_total))
    setExpenseRows(
      (editSale.expenses ?? []).map((e) => ({ itemId: e.item_id, amount: String(Number(e.amount)) })),
    )
    setResult(null)
  }, [editSale, loadedEditId])

  // Online is stored as an amount; with one cylinder line it maps back to a cylinder count.
  useEffect(() => {
    if (!pendingOnline || lines.length !== 1 || otherSalesQuery.isLoading) return
    const unit = Number(lines[0].unit_price) + boyExtra
    const count = pendingOnline / unit
    if (unit > 0 && Math.abs(count - Math.round(count)) < 1e-6) {
      setOnlineQty({ [lines[0].cylinder_type_id]: String(Math.round(count)) })
      setPendingOnline(0)
    }
  }, [pendingOnline, lines, boyExtra, otherSalesQuery.isLoading])

  // Blank "Empty back" means every cylinder sold came back as an empty, except the damaged / lost ones.
  const emptyDefault = (id: string) => Math.max(0, num(qty[id]) - num(damaged[id]))

  const addLine = () => {
    if (!pickId || num(pickQty) <= 0) return
    setLineIds((ids) => (ids.includes(pickId) ? ids : [...ids, pickId]))
    setQty((s) => ({ ...s, [pickId]: String(num(s[pickId]) + num(pickQty)) }))
    setPickId('')
    setPickQty('')
  }
  const removeLine = (id: string) => {
    setLineIds((ids) => ids.filter((x) => x !== id))
    for (const set of [setQty, setEmpties, setDamaged, setOnlineQty]) {
      set((s) => {
        const next = { ...s }
        delete next[id]
        return next
      })
    }
  }


  // One key per sale: pressing save again after a slow or lost answer never posts it twice.
  const saveKey = useSaveKey()
  const createSale = useMutation({
    mutationFn: (body: object) =>
      createSaleV1SalesPost(body as never, saveKey.request),
  })

  const saveEdit = useMutation({
    mutationFn: (body: object) =>
      editSaleV1SalesSaleIdEditPost(editId, body as never, saveKey.request),
  })

  const setExpense = (i: number, patch: Partial<ExpenseRow>) =>
    setExpenseRows((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const submit = async () => {
    setResult(null)
    const saleLines = lines
      .filter((p) => num(qty[p.cylinder_type_id]) > 0)
      .map((p) => ({
        cylinder_type_id: p.cylinder_type_id,
        qty: num(qty[p.cylinder_type_id]),
        empty_qty:
          empties[p.cylinder_type_id] === undefined || empties[p.cylinder_type_id] === ''
            ? emptyDefault(p.cylinder_type_id)
            : num(empties[p.cylinder_type_id]),
        damaged_qty: num(damaged[p.cylinder_type_id]),
      }))
    if (isDelivery && !driverId) return setResult({ ok: false, message: 'Select a delivery person.' })
    if (!isDelivery && !customerId) return setResult({ ok: false, message: 'Select a customer.' })
    if (!invoice) return setResult({ ok: false, message: 'Enter the invoice number.' })
    if (saleLines.length === 0) return setResult({ ok: false, message: 'Add at least one cylinder.' })

    const denominations = NOTES.filter((n) => num(notes[n]) > 0).map((n) => ({
      note_value: n,
      note_count: num(notes[n]),
    }))

    const body = {
      invoice_no: invoice,
      ...(isDelivery ? { delivery_id: driverId } : { customer_id: customerId }),
      business_date: date,
      lines: saleLines,
      denominations,
      upi_total: num(upi),
      online_total: paise(onlineAmount),
      balance_total: balance, // backend charges this to the boy's / customer's balance
      expenses: routeExpenses.map((r) => ({ item_id: r.itemId, amount: num(r.amount) })),
      // Recorded as deposits with the sale: UPI → bank account, online → vendor (IOC).
      upi_account_id: num(upi) > 0 && upiTo !== 'box' ? upiTo : null,
      online_vendor_id: onlineAmount > 0 && onlineTo ? onlineTo : null,
    }
    let res
    try {
      res = isEdit
        ? await saveEdit.mutateAsync({ reason: editReason.trim(), sale: body })
        : await createSale.mutateAsync(body)
    } catch {
      return setResult({ ok: false, message: NO_ANSWER })
    }
    const status = res.status as number
    if (status !== 201) {
      const detail = (res.data as { detail?: unknown })?.detail
      const flags =
        detail && typeof detail === 'object' && 'flags' in detail
          ? (detail as { flags: string[] }).flags.join('; ')
          : detailOf(res.data, 'Could not post the sale.')
      return setResult({ ok: false, message: flags })
    }
    saveKey.renew()

    if (isEdit) {
      await queryClient.invalidateQueries()
      navigate(`/corrections?tab=invoices&date=${date}`, {
        state: { flash: `Invoice ${invoice} updated.` },
      })
      return
    }

    setResult({ ok: true, message: `Sale ${invoice} moved to the day sheet.` })
    setInvoiceNo('')
    setLineIds([])
    setQty({})
    setEmpties({})
    setDamaged({})
    setNotes({})
    setUpi('')
    setOnlineQty({})
    setExpenseRows([])
    await queryClient.invalidateQueries()
  }

  return (
    <AppShell
      title={isEdit ? 'Edit sale' : 'Sales Entry'}
      subtitle={
        isEdit
          ? 'Correct a posted sale — the original is cancelled when you save'
          : 'Enter a sale and move it to the day sheet'
      }
    >
      {isEdit ? (
        <Card className="border-orange/40 bg-orange-50/60">
          <div className="p-[18px] flex flex-wrap items-end gap-4">
            <div className="flex items-center gap-3 mr-auto">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-orange text-white">
                <Pencil size={16} />
              </span>
              <div>
                <div className="text-[14px] font-bold text-ink">
                  Editing invoice {editSale?.invoice_no ?? '…'}
                  {editSale ? (
                    <span className="font-normal text-muted"> · {editSale.party_name}</span>
                  ) : null}
                </div>
                <div className="text-[12px] text-muted">
                  Saving cancels the original (with its route expenses) and posts this one.
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-ink mb-1">
                Reason for the change <span className="text-bad">*</span>
              </label>
              <Input
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                maxLength={280}
                placeholder="e.g. wrong quantity"
                className="w-[260px]"
              />
            </div>
            <Link
              to={`/corrections?tab=invoices&date=${date}`}
              className="text-[13px] font-medium text-muted hover:text-ink pb-2"
            >
              Back to invoices
            </Link>
          </div>
          {onlineMissing ? (
            <p className="px-[18px] pb-3 text-[12px] text-warn">
              This sale had <Money exact value={pendingOnline} /> billed online — enter the online
              cylinders again on each line.{' '}
              <button
                type="button"
                className="font-semibold underline underline-offset-2 hover:text-ink"
                onClick={() => setPendingOnline(0)}
              >
                The online amount was wrong, use what I entered
              </button>
            </p>
          ) : null}
        </Card>
      ) : null}
      {/* Party + date */}
      <Card>
        <div className="p-[18px] flex flex-wrap items-end gap-5">
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1.5">Sold to</label>
            <Select
              value={partyKind}
              onChange={(e) => setPartyKind(e.target.value as PartyKind)}
              className="w-[160px]"
            >
              <option value="delivery">Delivery boy</option>
              <option value="customer">Customer</option>
            </Select>
          </div>
          {isDelivery ? (
            <div className="min-w-[220px]">
              <label className="block text-[13px] font-medium text-ink mb-1.5">Delivery person</label>
              <Select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                <option value="">Select…</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="min-w-[220px]">
              <label className="block text-[13px] font-medium text-ink mb-1.5">Customer</label>
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Select…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              {customers.length === 0 ? (
                <p className="text-[11.5px] text-muted mt-1">No customers — add under Master Catalog.</p>
              ) : null}
            </div>
          )}
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1.5">Business date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-[160px]" />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1.5">
              Invoice number <span className="text-bad">*</span>
            </label>
            <Input
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              maxLength={50}
              placeholder="e.g. 10452"
              className="w-[180px]"
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5 items-start">
        {/* Cylinders */}
        <div className="flex flex-col gap-5 min-w-0">
          <Card>
            <CardHeader title="Cylinders sold" hint="Auto-priced for the business date" />
            {pricesQuery.isLoading ? (
              <div className="grid place-items-center py-10 text-muted">
                <Loader2 className="animate-spin text-orange" size={20} />
              </div>
            ) : priced.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-muted">
                No prices set for this date. Set them under Master Catalog → Pricing first.
              </div>
            ) : (
              <div className="px-[18px] pb-4 pt-2 flex flex-col">
                {/* Pick a cylinder + quantity, then Add — same as Purchase. */}
                <div className="flex flex-wrap items-end gap-2 pb-3">
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-[12px] font-medium text-muted mb-1">Cylinder</label>
                    <Select value={pickId} onChange={(e) => setPickId(e.target.value)} className="h-9">
                      <option value="">Select cylinder…</option>
                      {priced.map((p) => (
                        <option key={p.cylinder_type_id} value={p.cylinder_type_id}>
                          {p.label} ({p.code}) — ₹{Number(p.unit_price) + boyExtra}
                          {lineIds.includes(p.cylinder_type_id) ? ' · added' : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-muted mb-1">Quantity</label>
                    <Input
                      type="number"
                      min={1}
                      className="h-9 w-[100px] num text-right"
                      placeholder="0"
                      value={pickQty}
                      onChange={(e) => setPickQty(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addLine()
                      }}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    className="h-9 px-3"
                    onClick={addLine}
                    disabled={!pickId || num(pickQty) <= 0}
                  >
                    <Plus size={15} /> Add
                  </Button>
                </div>

                {unpriced.map((id) => (
                  <div key={id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-[12.5px] text-bad">
                    {labelOf(id)} × {num(qty[id])}: no price on this date
                    <Button variant="ghost" className="h-8 px-3" onClick={() => removeLine(id)}>
                      Take it out
                    </Button>
                  </div>
                ))}
                {lines.length === 0 ? (
                  <p className="text-[12.5px] text-muted py-2 border-t border-line">
                    No cylinders yet. Pick one, enter the quantity and click Add.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-end gap-3 pb-1 pt-2 border-t border-line text-[10.5px] uppercase tracking-[.05em] text-muted font-semibold">
                      <span className="w-[72px] text-center">Qty</span>
                      <span className="w-[72px] text-center">Online</span>
                      <span className="w-[72px] text-center">Sold</span>
                      <span className="w-[72px] text-center">Empty back</span>
                      <span className="w-[72px] text-center">Return</span>
                      <span className="w-[90px] text-right">Total</span>
                      <span className="w-8" />
                    </div>
                    {lines.map((p) => {
                      const unit = Number(p.unit_price) + boyExtra
                      const lineTotal = num(qty[p.cylinder_type_id]) * unit
                      const onlineOver =
                        num(onlineQty[p.cylinder_type_id]) > num(qty[p.cylinder_type_id])
                      // Sold here = the line's quantity less the ones billed online.
                      const soldOffline = Math.max(
                        0,
                        num(qty[p.cylinder_type_id]) - num(onlineQty[p.cylinder_type_id]),
                      )
                      return (
                        <div
                          key={p.cylinder_type_id}
                          className="flex items-center justify-between gap-3 py-2.5 border-b border-line last:border-0"
                        >
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-medium text-ink">{p.label}</div>
                            <div className="text-[11.5px] text-muted num">
                              {p.code} · <Money exact value={Number(p.unit_price)} />/unit
                              {boyExtra > 0 ? (
                                <span className="text-orange"> + <Money exact value={boyExtra} /> other</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${p.label} quantity`}
                              className="h-9 w-[72px] num text-right"
                              placeholder="0"
                              value={qty[p.cylinder_type_id] ?? ''}
                              onChange={(e) => setQty((s) => ({ ...s, [p.cylinder_type_id]: e.target.value }))}
                            />
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${p.label} online`}
                              className={cn(
                                'h-9 w-[72px] num text-right',
                                onlineOver ? 'border-bad text-bad' : '',
                              )}
                              placeholder="0"
                              value={onlineQty[p.cylinder_type_id] ?? ''}
                              onChange={(e) =>
                                setOnlineQty((s) => ({ ...s, [p.cylinder_type_id]: e.target.value }))
                              }
                            />
                            <div
                              aria-label={`${p.label} sold`}
                              title="Quantity minus online"
                              className="h-9 w-[72px] flex items-center justify-end px-3 rounded-lg bg-surface num font-semibold text-ink"
                            >
                              {soldOffline}
                            </div>
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${p.label} empty back`}
                              className="h-9 w-[72px] num text-right"
                              placeholder={String(emptyDefault(p.cylinder_type_id))}
                              value={empties[p.cylinder_type_id] ?? ''}
                              onChange={(e) => setEmpties((s) => ({ ...s, [p.cylinder_type_id]: e.target.value }))}
                            />
                            <Input
                              type="number"
                              min={0}
                              aria-label={`${p.label} return (damaged or lost)`}
                              title="Damaged or lost cylinders"
                              className="h-9 w-[72px] num text-right"
                              placeholder="0"
                              value={damaged[p.cylinder_type_id] ?? ''}
                              onChange={(e) => setDamaged((s) => ({ ...s, [p.cylinder_type_id]: e.target.value }))}
                            />
                            <Money exact value={lineTotal} className="w-[90px] text-right font-display font-semibold text-ink" />
                            <Button
                              variant="ghost"
                              className="h-8 w-8 px-0"
                              aria-label={`Remove ${p.label}`}
                              onClick={() => removeLine(p.cylinder_type_id)}
                            >
                              <X size={15} />
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                    <p className="text-[11px] text-muted pt-2">
                      Qty = all cylinders on this line. Online = how many of them were billed online (the
                      amount is worked out for you). Sold = qty minus online. Return = cylinders that came
                      back damaged or were lost. Empty back defaults to qty minus return.
                    </p>
                  </>
                )}
              </div>
            )}
          </Card>

          {/* Expenses for this delivery boy (J) */}
          {isDelivery ? (
            <Card>
              <CardHeader
                title="Expenses (this delivery boy)"
                hint="Fuel etc. paid from this collection — counts towards the sale, not his balance"
                right={
                  <Button
                    variant="ghost"
                    className="h-8 px-3 text-[12px]"
                    onClick={() => setExpenseRows((r) => [...r, { itemId: '', amount: '' }])}
                  >
                    <Plus size={14} /> Add
                  </Button>
                }
              />
              <div className="px-[18px] pb-4 pt-1 flex flex-col gap-2">
                {expenseRows.length === 0 ? (
                  <p className="text-[12.5px] text-muted py-1">No expenses. Click Add to record one.</p>
                ) : (
                  expenseRows.map((row, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Select
                        value={row.itemId}
                        onChange={(e) => setExpense(i, { itemId: e.target.value })}
                        className="h-9 flex-1"
                      >
                        <option value="">Item…</option>
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name}
                          </option>
                        ))}
                      </Select>
                      <Input
                        type="number"
                        min={0}
                        placeholder="₹"
                        className="h-9 w-[110px] num text-right"
                        value={row.amount}
                        onChange={(e) => setExpense(i, { amount: e.target.value })}
                      />
                      <Button
                        variant="ghost"
                        className="h-9 px-2"
                        onClick={() => setExpenseRows((r) => r.filter((_, j) => j !== i))}
                      >
                        <X size={15} />
                      </Button>
                    </div>
                  ))
                )}
                {expensesTotal > 0 ? (
                  <div className="flex items-center justify-between border-t border-line pt-2 mt-1">
                    <span className="text-[13px] font-medium text-ink">Expenses total</span>
                    <Money exact value={expensesTotal} className="font-display font-bold text-ink" />
                  </div>
                ) : null}
              </div>
            </Card>
          ) : null}
        </div>

        {/* Cash + UPI + Online */}
        <Card>
          <CardHeader title="Payment collected" hint="Count the cash denominations" />
          <div className="px-[18px] pb-4 pt-1 flex flex-col gap-1.5">
            {NOTES.map((n) => (
              <div key={n} className="flex items-center justify-between gap-3 py-1.5">
                <span className="num text-[13px] text-ink w-12">₹{n}</span>
                <span className="text-muted text-[12px]">×</span>
                <Input
                  type="number"
                  min={0}
                  className="h-9 w-[90px] num text-right"
                  placeholder="0"
                  value={notes[n] ?? ''}
                  onChange={(e) => setNotes((s) => ({ ...s, [n]: e.target.value }))}
                />
                <Money exact value={n * num(notes[n])} className="w-[90px] text-right num text-muted" />
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line pt-2 mt-1">
              <span className="text-[13px] font-medium text-ink">Cash total</span>
              <Money exact value={cashTotal} className="font-display font-bold text-ink" />
            </div>
            <div className="flex items-center justify-between gap-3 mt-2">
              <label className="text-[13px] font-medium text-ink">UPI / digital</label>
              <Input type="number" min={0} className="h-9 w-[120px] num text-right" placeholder="0" aria-label="UPI amount" value={upi} onChange={(e) => setUpi(e.target.value)} />
            </div>
            {num(upi) > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11.5px] text-muted">→ went into</span>
                <Select
                  value={upiTo}
                  onChange={(e) => setUpiAccount(e.target.value)}
                  className="h-8 max-w-[240px] text-[12.5px]"
                  aria-label="UPI went into"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bank_name} · {a.account_type}{a.label ? ` (${a.label})` : ''}
                    </option>
                  ))}
                  <option value="box">Keep in cashier box</option>
                </Select>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="text-[13px] font-medium text-ink">
                Online <span className="text-[11px] text-muted font-normal">→ company</span>
              </span>
              <Money exact value={onlineAmount} className="font-display font-bold text-ink" />
            </div>
            {onlineAmount > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11.5px] text-muted">→ paid to</span>
                <Select
                  value={onlineTo}
                  onChange={(e) => setOnlineVendor(e.target.value)}
                  className="h-8 max-w-[240px] text-[12.5px]"
                  aria-label="Online paid to"
                >
                  {vendors.length === 0 ? <option value="">No vendors — add one in Banking</option> : null}
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </Select>
              </div>
            ) : null}
            <p className="text-[11px] text-muted">
              Cash stays in the cashier box
              {num(upi) > 0 && upiTo !== 'box' ? ' · UPI goes to the bank account' : ''}
              {onlineAmount > 0 && onlineTo ? ' · online is recorded as paid to the vendor' : ''}.
            </p>
            {expensesTotal > 0 ? (
              <div className="flex items-center justify-between gap-3 mt-1">
                <span className="text-[13px] font-medium text-ink">
                  Route expenses <span className="text-[11px] text-muted font-normal">→ paid from collection</span>
                </span>
                <Money exact value={expensesTotal} className="font-display font-bold text-ink" />
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="text-[13px] font-medium text-ink">
                Balance{' '}
                <span className="text-[11px] text-muted font-normal">
                  → {isDelivery ? 'delivery boy' : 'customer'} owes · auto
                </span>
              </span>
              <Money exact
                value={balance}
                className={cn('font-display font-bold', balance > 0 ? 'text-bad' : 'text-ink')}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Reconciliation + settlement + submit */}
      <Card className={cn('bg-flame')}>
        <div className="p-[18px] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-8 flex-wrap">
            <div>
              <div className="text-[11.5px] text-muted">Revenue (sold)</div>
              <Money exact value={revenue} className="font-display font-extrabold text-[18px] text-ink" />
            </div>
            <div>
              <div className="text-[11.5px] text-muted">Accounted (cash+UPI+online+expenses+balance)</div>
              <Money exact value={collected} className="font-display font-extrabold text-[18px] text-ink" />
            </div>
            <div>
              <div className="text-[11.5px] text-muted">Status</div>
              {revenue === 0 ? (
                <span className="text-[13px] text-muted">—</span>
              ) : reconciled ? (
                <span className="inline-flex items-center gap-1.5 text-ok font-bold text-[13px]">
                  <Check size={15} /> Reconciled
                </span>
              ) : (
                <span className="text-bad font-bold text-[13px]">
                  Off by <Money exact value={Math.abs(difference)} /> {difference > 0 ? '(over)' : '(short)'}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {blocker ? <span className="text-[12.5px] text-bad">{blocker}</span> : null}
            <Button
              variant="primary"
              onClick={submit}
              disabled={createSale.isPending || saveEdit.isPending || blocker !== null}
            >
              {createSale.isPending || saveEdit.isPending
                ? 'Saving…'
                : isEdit
                  ? 'Save changes'
                  : 'Move to Day Sheet'}
              <ArrowRight size={16} />
            </Button>
          </div>
        </div>

        {result ? (
          <div
            className={cn(
              'mx-[18px] mb-[18px] text-[12.5px] rounded-lg px-3 py-2',
              result.ok ? 'text-ok bg-okbg' : 'text-bad bg-badbg',
            )}
            role="status"
          >
            {result.message}
          </div>
        ) : null}
      </Card>
    </AppShell>
  )
}
