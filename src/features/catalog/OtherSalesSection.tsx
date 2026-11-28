import { useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  getListDeliveryOtherSalesV1DeliveryOtherSalesGetQueryKey,
  useListDeliveryOtherSalesV1DeliveryOtherSalesGet,
  useSetDeliveryOtherSalesV1DeliveryOtherSalesDeliveryIdPut,
} from '@/api/generated/delivery-other-sales/delivery-other-sales'
import type { DeliveryOtherSalesOut } from '@/api/generated/model'
import { useCreateUserV1UsersPost } from '@/api/generated/users/users'
import { useAuth } from '@/auth/useAuth'
import { Modal } from '@/components/ui/modal'
import { detailOf } from '@/lib/apiError'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function OtherSalesSection() {
  const queryClient = useQueryClient()
  const listQuery = useListDeliveryOtherSalesV1DeliveryOtherSalesGet()
  const setMutation = useSetDeliveryOtherSalesV1DeliveryOtherSalesDeliveryIdPut()
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [savedId, setSavedId] = useState<string | null>(null)
  const { role } = useAuth()
  const isOwner = role === 'super_admin'
  const [adding, setAdding] = useState(false)

  const rows: DeliveryOtherSalesOut[] = useMemo(
    () => (listQuery.data?.status === 200 ? listQuery.data.data : []),
    [listQuery.data],
  )

  // Seed inputs from server values once loaded.
  useEffect(() => {
    if (rows.length === 0) return
    setAmounts((prev) => {
      const next = { ...prev }
      for (const r of rows)
        if (next[r.delivery_id] === undefined) next[r.delivery_id] = String(r.amount_per_cylinder)
      return next
    })
  }, [rows])

  const save = async (row: DeliveryOtherSalesOut) => {
    const value = Number(amounts[row.delivery_id] ?? '') || 0
    const res = await setMutation.mutateAsync({
      deliveryId: row.delivery_id,
      data: { amount_per_cylinder: value },
    })
    if (res.status === 200) {
      setSavedId(row.delivery_id)
      await queryClient.invalidateQueries({
        queryKey: getListDeliveryOtherSalesV1DeliveryOtherSalesGetQueryKey(),
      })
      setTimeout(() => setSavedId((id) => (id === row.delivery_id ? null : id)), 1500)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Delivery boys · other sales"
        hint="Extra ₹/cylinder on top of the fixed price. A change applies from today — earlier sales keep the extra they had."
        right={
          isOwner ? (
            <Button variant="primary" className="h-9" onClick={() => setAdding(true)}>
              <Plus size={16} /> Add delivery boy
            </Button>
          ) : undefined
        }
      />
      {listQuery.isLoading ? (
        <div className="grid place-items-center py-10 text-muted">
          <Loader2 className="animate-spin text-orange" size={20} />
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-muted">
          {isOwner ? 'No delivery boys yet — add one above.' : 'No delivery boys yet — the owner adds them.'}
        </div>
      ) : (
        <div className="px-[18px] pb-5 pt-1 flex flex-col">
          {rows.map((r) => (
            <div
              key={r.delivery_id}
              className="flex items-center justify-between gap-4 py-2.5 border-b border-line last:border-0"
            >
              <div>
                <div className="text-[13.5px] font-medium text-ink">{r.delivery_name}</div>
                {r.effective_date && r.effective_date > '2000-01-01' ? (
                  <div className="text-[11.5px] text-muted">since {r.effective_date}</div>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted text-[12px]">₹</span>
                <Input
                  type="number"
                  min={0}
                  className="h-9 w-[110px] num text-right"
                  placeholder="0"
                  value={amounts[r.delivery_id] ?? ''}
                  onChange={(e) =>
                    setAmounts((s) => ({ ...s, [r.delivery_id]: e.target.value }))
                  }
                />
                <span className="text-muted text-[12px]">/cyl</span>
                <Button
                  variant="ghost"
                  className="h-9 px-3 text-[12px]"
                  disabled={setMutation.isPending}
                  onClick={() => save(r)}
                >
                  {savedId === r.delivery_id ? (
                    <span className="inline-flex items-center gap-1 text-ok">
                      <Check size={14} /> Saved
                    </span>
                  ) : (
                    'Save'
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {adding ? (
        <AddDeliveryBoy
          onClose={() => setAdding(false)}
          onAdded={() => queryClient.invalidateQueries()}
        />
      ) : null}
    </Card>
  )
}

/** A new delivery boy is a user with the delivery role (he can sign in to the app). */
function AddDeliveryBoy({ onClose, onAdded }: { onClose: () => void; onAdded: () => Promise<unknown> }) {
  const create = useCreateUserV1UsersPost()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const label = 'block text-[13px] font-medium text-ink mb-1.5'

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError('Enter his name.')
    if (phone.trim().length < 3) return setError('Enter his phone number.')
    if (password.length < 8) return setError('The password needs at least 8 characters.')
    const res = await create.mutateAsync({
      data: { name: name.trim(), phone: phone.trim(), role: 'delivery', password },
    })
    const status = res.status as number
    if (status === 201 || status === 200) {
      await onAdded()
      onClose()
    } else if (status === 409) setError('Someone with this phone number already exists.')
    else setError(detailOf(res.data, 'Could not add him.'))
  }

  return (
    <Modal open onClose={onClose} title="Add delivery boy">
      <div className="flex flex-col gap-4">
        <div>
          <label className={label}>Name</label>
          <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={label}>Phone (he signs in with it)</label>
          <Input inputMode="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className={label}>Temporary password</label>
          <Input
            type="password"
            value={password}
            placeholder="At least 8 characters"
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error ? <p className="text-[12.5px] text-bad">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={create.isPending}>
            {create.isPending ? 'Adding…' : 'Add'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
