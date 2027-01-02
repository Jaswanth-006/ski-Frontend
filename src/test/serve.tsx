import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'

export interface Call {
  url: string
  method: string
  body: unknown
}

/** Fake server: answers by url part (first match wins), anything else is an empty list. */
export function serve(answers: Record<string, unknown>, status = 200): Call[] {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null })
      const part = Object.keys(answers).find((k) => url.includes(k))
      return new Response(JSON.stringify(part ? answers[part] : []), { status: method === 'GET' ? 200 : status })
    }),
  )
  return calls
}

export function show(page: ReactNode, path = '/') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </QueryClientProvider>,
  )
}
