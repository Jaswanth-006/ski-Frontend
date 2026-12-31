import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { DaySheetOut } from '@/api/generated/model'
import { serve, show } from '@/test/serve'
import { CashCount, CloseDayDialog } from './CloseDay'

const sheet = { business_date: '2026-12-01', expected_cash: '1000.00', is_closed: false } as unknown as DaySheetOut

describe('Closing the day', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows what is missing and sends the count with the note', async () => {
    const calls = serve({ '/close': {} })
    const onDone = vi.fn(async () => undefined)
    const onClose = vi.fn()
    show(<CloseDayDialog sheet={sheet} onClose={onClose} onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Cash you counted'), { target: { value: '900.5' } })
    expect(screen.getByRole('status')).toHaveTextContent('₹99.50 missing')
    fireEvent.change(screen.getByLabelText('What happened, if you know'), { target: { value: 'tea' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close day' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(calls[0].body).toEqual({ counted_cash: 900.5, note: 'tea' })
  })

  it('keeps the dialog open and says why when the server refuses', async () => {
    serve({ '/close': { detail: 'Already closed' } }, 409)
    const onClose = vi.fn()
    show(<CloseDayDialog sheet={sheet} onClose={onClose} onDone={async () => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close without counting' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Already closed')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not show the office what the books expect before the count', () => {
    show(<CloseDayDialog sheet={{ ...sheet, expected_cash: null }} onClose={vi.fn()} onDone={async () => undefined} />)
    fireEvent.change(screen.getByLabelText('Cash you counted'), { target: { value: '900' } })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText(/should be in the box/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close day' })).toBeEnabled()
  })

  it('tells a counted day from one that was never counted', () => {
    const { rerender } = show(<CashCount sheet={{ ...sheet, counted_cash: '1000.00' }} />)
    expect(screen.getByText('Matches')).toBeInTheDocument()
    rerender(<CashCount sheet={{ ...sheet, counted_cash: null }} />)
    expect(screen.getByText(/not counted/)).toBeInTheDocument()
  })
})
