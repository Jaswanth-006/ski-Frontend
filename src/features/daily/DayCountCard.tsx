import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useListCylinderTypesV1CylinderTypesGet } from '@/api/generated/catalog/catalog'
import { useGetDayCountV1DaySheetOnDateCountGet, useSaveDayCountV1DaySheetOnDateCountPut } from '@/api/generated/daily/daily'
import type { CylinderCount, DayCountOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/features/corrections/shared'
import { detailOf, NO_ANSWER } from '@/lib/apiError'

/** Count first, then see what the books say: a count typed to match is worth nothing. */
export function DayCountCard({ date, isLocked }: { date: string; isLocked: boolean }) {
  const query = useGetDayCountV1DaySheetOnDateCountGet(date)
  const count = query.data?.status === 200 ? query.data.data : null
  if (!count || (isLocked && !count.cylinders?.length)) return null
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Count of the day"
        hint={isLocked ? 'What was counted against what the entries say now' : 'Count, then save. The app then shows what should have been there.'}
        className="pb-3"
      />
      {isLocked ? null : <CountForm key={date} date={date} />}
      {/* A closed day shows its cash on the card above. */}
      <Result count={isLocked ? { ...count, cash: null, note: null } : count} />
    </Card>
  )
}

function CountForm({ date }: { date: string }) {
  const queryClient = useQueryClient()
  const typesQuery = useListCylinderTypesV1CylinderTypesGet()
  const types = (typesQuery.data?.status === 200 ? typesQuery.data.data : []).filter((t) => t.is_active)
  const save = useSaveDayCountV1DaySheetOnDateCountPut()
  const [cash, setCash] = useState('')
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const typed: CylinderCount[] = Object.entries(counts)
    .filter(([, value]) => value.trim() !== '')
    .map(([key, value]) => {
      const [id, condition] = key.split(':')
      return { cylinder_type_id: id, condition: condition as CylinderCount['condition'], counted: Number(value) }
    })
  const isEmpty = cash.trim() === '' && typed.length === 0

  // The note is kept with the cash: without cash it would be dropped.
  const isNoteLost = note.trim() !== '' && cash.trim() === ''

  const submit = async () => {
    setError(null)
    try {
      const res = await save.mutateAsync({
        onDate: date,
        data: { cash: cash.trim() === '' ? null : Number(cash), note: note.trim() || null, cylinders: typed },
      })
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not save the count.'))
    } catch {
      return setError(NO_ANSWER)
    }
    setCash('')
    setCounts({})
    setNote('')
    await queryClient.invalidateQueries()
  }

  const box = (id: string, label: string, condition: CylinderCount['condition']) => (
    <Input
      type="number"
      min={0}
      inputMode="numeric"
      aria-label={`${label} ${condition}`}
      placeholder={condition === 'full' ? 'Full' : 'Empty'}
      className="h-9 num text-right"
      value={counts[`${id}:${condition}`] ?? ''}
      onChange={(e) => setCounts({ ...counts, [`${id}:${condition}`]: e.target.value })}
    />
  )

  return (
    <div className="border-t border-line px-[18px] py-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Cash in the box ₹">
          <Input type="number" min={0} step="0.01" inputMode="decimal" aria-label="Cash in the box" className="h-9 num text-right" value={cash} onChange={(e) => setCash(e.target.value)} />
        </Field>
        {types.map((t) => (
          <Field key={t.id} label={t.label}>
            <div className="flex gap-2">
              {box(t.id, t.label, 'full')}
              {box(t.id, t.label, 'empty')}
            </div>
          </Field>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input aria-label="Note" placeholder="Note, if something is not right" maxLength={280} className="h-9 w-full max-w-[360px]" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button variant="primary" className="h-9" onClick={submit} disabled={save.isPending || isEmpty || isNoteLost}>
          {save.isPending ? 'Saving…' : 'Save the count'}
        </Button>
      </div>
      {isNoteLost ? <p className="mt-2 text-[12px] text-warn">Count the cash too: the note is saved with it.</p> : null}
      {error ? <div role="alert" className="mt-3 rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
    </div>
  )
}

interface CountedRow {
  key: string
  what: string
  counted: number
  expected: number
  isMoney: boolean
}

function Result({ count }: { count: DayCountOut }) {
  const rows: CountedRow[] = [
    ...(count.cash != null && count.expected_cash != null
      ? [{ key: 'cash', what: 'Cash ₹', counted: Number(count.cash), expected: Number(count.expected_cash), isMoney: true }]
      : []),
    ...count.cylinders.map((c) => ({
      key: `${c.cylinder_type_id}:${c.condition}`,
      what: `${c.label} · ${c.condition}`,
      counted: c.counted,
      expected: c.expected,
      isMoney: false,
    })),
  ]
  if (!rows.length) return null
  const show = (r: CountedRow, value: number) => (r.isMoney ? <Money value={value} exact bare /> : value)
  return (
    <>
      <DataTable
        columns={[
          { key: 'what', header: 'Counted', render: (r) => r.what },
          { key: 'counted', header: 'Really there', numeric: true, render: (r) => show(r, r.counted) },
          { key: 'expected', header: 'Books say', numeric: true, render: (r) => show(r, r.expected) },
          {
            key: 'difference',
            header: 'Difference',
            numeric: true,
            render: (r) => {
              const gap = Math.round((r.counted - r.expected) * 100) / 100
              if (gap === 0) return <span className="text-ok">Matches</span>
              return <span className="text-bad">{show(r, Math.abs(gap))} {gap < 0 ? 'missing' : 'extra'}</span>
            },
          },
        ]}
        data={rows}
        getRowKey={(r) => r.key}
      />
      {count.note ? <p className="px-[18px] py-3 text-[12.5px] text-muted">Note: {count.note}</p> : null}
    </>
  )
}
