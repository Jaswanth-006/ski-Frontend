import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  useGetOpeningStockV1StockOpeningGet,
  useSetOpeningStockV1StockOpeningPut,
} from '@/api/generated/stock/stock'
import type { OpeningStockRow } from '@/api/generated/model'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { detailOf, TRY_AGAIN } from '@/lib/apiError'
import { todayISO } from '@/lib/date'

const keyOf = (r: Pick<OpeningStockRow, 'cylinder_type_id' | 'accessory_id' | 'condition'>) =>
  `${r.cylinder_type_id ?? ''}|${r.accessory_id ?? ''}|${r.condition ?? ''}`

interface Item {
  label: string
  cylinderTypeId?: string
  accessoryId?: string
}

/**
 * Opening stock: what was on hand at the start of a date — full and empty cylinders of each
 * type, and accessories. Everything after (ac4, sales, erv) adds to or takes from it.
 */
export function OpeningStockSection() {
  const queryClient = useQueryClient()
  const { role } = useAuth()
  const isOwner = role === 'super_admin'
  const query = useGetOpeningStockV1StockOpeningGet()
  const save = useSetOpeningStockV1StockOpeningPut()
  const data = query.data?.status === 200 ? query.data.data : null
  const rows: OpeningStockRow[] = useMemo(() => data?.rows ?? [], [data])

  const [asOf, setAsOf] = useState<string | null>(null)
  const [qty, setQty] = useState<Record<string, string>>({})
  // What one costs, per item: without it opening stock counts as free and profit is too high.
  const [cost, setCost] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // Seed the inputs from the saved opening stock.
  useEffect(() => {
    if (!data) return
    setAsOf((v) => v ?? data.as_of ?? todayISO())
    setQty((prev) => {
      const next = { ...prev }
      for (const r of data.rows) if (next[keyOf(r)] === undefined) next[keyOf(r)] = r.qty ? String(r.qty) : ''
      return next
    })
    setCost((prev) => ({
      ...Object.fromEntries(
        data.rows.map((r) => [keyOf(r), r.unit_cost != null ? String(Number(r.unit_cost)) : '']),
      ),
      ...prev,
    }))
  }, [data])

  // One line per cylinder type (full + empty side by side), then accessories.
  const cylinders: Item[] = []
  const accessories: Item[] = []
  for (const r of rows) {
    if (r.cylinder_type_id && r.condition === 'full') cylinders.push({ label: r.label, cylinderTypeId: r.cylinder_type_id })
    if (r.accessory_id) accessories.push({ label: r.label, accessoryId: r.accessory_id })
  }

  const field = (k: string, label: string) => (
    <Input
      type="number"
      min={0}
      inputMode="numeric"
      aria-label={label}
      className="h-9 w-[110px] num text-right"
      placeholder="0"
      disabled={!isOwner}
      value={qty[k] ?? ''}
      onChange={(e) => {
        setSaved(false)
        setQty((s) => ({ ...s, [k]: e.target.value }))
      }}
    />
  )

  const costField = (k: string, label: string) => (
    <Input
      type="number"
      min={0}
      inputMode="decimal"
      aria-label={`${label} cost of one`}
      className="h-9 w-[110px] num text-right"
      placeholder="₹"
      disabled={!isOwner}
      value={cost[k] ?? ''}
      onChange={(e) => {
        setSaved(false)
        setCost((s) => ({ ...s, [k]: e.target.value }))
      }}
    />
  )

  const onSave = async () => {
    setError(null)
    const lines = rows
      .map((r) => ({
        cylinder_type_id: r.cylinder_type_id ?? null,
        accessory_id: r.accessory_id ?? null,
        condition: r.condition ?? null,
        qty: Math.max(0, Math.floor(Number(qty[keyOf(r)]) || 0)),
        unit_cost: cost[keyOf(r)] ? Number(cost[keyOf(r)]) : null,
      }))
      .filter((l) => l.qty > 0)
    try {
      const res = await save.mutateAsync({ data: { as_of: asOf ?? todayISO(), lines } })
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not save the opening stock.'))
    } catch {
      return setError(TRY_AGAIN)
    }
    setSaved(true)
    await queryClient.invalidateQueries()
  }

  const th = 'px-[18px] py-2 text-left text-[11.5px] font-semibold uppercase tracking-wide text-muted'
  const td = 'px-[18px] py-2 border-t border-line'

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Opening stock"
        hint="Stock on hand at the start of the date — ac4, sales and erv add to or take from it"
        right={
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted">As on</span>
            <Input
              type="date"
              aria-label="Opening stock date"
              className="h-9 w-[150px]"
              disabled={!isOwner}
              value={asOf ?? ''}
              onChange={(e) => {
                setSaved(false)
                setAsOf(e.target.value)
              }}
            />
          </div>
        }
      />
      {query.isLoading ? (
        <div className="grid place-items-center py-10 text-muted">
          <Loader2 className="animate-spin text-orange" size={20} />
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-muted">Add a cylinder variety or accessory first.</div>
      ) : (
        <>
          <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                <th className={th}>Item</th>
                <th className={`${th} text-right`}>Full</th>
                <th className={`${th} text-right`}>Empty</th>
                <th className={`${th} text-right`}>Cost of one ₹</th>
              </tr>
            </thead>
            <tbody>
              {cylinders.map((c) => (
                <tr key={c.cylinderTypeId}>
                  <td className={`${td} font-medium text-ink`}>{c.label}</td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end">
                      {field(keyOf({ cylinder_type_id: c.cylinderTypeId!, accessory_id: null, condition: 'full' }), `${c.label} full`)}
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end">
                      {field(keyOf({ cylinder_type_id: c.cylinderTypeId!, accessory_id: null, condition: 'empty' }), `${c.label} empty`)}
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end">
                      {costField(keyOf({ cylinder_type_id: c.cylinderTypeId!, accessory_id: null, condition: 'full' }), c.label)}
                    </div>
                  </td>
                </tr>
              ))}
              {accessories.map((a) => (
                <tr key={a.accessoryId}>
                  <td className={`${td} font-medium text-ink`}>
                    {a.label} <span className="text-[11px] font-normal text-muted">accessory</span>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end">
                      {field(keyOf({ cylinder_type_id: null, accessory_id: a.accessoryId!, condition: null }), a.label)}
                    </div>
                  </td>
                  <td className={td} />
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end">
                      {costField(keyOf({ cylinder_type_id: null, accessory_id: a.accessoryId!, condition: null }), a.label)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 px-[18px] py-3 border-t border-line">
            {error ? <span className="text-[12.5px] text-bad mr-auto">{error}</span> : null}
            {!isOwner ? (
              <span className="text-[12px] text-muted mr-auto">Only the owner can change the opening stock.</span>
            ) : null}
            {saved ? (
              <span className="inline-flex items-center gap-1 text-[12.5px] text-ok">
                <Check size={14} /> Saved
              </span>
            ) : null}
            {isOwner ? (
              <Button variant="primary" className="h-9" onClick={onSave} disabled={save.isPending}>
                {save.isPending ? 'Saving…' : 'Save opening stock'}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </Card>
  )
}
