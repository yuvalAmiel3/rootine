import type { User } from '@rootine/shared'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import * as api from './api'

export const meQueryKey = ['auth', 'me'] as const

// Who is signed in: the User, or null when nobody is. Errors (network, 5xx) are real errors.
export function useMe() {
  return useQuery({ queryKey: meQueryKey, queryFn: api.getMe })
}

// Store the new session user and drop every other cached query, so data loaded for the
// previous user (or for nobody) can never be shown to the next one.
function setSession(queryClient: QueryClient, user: User | null) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== meQueryKey[0] })
  queryClient.setQueryData(meQueryKey, user)
}

function useSessionMutation<TVariables>(fn: (variables: TVariables) => Promise<User>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (user) => setSession(queryClient, user),
  })
}

export const useLogin = () => useSessionMutation(api.login)
export const useRegister = () => useSessionMutation(api.register)
export const useDemoLogin = () => useSessionMutation(() => api.demoLogin())

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.logout,
    onSuccess: () => setSession(queryClient, null),
  })
}
