import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AlertsPage } from './AlertsPage'

vi.mock('@/auth/useAuth', () => ({
  useAuth: () => ({ role: 'super_admin', user: { id: 'u1', name: 'Owner' }, logout: () => undefined }),
}))

const alert = {
  id: 'x1',
  rule: 'cash_count',
  severity: 'critical',
  title: '₹300 cash missing on 01-12-2026',
  detail: 'The notes counted were less than the entries say.',
  fix: 'Look for an expense.',
  amount: '-300.00',
  business_date: '2026-12-01',
  link: '/day-sheet?date=2026-12-01',
  owner_only: false,
  from_start: false,
  status: 'open',
  first_seen: '2026-12-01T10:00:00Z',
  resolved_at: null,
  reviewed_at: null,
  reviewed_by: null,
  review_note: null,
}
const body = { checked_at: '2026-12-02T10:00:00Z', open_critical: 1, open_warning: 0, open_info: 0, open_old: 0, alerts: [alert] }

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <AlertsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AlertsPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('says what is wrong, how to fix it, and lets the owner set it aside with a reason', async () => {
    const posted: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          posted.push(`${url} ${String(init.body)}`)
          return new Response(null, { status: 204 })
        }
        return new Response(JSON.stringify(body), { status: 200 })
      }),
    )
    show()
    expect(await screen.findByText(alert.title)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alerts: 1 to fix' })).toHaveAttribute('href', '/alerts')
    expect(screen.getByRole('link', { name: /^Open/ })).toHaveAttribute('href', alert.link)
    fireEvent.click(screen.getByRole('button', { name: "It's fine" }))
    fireEvent.change(screen.getByLabelText('Why is it fine?'), { target: { value: 'found it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set aside' }))
    await waitFor(() => expect(posted[0]).toContain('/v1/alerts/x1/review {"reason":"found it"}'))
  })

  it('keeps gaps from before the first check apart, and sets them all aside at once', async () => {
    const posted: string[] = []
    const old = { ...body, open_critical: 0, open_old: 1, alerts: [{ ...alert, from_start: true }] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method !== 'POST') return new Response(JSON.stringify(old), { status: 200 })
        posted.push(url)
        return new Response(null, { status: 204 })
      }),
    )
    show()
    expect(await screen.findByText('Nothing new to fix.')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Set all 1 aside'))
    fireEvent.change(screen.getByLabelText('Why are they fine?'), { target: { value: 'before the app' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set aside' }))
    await waitFor(() => expect(posted[0]).toContain('/v1/alerts/review-old'))
  })

  it('says the figures could not be loaded when the server fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })))
    show()
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
    expect(screen.queryByText('Nothing to fix.')).not.toBeInTheDocument()
  })
})
