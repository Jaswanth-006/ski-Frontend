import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGetGstReportV1GstReportGet, useGetGstSetupV1GstSetupGet } from '@/api/generated/gst/gst'
import type { GstReportOut, GstRow } from '@/api/generated/model'
import { AppShell } from '@/components/app/AppShell'
import { DataTable } from '@/components/app/DataTable'
import { Money } from '@/components/app/Money'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'
import { lastMonth } from '@/lib/date'
import { DownloadGstr1 } from './DownloadGstr1'
import { GstSetup } from './GstSetup'

/** GST worked out from the sales already entered: what is owed, and the file for the return. */
export function GstPage() {
  const [month, setMonth] = useState(lastMonth())
  // Checks made only for the file, kept with the month they are about.
  const [fileNotes, setFileNotes] = useState<{ month: string; list: string[] } | null>(null)
  const setupQuery = useGetGstSetupV1GstSetupGet()
  const setup = setupQuery.data?.status === 200 ? setupQuery.data.data : null
  const isSetUp = !!setup?.settings
  const reportQuery = useGetGstReportV1GstReportGet({ month }, { query: { enabled: isSetUp } })
  const report = reportQuery.data?.status === 200 ? reportQuery.data.data : null

  return (
    <AppShell title="GST" subtitle="Worked out by itself from the sales and purchases you enter">
      {isSetUp ? (
        <Card className="overflow-hidden">
          <CardHeader
            title="GST of the month"
            hint="A draft for your accountant to check before filing"
            className="flex-wrap gap-2 pb-3"
            right={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="month"
                  aria-label="Month"
                  className="h-9 w-[160px]"
                  value={month}
                  onChange={(e) => e.target.value && setMonth(e.target.value)}
                />
                <DownloadGstr1 month={month} canDownload={!!report?.started} onWarnings={(list) => setFileNotes({ month, list })} />
              </div>
            }
          />
          {report?.started ? (
            <Report report={report} fileNotes={fileNotes?.month === month ? fileNotes.list : []} />
          ) : (
            <p className="px-[18px] pb-6 text-[13px] text-muted">
              {reportQuery.isLoading ? 'Loading…' : 'GST had not started in this month.'}
            </p>
          )}
        </Card>
      ) : null}
      {setup ? <GstSetup setup={setup} /> : <p className="text-[13px] text-muted">Loading…</p>}
    </AppShell>
  )
}

const rowName = (r: GstRow) => (r.registered ? 'Buyers with a GSTIN' : 'Other buyers')

function Report({ report, fileNotes }: { report: GstReportOut; fileNotes: string[] }) {
  const warnings = [...new Set([...report.warnings, ...fileNotes])]
  return (
    <>
      {warnings.length ? (
        <ul role="alert" className="mx-[18px] mb-3 list-disc rounded-lg bg-warnbg py-2.5 pl-8 pr-3 text-[12.5px] text-ink">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      <Owed report={report} />
      {report.rows.length === 0 ? (
        <p className="px-[18px] pb-6 text-[13px] text-muted">No sales with GST in this month.</p>
      ) : (
        <DataTable
          columns={[
            { key: 'who', header: 'Sold to', render: rowName },
            { key: 'rate', header: 'Rate', numeric: true, render: (r) => `${Number(r.rate)}%` },
            { key: 'hsn', header: 'HSN', render: (r) => <span className="num">{r.hsn ?? 'Not set'}</span> },
            { key: 'qty', header: 'Cylinders', numeric: true, render: (r) => r.quantity },
            { key: 'taxable', header: 'Value before GST ₹', numeric: true, render: (r) => <Money value={Number(r.taxable)} exact bare /> },
            { key: 'cgst', header: 'CGST ₹', numeric: true, render: (r) => <Money value={Number(r.cgst)} exact bare /> },
            { key: 'sgst', header: 'SGST ₹', numeric: true, render: (r) => <Money value={Number(r.sgst)} exact bare /> },
            { key: 'total', header: 'With GST ₹', numeric: true, render: (r) => <Money value={Number(r.total)} exact bare /> },
          ]}
          data={report.rows}
          getRowKey={(r) => `${r.registered}-${r.rate}-${r.hsn}`}
          footer={[
            'Total',
            '',
            '',
            report.rows.reduce((sum, r) => sum + r.quantity, 0),
            <Money key="t" value={Number(report.taxable)} exact bare />,
            <Money key="c" value={Number(report.cgst)} exact bare />,
            <Money key="s" value={Number(report.sgst)} exact bare />,
            <Money key="a" value={Number(report.total)} exact bare />,
          ]}
        />
      )}
    </>
  )
}

/** The sum an accountant does on paper: opening + on sales − on purchases − paid = still to pay. */
function Owed({ report }: { report: GstReportOut }) {
  const closing = Number(report.closing)
  const line = (label: string, value: string, sign = '') => (
    <div className="flex items-center justify-between gap-6 py-1">
      <span className="text-muted">{label}</span>
      <span>
        {sign} <Money value={Number(value)} exact />
      </span>
    </div>
  )
  return (
    <div className="flex flex-wrap items-end justify-between gap-5 border-t border-line px-[18px] py-4">
      <div className="w-full max-w-[380px] text-[13px]">
        {line('Carried from before', report.opening)}
        {line('GST in the sales', report.tax_on_sales, '+')}
        {line('GST on purchases, to claim', report.credit, '−')}
        {line('Paid in this month', report.paid, '−')}
        <div
          className={cn(
            'mt-1 flex items-center justify-between gap-6 border-t border-line pt-2 font-display text-[15px] font-bold',
            closing > 0 ? 'text-bad' : 'text-ok',
          )}
        >
          <span>{closing > 0 ? 'To pay at the month end' : closing < 0 ? 'Left to claim' : 'Nothing to pay'}</span>
          <Money value={Math.abs(closing)} exact />
        </div>
        {Number(report.returned) ? (
          <p className="mt-1.5 text-[12px] text-muted">
            Goods worth <Money value={Number(report.returned)} exact /> came back from customers. They are already taken off.
          </p>
        ) : null}
        {Number(report.paid_later) ? (
          <p className="mt-1.5 text-[12px] text-muted">
            <Money value={Number(report.paid_later)} exact /> was paid after this month ended.
          </p>
        ) : null}
      </div>
      <p className="max-w-[340px] text-[12.5px] text-muted">
        When you pay the government, enter it in{' '}
        <Link to="/owner-money" className="font-semibold text-navy hover:text-orange">
          Owner &amp; Staff
        </Link>{' '}
        as &ldquo;GST paid&rdquo;. It is not an expense: the tax was never your money.
      </p>
    </div>
  )
}
