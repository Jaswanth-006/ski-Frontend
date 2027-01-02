import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  useDeleteStatementV1BankMatchingStatementsStatementIdDeletePost,
  useUndoMatchV1BankMatchingMatchesMatchIdUndoPost,
} from '@/api/generated/bank-matching/bank-matching'
import type { AccountDetailOut, StatementOut } from '@/api/generated/model'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Modal } from '@/components/ui/modal'
import { detailOf, NO_ANSWER } from '@/lib/apiError'

const day = (iso: string) => iso.split('-').reverse().join('-')
const names = (rows: { date: string; description: string }[]) =>
  rows.length > 2 ? `${rows.length} entries of ${day(rows[0].date)}` : rows.map((r) => `${day(r.date)} ${r.description}`).join(', ')

export function Matched({ detail }: { detail: AccountDetailOut }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const undo = useUndoMatchV1BankMatchingMatchesMatchIdUndoPost()

  const takeApart = async (matchId: string) => {
    setError(null)
    try {
      const res = await undo.mutateAsync({ matchId })
      if (res.status !== 204) setError(detailOf(res.data, 'Could not undo this match. Open the page again.'))
    } catch {
      return setError(NO_ANSWER)
    }
    await queryClient.invalidateQueries()
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Matched" hint={detail.matches.length ? `The latest ${detail.matches.length}` : 'Nothing matched yet'} className="pb-3" />
      {error ? <div role="alert" className="mx-[18px] mb-3 rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
      {detail.matches.length ? (
        <DataTable
          className="max-h-[420px] overflow-y-auto"
          columns={[
            { key: 'bank', header: 'Bank', render: (m) => names(m.lines) || '—' },
            { key: 'app', header: 'App', render: (m) => names(m.entries) || 'Cancelled out in the bank' },
            { key: 'amount', header: 'Amount ₹', numeric: true, render: (m) => <Money value={m.lines.reduce((t, x) => t + Number(x.amount), 0)} bare exact /> },
            {
              key: 'undo',
              header: '',
              render: (m) => (
                <Button variant="ghost" className="h-8 px-2.5 text-[12.5px]" disabled={undo.isPending} onClick={() => takeApart(m.id)}>
                  Undo
                </Button>
              ),
            },
          ]}
          data={detail.matches}
          getRowKey={(m) => m.id}
        />
      ) : null}
    </Card>
  )
}

export function Statements({ statements }: { statements: StatementOut[] }) {
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState<StatementOut | null>(null)
  const [error, setError] = useState<string | null>(null)
  const remove = useDeleteStatementV1BankMatchingStatementsStatementIdDeletePost()

  const close = () => {
    setDeleting(null)
    setError(null)
  }
  const confirm = async () => {
    if (!deleting) return
    try {
      const res = await remove.mutateAsync({ statementId: deleting.id })
      if (res.status !== 204) return setError(detailOf(res.data, 'Could not delete it. Open the page again.'))
    } catch {
      return setError(NO_ANSWER)
    }
    await queryClient.invalidateQueries()
    close()
  }

  if (!statements.length) return null
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Uploaded statements" className="pb-3" />
      <DataTable
        columns={[
          { key: 'file', header: 'File', render: (s) => s.file_name },
          { key: 'dates', header: 'Dates', render: (s) => <span className="num whitespace-nowrap">{day(s.start_date)} to {day(s.end_date)}</span> },
          { key: 'lines', header: 'Entries', numeric: true, render: (s) => s.lines },
          { key: 'by', header: 'Uploaded by', render: (s) => s.uploaded_by ?? '—' },
          {
            key: 'delete',
            header: '',
            render: (s) => (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-bad" aria-label={`Delete ${s.file_name}`} onClick={() => setDeleting(s)}>
                <Trash2 size={14} />
              </Button>
            ),
          },
        ]}
        data={statements}
        getRowKey={(s) => s.id}
      />
      <Modal open={deleting !== null} onClose={close} title="Delete this statement?">
        <p className="text-[13px] text-muted">
          Its {deleting?.lines} bank entries and their matches go. Nothing you entered in the app is touched, and you can upload the file again.
        </p>
        {error ? <div role="alert" className="mt-3 rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad">{error}</div> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>Keep it</Button>
          <Button variant="primary" className="bg-bad shadow-none hover:bg-bad/90" onClick={confirm} disabled={remove.isPending}>
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </Modal>
    </Card>
  )
}
