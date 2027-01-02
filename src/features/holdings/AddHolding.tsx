import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useCreateHoldingV1HoldingsPost } from '@/api/generated/holdings/holdings'
import type { HoldingOut } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Field } from '@/features/corrections/shared'
import { HOLDING_NAME } from '@/features/owner-money/kinds'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { useSaveKey } from '@/lib/saveKey'

const BEFORE: Record<HoldingOut['kind'], string> = {
  asset: 'Its value when you started this app ₹',
  loan: 'Still owed when you started this app ₹',
  deposit: 'Already with them when you started ₹',
}

export function AddHolding() {
  const queryClient = useQueryClient()
  const saveKey = useSaveKey()
  const create = useCreateHoldingV1HoldingsPost({ request: saveKey.request })
  const [kind, setKind] = useState<HoldingOut['kind']>('asset')
  const [name, setName] = useState('')
  const [rate, setRate] = useState('')
  const [opening, setOpening] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setError(null)
    try {
      const res = await create.mutateAsync({
        data: {
          kind,
          name: name.trim(),
          depreciation_rate: kind === 'asset' && rate !== '' ? Number(rate) : null,
          opening_amount: Number(opening),
        },
      })
      if (res.status !== 201) return setError(detailOf(res.data, 'Could not add it.'))
    } catch {
      return setError(NO_ANSWER)
    }
    saveKey.renew()
    setName('')
    setRate('')
    setOpening('')
    await queryClient.invalidateQueries()
  }

  return (
    <Card>
      <CardHeader title="Add a vehicle, loan or deposit" hint="Add the name here. Money paid or received for it is entered under Owner & Staff." />
      <div className="grid grid-cols-1 items-end gap-3 p-[18px] sm:grid-cols-2 lg:grid-cols-5">
        <Field label="What is it">
          <Select aria-label="What is it" value={kind} onChange={(e) => setKind(e.target.value as HoldingOut['kind'])}>
            {Object.entries(HOLDING_NAME).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Name">
          <Input aria-label="Name" maxLength={120} placeholder={kind === 'asset' ? 'e.g. Delivery van' : 'e.g. State Bank'} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={BEFORE[kind]}>
          <Input type="number" min={0} aria-label="Before this app" placeholder="0 if new" className="num text-right" value={opening} onChange={(e) => setOpening(e.target.value)} />
        </Field>
        {kind === 'asset' ? (
          <Field label="Loses value every year %">
            <Input type="number" min={0} max={100} step="0.01" aria-label="Loses value every year" placeholder="Ask your accountant" className="num text-right" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
        ) : null}
        <Button variant="primary" onClick={save} disabled={create.isPending || !name.trim()}>{create.isPending ? 'Saving…' : 'Add'}</Button>
      </div>
      {error ? <div role="alert" className="mx-[18px] mb-[18px] rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
    </Card>
  )
}
