import { useQuery } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { useAuthStore } from '@/state/auth'
import { Providers } from './providers'

/** Like useAuth: asks the server who is signed in, and only with a token. */
function WhoAmI() {
  const token = useAuthStore((s) => s.accessToken)
  const me = useQuery({
    queryKey: ['me'],
    enabled: !!token,
    queryFn: async () => (useAuthStore.getState().accessToken === 'expired' ? 'refused' : token),
  })
  return <div>{token ? (me.data ?? 'loading') : 'signed out'}</div>
}

describe('Providers', () => {
  beforeEach(() => useAuthStore.getState().clear())

  it('asks again who is signed in after an expired session', async () => {
    useAuthStore.getState().setTokens('expired', 'r1')
    render(
      <Providers>
        <WhoAmI />
      </Providers>,
    )
    expect(await screen.findByText('refused')).toBeInTheDocument()
    act(() => useAuthStore.getState().clear())
    act(() => useAuthStore.getState().setTokens('new', 'r2'))
    expect(await screen.findByText('new')).toBeInTheDocument()
  })

  it('does not show one person what was loaded for another', async () => {
    useAuthStore.getState().setTokens('owner', 'r1')
    render(
      <Providers>
        <WhoAmI />
      </Providers>,
    )
    expect(await screen.findByText('owner')).toBeInTheDocument()
    act(() => useAuthStore.getState().clear())
    act(() => useAuthStore.getState().setTokens('office', 'r2'))
    expect(screen.queryByText('owner')).not.toBeInTheDocument()
    expect(await screen.findByText('office')).toBeInTheDocument()
  })

  it('keeps what is loaded when the session is only renewed', async () => {
    useAuthStore.getState().setTokens('first', 'r1')
    render(
      <Providers>
        <WhoAmI />
      </Providers>,
    )
    expect(await screen.findByText('first')).toBeInTheDocument()
    act(() => useAuthStore.getState().setTokens('second', 'r2'))
    expect(screen.getByText('first')).toBeInTheDocument()
  })
})
