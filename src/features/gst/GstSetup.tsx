import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useListCylinderTypesV1CylinderTypesGet } from '@/api/generated/catalog/catalog'
import {
  useDeleteGstRateV1GstRatesRateIdDelete,
  useSaveGstRateV1GstRatesPut,
  useSaveGstSettingsV1GstSettingsPut,
} from '@/api/generated/gst/gst'
import type { GstApplied, GstSetupOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { todayISO } from '@/lib/date'
import { appliedText, day } from './applied'

const LABEL = 'mb-1 block text-[12.5px] text-muted'

export function GstSetup({ setup }: { setup: GstSetupOut }) {
  const queryClient = useQueryClient()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** Runs one save; true when it worked. */
  const run = async (save: () => Promise<{ status: number; data: unknown }>) => {
    setMessage(null)
    setError(null)
    try {
      const res = await save()
      if (res.status !== 200) {
        setError(detailOf(res.data, 'Could not save it. Check what you typed.'))
        return false
      }
      setMessage(appliedText(res.data as GstApplied))
      await queryClient.invalidateQueries()
      return true
    } catch {
      setError(NO_ANSWER)
      return false
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={setup.settings ? 'GST setup' : 'Set up GST'}
        hint="Do this once. Prices stay as they are: the GST is worked out from inside the price."
      />
      <Business setup={setup} run={run} />
      {setup.settings ? <Rates setup={setup} run={run} /> : null}
      {message ? (
        <p role="status" className="px-[18px] pb-[18px] text-[12.5px] text-ok">{message}</p>
      ) : null}
      {error ? (
        <div role="alert" className="mx-[18px] mb-[18px] rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div>
      ) : null}
    </Card>
  )
}

interface PartProps {
  setup: GstSetupOut
  run: (save: () => Promise<{ status: number; data: unknown }>) => Promise<boolean>
}

function Business({ setup, run }: PartProps) {
  const [name, setName] = useState(setup.settings?.legal_name ?? '')
  const [gstin, setGstin] = useState(setup.settings?.gstin ?? '')
  const [start, setStart] = useState(setup.settings?.start_date ?? `${todayISO().slice(0, 8)}01`)
  const save = useSaveGstSettingsV1GstSettingsPut()
  const isReady = name.trim() !== '' && gstin.trim().length === 15 && start !== ''
  return (
    <div className="flex flex-wrap items-end gap-3 p-[18px]">
      <div className="min-w-[220px] flex-1">
        <label htmlFor="g-name" className={LABEL}>Name on the GST certificate</label>
        <Input id="g-name" className="h-9" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="g-gstin" className={LABEL}>GSTIN (15 letters and numbers)</label>
        <Input id="g-gstin" className="num h-9 w-[200px] uppercase" maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
      </div>
      <div>
        <label htmlFor="g-start" className={LABEL}>Work out GST from</label>
        <Input id="g-start" type="date" className="h-9 w-[150px]" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <Button
        variant="primary"
        className="h-9"
        disabled={!isReady || save.isPending}
        onClick={() => run(() => save.mutateAsync({ data: { legal_name: name.trim(), gstin: gstin.trim(), start_date: start } }))}
      >
        {save.isPending ? 'Saving…' : 'Save'}
      </Button>
    </div>
  )
}

function Rates({ setup, run }: PartProps) {
  const typesQuery = useListCylinderTypesV1CylinderTypesGet()
  const types = typesQuery.data?.status === 200 ? typesQuery.data.data : []
  const [typeId, setTypeId] = useState('')
  const [rate, setRate] = useState('')
  const [hsn, setHsn] = useState('27111900')
  const [from, setFrom] = useState(setup.settings?.start_date ?? todayISO())
  const save = useSaveGstRateV1GstRatesPut()
  const remove = useDeleteGstRateV1GstRatesRateIdDelete()
  const missing = types.filter((t) => t.is_active && !setup.rates.some((r) => r.cylinder_type_id === t.id))
  const isReady = typeId !== '' && rate !== '' && /^(\d{4}|\d{6}|\d{8})$/.test(hsn) && from !== ''

  const add = async () => {
    const data = { cylinder_type_id: typeId, rate: Number(rate), hsn, effective_date: from }
    if (await run(() => save.mutateAsync({ data }))) {
      setTypeId('')
      setRate('')
    }
  }

  return (
    <div className="border-t border-line">
      <p className="px-[18px] pt-4 text-[13px] text-ink">
        <b>GST rate of each cylinder.</b>{' '}
        <span className="text-muted">
          Ask your accountant which rate each one has. A customer with another rate can have their own, in Master Catalog.
        </span>
      </p>
      {missing.length ? (
        <p className="px-[18px] pt-1.5 text-[12.5px] text-warn">Still without a rate: {missing.map((t) => t.label).join(', ')}.</p>
      ) : null}
      <div className="flex flex-wrap items-end gap-3 px-[18px] py-3.5">
        <div className="min-w-[180px]">
          <label htmlFor="r-type" className={LABEL}>Cylinder</label>
          <Select id="r-type" className="h-9" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">Select…</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="r-rate" className={LABEL}>GST %</label>
          <Input id="r-rate" type="number" min={0} max={40} step="0.01" className="num h-9 w-[90px] text-right" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="r-hsn" className={LABEL}>HSN code</label>
          <Input id="r-hsn" inputMode="numeric" maxLength={8} className="num h-9 w-[120px]" value={hsn} onChange={(e) => setHsn(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div>
          <label htmlFor="r-from" className={LABEL}>From</label>
          <Input id="r-from" type="date" className="h-9 w-[150px]" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <Button className="h-9" onClick={add} disabled={!isReady || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save rate'}
        </Button>
      </div>
      {setup.rates.length ? (
        <DataTable
          columns={[
            { key: 'type', header: 'Cylinder', render: (r) => r.label },
            { key: 'rate', header: 'GST', numeric: true, render: (r) => `${Number(r.rate)}%` },
            { key: 'hsn', header: 'HSN', render: (r) => <span className="num">{r.hsn}</span> },
            { key: 'from', header: 'From', render: (r) => <span className="num">{day(r.effective_date)}</span> },
            {
              key: 'remove',
              header: '',
              render: (r) => (
                <div className="flex justify-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-bad"
                    aria-label={`Remove ${Number(r.rate)}% for ${r.label} from ${day(r.effective_date)}`}
                    disabled={remove.isPending}
                    onClick={() => run(() => remove.mutateAsync({ rateId: r.id }))}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ),
            },
          ]}
          data={setup.rates}
          getRowKey={(r) => r.id}
        />
      ) : null}
    </div>
  )
}
