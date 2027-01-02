import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { lastMonth } from '@/lib/date'
import { serve, show, type Call } from '@/test/serve'
import { appliedText } from './applied'
import { GstPage } from './GstPage'

vi.mock('@/components/app/AppShell', () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const settings = { legal_name: 'Sri Gas', gstin: '33ABCDE1234F1Z5', start_date: '2026-12-01' }
const rate = { id: 'r1', cylinder_type_id: 't1', label: '14.2 kg', rate: '5.00', hsn: '27111900', effective_date: '2026-12-01' }
const report = {
  month: '2026-12', started: true, taxable: '1000.00', cgst: '25.00', sgst: '25.00', total: '1050.00',
  opening: '10.00', tax_on_sales: '50.00', credit: '20.00', paid: '5.00', closing: '35.00', paid_later: '0', warnings: ['A cylinder has no rate'],
  rows: [{ registered: true, rate: '5.00', hsn: '27111900', quantity: 1, taxable: '1000.00', cgst: '25.00', sgst: '25.00', total: '1050.00' }],
}
const types = [
  { id: 't1', code: 'D14', label: '14.2 kg', is_active: true },
  { id: 't2', code: 'C19', label: '19 kg', is_active: true },
]
const applied = { sales_changed: 2, sales_on_closed_days: 0, closed_days: [] }
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT')

describe('GstPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('asks only for the business details first', async () => {
    const calls = serve({ '/gst/setup': { settings: null, rates: [] }, '/gst/settings': applied })
    show(<GstPage />)
    fireEvent.change(await screen.findByLabelText('Name on the GST certificate'), { target: { value: 'Sri Gas' } })
    expect(screen.queryByLabelText('GST %')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/GSTIN/), { target: { value: '33abcde1234f1z5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('status')).toHaveTextContent('2 sales')
    expect(puts(calls)[0].body).toMatchObject({ legal_name: 'Sri Gas', gstin: '33ABCDE1234F1Z5' })
    expect(calls.some((c) => c.url.includes('/gst/report'))).toBe(false)
  })

  it('shows what to pay, the warnings, and which cylinder has no rate', async () => {
    const calls = serve({ '/gst/setup': { settings, rates: [rate] }, '/gst/report': report, '/gst/rates': applied, '/cylinder-types': types })
    show(<GstPage />)
    expect(await screen.findByText('To pay at the month end')).toBeInTheDocument()
    expect(screen.getByText('₹35')).toBeInTheDocument()
    expect(screen.getByText('A cylinder has no rate')).toBeInTheDocument()
    expect(await screen.findByText(/Still without a rate: 19 kg/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Cylinder'), { target: { value: 't2' } })
    fireEvent.change(screen.getByLabelText('GST %'), { target: { value: '18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }))
    await waitFor(() => expect(puts(calls)).toHaveLength(1))
    expect(puts(calls)[0].body).toEqual({ cylinder_type_id: 't2', rate: 18, hsn: '27111900', effective_date: '2026-12-01' })
  })

  it('says why the server refused', async () => {
    serve({ '/gst/setup': { settings, rates: [] }, '/gst/report': report, '/gst/settings': { detail: [{ msg: 'Value error, Check the GSTIN' }] } }, 422)
    show(<GstPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Check the GSTIN')).toBeInTheDocument()
  })

  it('saves the file for the return and shows what to check in it', async () => {
    serve({ '/gst/setup': { settings, rates: [rate] }, '/gst/report': report, '/gst/gstr1': { file_name: 'gstr1.json', data: { fp: '122026' }, warnings: ['Bill 7 is missing'] } })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
    show(<GstPage />)
    const button = await screen.findByRole('button', { name: 'GSTR-1 file' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(await screen.findByText('Bill 7 is missing')).toBeInTheDocument()
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })
})

describe('GST wording', () => {
  it('opens with the month before this one, also in January', () => {
    expect(lastMonth('2027-01-05')).toBe('2026-12')
    expect(lastMonth('2026-12-31')).toBe('2026-11')
  })

  it('names the closed days that were left alone', () => {
    expect(appliedText({ sales_changed: 1, sales_on_closed_days: 3, closed_days: ['2026-12-01'] })).toContain('3 on closed days stayed as they were (01-12-2026)')
  })
})
