import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useUpdateCustomerV1CustomersCustomerIdPatch } from '@/api/generated/customers/customers'
import type { CustomerOut } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { detailOf, NO_ANSWER } from '@/lib/apiError'

const LABEL = 'mb-1.5 block text-[12.5px] font-medium text-ink'
const HINT = 'mt-1 text-[11.5px] text-muted'

/** A customer's own details. An empty box removes what was there. */
export function CustomerDialog({ customer, onClose }: { customer: CustomerOut; onClose: () => void }) {
  const queryClient = useQueryClient()
  const update = useUpdateCustomerV1CustomersCustomerIdPatch()
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone ?? '')
  const [limit, setLimit] = useState(customer.credit_limit == null ? '' : String(Number(customer.credit_limit)))
  const [gstin, setGstin] = useState(customer.gstin ?? '')
  const [rate, setRate] = useState(customer.gst_rate == null ? '' : String(Number(customer.gst_rate)))
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setError(null)
    let res
    try {
      res = await update.mutateAsync({
        customerId: customer.id,
        data: {
          name: name.trim(),
          phone: phone.trim() || null,
          credit_limit: limit === '' ? null : Number(limit),
          gstin: gstin.trim() || null,
          gst_rate: rate === '' ? null : Number(rate),
        },
      })
    } catch {
      return setError(NO_ANSWER)
    }
    if (res.status !== 200) return setError(detailOf(res.data, 'Could not save. Check what you typed.'))
    await queryClient.invalidateQueries()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Change customer">
      <div className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="c-name" className={LABEL}>Name</label>
          <Input id="c-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-phone" className={LABEL}>Phone (for reminders)</label>
          <Input id="c-phone" type="tel" maxLength={20} className="num" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-limit" className={LABEL}>Most they may owe ₹ (optional)</label>
          <Input id="c-limit" type="number" min={0} className="num" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <p className={HINT}>You get an alert when they owe more than this.</p>
        </div>
        <div>
          <label htmlFor="c-gstin" className={LABEL}>GSTIN (only if they have one)</label>
          <Input id="c-gstin" maxLength={15} className="num uppercase" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
          <p className={HINT}>Their bills are then listed by number in the GST return, so they can claim the tax.</p>
        </div>
        <div>
          <label htmlFor="c-rate" className={LABEL}>Own GST % (optional)</label>
          <Input id="c-rate" type="number" min={0} max={40} step="0.01" className="num" value={rate} onChange={(e) => setRate(e.target.value)} />
          <p className={HINT}>Leave empty to use the cylinder&apos;s own rate.</p>
        </div>
        {error ? <div role="alert" className="rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={update.isPending || !name.trim()}>
            {update.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
