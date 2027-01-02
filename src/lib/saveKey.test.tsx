import { QueryClient } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { customFetch } from '@/api/fetcher'
import { refreshAfterSave } from '@/app/refreshAfterSave'
import { useSaveKey } from './saveKey'

const keyOf = (hook: { current: ReturnType<typeof useSaveKey> }) => hook.current.request.headers['Idempotency-Key']

async function post(hook: { current: ReturnType<typeof useSaveKey> }, status: number, detail: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail }), { status })))
  await customFetch('/v1/expenses', { method: 'POST', ...hook.current.request })
}

describe('The key of an entry', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is kept for a retry, and changes once the server says the entry is already saved', async () => {
    const { result, rerender } = renderHook(() => useSaveKey())
    const first = keyOf(result)
    await post(result, 409, '2026-12-01 is closed')
    rerender()
    expect(keyOf(result)).toBe(first)
    await post(result, 409, 'This entry was already saved before you changed it. Look for it in the list.')
    rerender()
    expect(keyOf(result)).not.toBe(first)
  })
})

describe('After a save', () => {
  it.each([
    [201, true],
    [409, true],
    [400, false],
  ])('status %i makes what was loaded old: %s', async (status, isOld) => {
    const client: QueryClient = new QueryClient({ mutationCache: refreshAfterSave(() => client) })
    client.setQueryData(['dues'], 1)
    await client.getMutationCache().build(client, { mutationFn: async () => ({ status }) }).execute(undefined)
    expect(client.getQueryState(['dues'])?.isInvalidated).toBe(isOld)
  })
})
