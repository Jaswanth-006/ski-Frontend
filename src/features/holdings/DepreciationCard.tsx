import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useGetDepreciationV1HoldingsDepreciationGet, useSaveDepreciationV1HoldingsDepreciationPost } from '@/api/generated/holdings/holdings'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { formatDay, yearStart } from '@/lib/date'

/** What each vehicle lost in value over the year: worked out here, saved once a year. */
export function DepreciationCard() {
  const queryClient = useQueryClient()
  const current = Number(yearStart().slice(0, 4))
  const [year, setYear] = useState(current - 1)
  const [error, setError] = useState<string | null>(null)
  const query = useGetDepreciationV1HoldingsDepreciationGet({ year })
  const data = query.data?.status === 200 ? query.data.data : null
  const save = useSaveDepreciationV1HoldingsDepreciationPost()
  const isLeft = !!data?.rows?.some((r) => !r.saved)

  const confirm = async () => {
    setError(null)
    try {
      const res = await save.mutateAsync({ params: { year } })
      if (res.status >= 300) return setError(detailOf(res.data, 'Could not save it.'))
    } catch {
      return setError(NO_ANSWER)
    }
    await queryClient.invalidateQueries()
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Value lost in the year (depreciation)"
        hint="The income-tax way: the full rate if used for 180 days or more, else half. Let your accountant check it."
        className="flex-wrap gap-2 pb-3"
        right={
          <div className="flex items-center gap-2">
            <Select aria-label="Year" className="h-9 w-[130px]" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[0, 1, 2, 3].map((back) => (
                <option key={back} value={current - back}>{current - back}-{String(current - back + 1).slice(2)}</option>
              ))}
            </Select>
            <Button variant="primary" className="h-9" onClick={confirm} disabled={!data?.can_save || !isLeft || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save to the books'}
            </Button>
          </div>
        }
      />
      {error ? <div role="alert" className="mx-[18px] mb-3 rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
      {!data?.rows?.length ? (
        <p className="px-[18px] pb-5 text-[13px] text-muted">{query.isLoading ? 'Loading…' : 'Nothing with a yearly rate in this year.'}</p>
      ) : (
        <>
          <DataTable
            columns={[
              { key: 'name', header: 'Name', render: (r) => r.name },
              { key: 'rate', header: 'Rate', numeric: true, render: (r) => `${Number(r.rate)}%` },
              { key: 'opening', header: 'At the start ₹', numeric: true, render: (r) => <Money value={Number(r.opening)} exact bare /> },
              { key: 'added', header: 'Bought ₹', numeric: true, render: (r) => <Money value={Number(r.added) + Number(r.added_late)} exact bare /> },
              { key: 'sold', header: 'Sold ₹', numeric: true, render: (r) => <Money value={Number(r.sold)} exact bare /> },
              { key: 'amount', header: 'Value lost ₹', numeric: true, render: (r) => <Money value={Number(r.amount)} exact bare /> },
              { key: 'saved', header: '', render: (r) => <span className="text-[12px] text-muted">{r.saved ? 'Saved' : 'Not saved'}</span> },
            ]}
            data={data.rows}
            getRowKey={(r) => r.holding_id}
            footer={['Total', '', '', '', '', <Money key="t" value={Number(data.total)} exact bare />, '']}
          />
          {data.can_save ? null : (
            <p className="px-[18px] py-3 text-[12.5px] text-muted">You can save this after {formatDay(data.end)}, when the year is over.</p>
          )}
        </>
      )}
    </Card>
  )
}
