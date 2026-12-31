import { fireEvent, screen, waitFor } from '@testing-library/react'
import { serve, show } from '@/test/serve'
import { DailyChecklist } from './DailyChecklist'
import { DayCountCard } from './DayCountCard'

const types = [{ id: 't1', code: 'D14', label: '14.2 kg', is_active: true }]
const none = { business_date: '2026-12-31', cash: null, expected_cash: null, note: null, cylinders: [] }

describe('Daily work', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lists the day in order and says what is left', async () => {
    serve({
      '/checklist': {
        business_date: '2026-12-31',
        items: [
          { key: 'sales', title: "Enter today's sales", detail: '4 entered so far.', done: true, link: '/sales' },
          { key: 'close', title: 'Close the day', detail: 'Do this last.', done: false, link: '/day-sheet' },
        ],
        setup: [{ key: 'gst', title: 'GST', detail: 'Add your GSTIN.', done: false, link: '/gst' }],
      },
    })
    show(<DailyChecklist />)
    expect(await screen.findByText('1 of 2 done')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Close the day/ })).toHaveAttribute('href', '/day-sheet')
    expect(screen.getByText(/Finish the setup/)).toBeInTheDocument()
  })

  it('saves only what was counted, without showing the expected amount first', async () => {
    const calls = serve({ '/count': none, '/cylinder-types': types })
    show(<DayCountCard date="2026-12-31" isLocked={false} />)
    fireEvent.change(await screen.findByLabelText('Cash in the box'), { target: { value: '900.5' } })
    fireEvent.change(await screen.findByLabelText('14.2 kg full'), { target: { value: '0' } })
    expect(screen.queryByText('Books say')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save the count' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      cash: 900.5,
      note: null,
      cylinders: [{ cylinder_type_id: 't1', condition: 'full', counted: 0 }],
    })
  })

  it('shows what is missing after the count', async () => {
    const cylinders = [{ cylinder_type_id: 't1', condition: 'full', label: '14.2 kg', counted: 9, expected: 9 }]
    serve({ '/count': { ...none, cash: '900.00', expected_cash: '1000.00', note: 'tea', cylinders }, '/cylinder-types': types })
    show(<DayCountCard date="2026-12-31" isLocked={false} />)
    expect(await screen.findByText(/missing/)).toHaveTextContent('100 missing')
    expect(screen.getByText('Matches')).toBeInTheDocument()
  })
})
