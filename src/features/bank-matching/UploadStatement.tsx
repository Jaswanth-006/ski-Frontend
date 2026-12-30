import { useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useUploadStatementV1BankMatchingAccountIdStatementsPost } from '@/api/generated/bank-matching/bank-matching'
import type { AccountMatchOut } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { detailOf, NO_ANSWER } from '@/lib/apiError'
import { MAX_BYTES, toBase64 } from './readFile'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function UploadStatement({ account }: { account: AccountMatchOut }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  // Older lines would all be "not in the app", so start where the app starts.
  const [since, setSince] = useState(account.first_entry ?? '')
  const [isReading, setIsReading] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const upload = useUploadStatementV1BankMatchingAccountIdStatementsPost()
  const isBusy = isReading || upload.isPending

  const send = async (file: File) => {
    setMessage(null)
    if (file.size > MAX_BYTES) {
      return setMessage({ ok: false, text: 'This file is over 5 MB. Download a shorter period.' })
    }
    let content: string
    setIsReading(true)
    try {
      content = await toBase64(file)
    } catch {
      return setMessage({ ok: false, text: 'This file could not be opened. Close it in Excel and try again.' })
    } finally {
      setIsReading(false)
    }
    try {
      const res = await upload.mutateAsync({
        accountId: account.account_id,
        data: { file_name: file.name.slice(0, 200), content_base64: content, ignore_before: since || undefined },
      })
      if (res.status !== 201) {
        return setMessage({ ok: false, text: detailOf(res.data, 'This statement could not be read.') })
      }
      const r = res.data
      await queryClient.invalidateQueries()
      setMessage({
        ok: true,
        text: [
          `${count(r.added, 'entry', 'entries')} added.`,
          r.already_there ? `${r.already_there} were already here.` : '',
          r.ignored ? `${r.ignored} before the start day were left out.` : '',
          r.not_in_app ? `${count(r.not_in_app, 'bank entry is', 'bank entries are')} not in the app.` : 'Everything in it matches the app.',
        ]
          .filter(Boolean)
          .join(' '),
      })
    } catch {
      setMessage({ ok: false, text: NO_ANSWER })
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="since" className="mb-1 block text-[12.5px] text-muted">Leave out entries before</label>
          <Input id="since" type="date" className="h-9 w-[150px]" value={since} onChange={(e) => setSince(e.target.value)} />
        </div>
        <Button variant="primary" className="h-9" disabled={isBusy} onClick={() => input.current?.click()}>
          <Upload size={15} />
          {isBusy ? 'Reading…' : 'Upload statement'}
        </Button>
        <input
          ref={input}
          type="file"
          aria-label="Bank statement file"
          accept=".csv,.tsv,.txt,.xls,.xlsx"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = '' // the same file can be picked again
            if (file) void send(file)
          }}
        />
        <p className="max-w-[380px] text-[12px] text-muted">
          CSV or Excel, as downloaded from the bank's website. Overlapping dates are fine; nothing is added twice.
        </p>
      </div>
      {message ? (
        <div role={message.ok ? 'status' : 'alert'} className={message.ok ? 'rounded-lg bg-okbg px-3 py-2 text-[12.5px] text-ok' : 'rounded-lg bg-badbg px-3 py-2 text-[12.5px] text-bad'}>
          {message.text}
        </div>
      ) : null}
    </div>
  )
}
