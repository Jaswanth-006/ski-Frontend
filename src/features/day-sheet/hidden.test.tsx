import { fireEvent, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { CashierBoxPage } from '@/features/cashier-box/CashierBoxPage'
import { DayCountCard } from '@/features/daily/DayCountCard'
import { AlertStrip } from '@/features/alerts/AlertStrip'
import { serve, show } from '@/test/serve'
import { exportSheet } from './exportSheet'

vi.mock('@/components/app/AppShell', () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }))

describe('The office before the cash is counted', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is asked to count instead of being shown a wrong zero', async () => {
    serve({ '/v1/cashier-box': { opening: '100', closing: null, hand_cash_opening: '100', hand_cash_collected: '50', hand_cash_repaid: '0', hand_cash_closing: null } })
    show(<CashierBoxPage />)
    expect(await screen.findAllByText('Count the cash first')).toHaveLength(2)
    expect(screen.queryByText(/paid out/)).not.toBeInTheDocument()
  })

  it('can not save a note that would be lost', async () => {
    serve({ '/count': { cash: null, expected_cash: null, cylinders: [] }, '/v1/cylinder-types': [{ id: 't', label: '14.2 kg', is_active: true }] })
    show(<DayCountCard date="2026-12-01" isLocked={false} />)
    fireEvent.change(await screen.findByLabelText('14.2 kg full'), { target: { value: '5' } })
    expect(screen.getByRole('button', { name: 'Save the count' })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'one bent' } })
    expect(screen.getByRole('button', { name: 'Save the count' })).toBeDisabled()
    expect(screen.getByText(/Count the cash too/)).toBeInTheDocument()
  })
})

describe('Day sheet download and alerts', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('says why no file came', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    expect(await exportSheet('2026-12-01')).toMatch(/Could not make the Excel file/)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    expect(await exportSheet('2026-12-01')).toMatch(/Could not reach the server/)
  })

  it('does not say all is well while old gaps are open', async () => {
    serve({ '/v1/alerts': { alerts: [], open_critical: 0, open_warning: 0, open_info: 0, open_old: 4 } })
    show(<AlertStrip />)
    expect(await screen.findByText(/4 from before you started/)).toBeInTheDocument()
    expect(screen.queryByText(/Nothing leaking/)).not.toBeInTheDocument()
  })
})
