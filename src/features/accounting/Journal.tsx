import { useInfiniteQuery } from '@tanstack/react-query'
import { journalV1AccountingJournalGet } from '@/api/generated/accounting/accounting'
import type { JournalEntryOut } from '@/api/generated/model'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { Loaded } from './AccountingPage'

const PAGE = 50
const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('-')

/** Every entry with both its sides, newest first. Nothing is ever erased: mistakes are reversed. */
export function Journal({ start, end }: { start: string; end: string }) {
  const q = useInfiniteQuery({
    queryKey: ['/v1/accounting/journal', 'pages', start, end],
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const res = await journalV1AccountingJournalGet({ start, end, limit: PAGE, before_id: pageParam })
      if (res.status !== 200) throw new Error('journal not loaded')
      return res.data
    },
    getNextPageParam: (last: JournalEntryOut[]) => (last.length === PAGE ? last[last.length - 1].id : undefined),
  })
  const entries = q.data?.pages.flat() ?? []
  return (
    <Loaded isLoading={q.isLoading}>
      {q.isSuccess && entries.length === 0 ? (
        <Card className="py-10 text-center text-[13px] text-muted">No entries between these dates.</Card>
      ) : null}
      {entries.map((e) => (
        <Card key={e.id} className="px-[18px] py-3">
          <div className="flex flex-wrap items-baseline gap-x-3 text-[13px]">
            <span className="num font-semibold text-ink">{ddmmyyyy(e.entry_date)}</span>
            <span className={cn('mr-auto', e.reverses_id ? 'text-muted' : 'text-ink')}>{e.narration}</span>
            <span className="num text-[11.5px] text-muted">
              No. {e.id}
              {e.reverses_id ? ` · reverses ${e.reverses_id}` : ''}
            </span>
          </div>
          <table className="mt-1.5 w-full text-[12.5px]">
            <tbody>
              {e.lines.map((l, i) => (
                <tr key={i}>
                  <td className={cn('py-0.5 text-ink', Number(l.credit) > 0 && 'pl-6')}>
                    {l.account_name}
                    {l.party_name ? <span className="text-muted"> · {l.party_name}</span> : null}
                  </td>
                  <td className="num w-[110px] text-right">
                    {Number(l.debit) ? <Money value={Number(l.debit)} bare exact /> : null}
                  </td>
                  <td className="num w-[110px] text-right">
                    {Number(l.credit) ? <Money value={Number(l.credit)} bare exact /> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ))}
      {q.hasNextPage ? (
        <Button variant="ghost" className="self-center" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
          {q.isFetchingNextPage ? 'Loading…' : 'Show older'}
        </Button>
      ) : null}
    </Loaded>
  )
}
