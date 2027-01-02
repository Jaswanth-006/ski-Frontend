import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { useAuthStore } from '@/state/auth'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

// What was loaded belongs to whoever was signed in, including the answer to "who am I?": after an
// expired session that answer is a refusal, which would send the next sign-in back to /login.
// A renewed token keeps the same person, so it keeps the data.
useAuthStore.subscribe((now, before) => {
  if (!!now.accessToken !== !!before.accessToken) queryClient.clear()
})

export function Providers({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
