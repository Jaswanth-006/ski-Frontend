import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useListCylinderTypesV1CylinderTypesGet } from '@/api/generated/catalog/catalog'
import {
  useCreateEmptiesEntryV1EmptiesPost,
  useDeleteEmptiesEntryV1EmptiesEntryIdDeletePost,
  useListEmptiesEntriesV1EmptiesGet,
  useListEmptiesOwedV1EmptiesOwedGet,
} from '@/api/generated/dues/dues'
import type { EmptiesIn, EmptiesOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { asResult, DeleteDialog, Field } from '@/features/corrections/shared'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { formatDay, todayISO } from '@/lib/date'
import { useSaveKey } from '@/lib/saveKey'
import { useParties } from './useParties'

const KINDS: Record<EmptiesIn['kind'], string> = {
  returned: 'Came back without a sale',
  kept: 'Theirs to keep (new connection)',
  opening: 'Already owed before this app',
}

/** Empties by cylinder type, and the ones that move without a sale. */
export function EmptiesCard() {
  const today = todayISO()
  const [deleting, setDeleting] = useState<EmptiesOut | null>(null)
  const queryClient = useQueryClient()
  const owedQuery = useListEmptiesOwedV1EmptiesOwedGet({ as_of: today })
  const owed = owedQuery.data?.status === 200 ? owedQuery.data.data : []
  const listQuery = useListEmptiesEntriesV1EmptiesGet({ start: `${today.slice(0, 8)}01`, end: today })
  const entries = listQuery.data?.status === 200 ? listQuery.data.data : []
  const remove = useDeleteEmptiesEntryV1EmptiesEntryIdDeletePost()

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Empty cylinders" hint="Empties given back with a sale are counted by themselves. Enter only the others here." className="pb-3" />
      <AddEmpties />
      {owed.length ? (
        <DataTable
          columns={[
            { key: 'name', header: 'Owed by', render: (r) => r.name },
            { key: 'type', header: 'Cylinder', render: (r) => r.label },
            { key: 'owed', header: 'Empties owed', numeric: true, render: (r) => r.owed },
          ]}
          data={owed}
          getRowKey={(r) => `${r.party_id}-${r.cylinder_type_id}`}
        />
      ) : (
        <p className="px-[18px] pb-5 text-[13px] text-muted">No empties are owed.</p>
      )}
      {entries.length ? (
        <div className="px-[18px] py-4">
          <h3 className="mb-1 text-[13px] font-bold text-ink">Entered this month</h3>
          {entries.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 border-b border-line py-2 text-[13px] last:border-0">
              <span>
                <span className="num">{formatDay(e.business_date)}</span> · {e.party_name} · <span className="num">{e.qty}</span> × {e.label} ·{' '}
                <span className="text-muted">{KINDS[e.kind]}</span>
              </span>
              <Button variant="ghost" className="h-8 px-3 text-[12px]" onClick={() => setDeleting(e)}>Delete</Button>
            </div>
          ))}
        </div>
      ) : null}
      <DeleteDialog
        open={!!deleting}
        title="Delete empties entry"
        what={deleting ? `${deleting.party_name} · ${deleting.qty} × ${deleting.label}.` : ''}
        onClose={() => setDeleting(null)}
        onDelete={async (reason) => {
          const res = await asResult(remove.mutateAsync({ entryId: deleting!.id, data: { reason } }))
          if (res.status === 204) await queryClient.invalidateQueries()
          return res
        }}
      />
    </Card>
  )
}

function AddEmpties() {
  const queryClient = useQueryClient()
  const parties = useParties()
  const typesQuery = useListCylinderTypesV1CylinderTypesGet()
  const types = (typesQuery.data?.status === 200 ? typesQuery.data.data : []).filter((t) => t.is_active)
  const saveKey = useSaveKey()
  const create = useCreateEmptiesEntryV1EmptiesPost({ request: saveKey.request })
  const [party, setParty] = useState('')
  const [type, setType] = useState('')
  const [kind, setKind] = useState<EmptiesIn['kind']>('returned')
  const [qty, setQty] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState<string | null>(null)
  const typeId = type || types[0]?.id || ''

  const save = async () => {
    setError(null)
    const [partyKind, partyId] = party.split(':')
    try {
      const res = await create.mutateAsync({
        data: {
          business_date: date, kind, party_kind: partyKind as EmptiesIn['party_kind'], party_id: partyId,
          cylinder_type_id: typeId, qty: Number(qty),
        },
      })
      if (res.status !== 201) return setError(detailOf(res.data, 'Could not save it.'))
    } catch {
      return setError(NO_ANSWER)
    }
    saveKey.renew()
    setQty('')
    await queryClient.invalidateQueries()
  }

  return (
    <div className="border-y border-line px-[18px] py-4">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Who">
          <Select aria-label="Who" value={party} onChange={(e) => setParty(e.target.value)}>
            <option value="">Choose…</option>
            {parties.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="What happened">
          <Select aria-label="What happened" value={kind} onChange={(e) => setKind(e.target.value as EmptiesIn['kind'])}>
            {Object.entries(KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Cylinder">
          <Select aria-label="Cylinder" value={typeId} onChange={(e) => setType(e.target.value)}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        </Field>
        <Field label="How many">
          <Input type="number" min={1} aria-label="How many" className="num text-right" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Date">
          <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Button variant="primary" onClick={save} disabled={create.isPending || !party || !typeId || !(Number(qty) >= 1)}>
          {create.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
      {error ? <div role="alert" className="mt-3 rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
    </div>
  )
}
