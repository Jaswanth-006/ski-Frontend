import { Download } from 'lucide-react'
import { useState } from 'react'
import { getGstr1V1GstGstr1Get } from '@/api/generated/gst/gst'
import type { Gstr1Out } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { detailOf } from '@/lib/apiError'
import { downloadJson } from '@/features/reports/csv'

/** Saves the GSTR-1 file, and passes on what has to be checked in it. */
export function DownloadGstr1({ month, canDownload, onWarnings }: { month: string; canDownload: boolean; onWarnings: (w: string[]) => void }) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await getGstr1V1GstGstr1Get({ month })
      if (res.status !== 200) return setError(detailOf(res.data, 'Could not make the file.'))
      const file: Gstr1Out = res.data
      downloadJson(file.file_name, file.data)
      onWarnings(file.warnings)
    } catch {
      setError('Could not reach the server. Try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <Button variant="ghost" className="h-9" onClick={save} disabled={!canDownload || isLoading}>
        <Download size={15} /> {isLoading ? 'Making the file…' : 'GSTR-1 file'}
      </Button>
      {error ? (
        <span role="alert" className="text-[12.5px] text-bad">
          {error}
        </span>
      ) : null}
    </>
  )
}
