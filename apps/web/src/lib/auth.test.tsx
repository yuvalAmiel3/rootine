import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { testUser } from '@/test/handlers'
import { server } from '@/test/server'
import { ApiError } from './api'
import { meQueryKey, useDemoLogin, useLogin, useLogout, useMe, useRegister } from './auth'
import { createQueryClient } from './query-client'

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

const credentials = { email: 'ada@example.com', password: 'secret-password' }
const me = (queryClient: QueryClient) => queryClient.getQueryData(meQueryKey)

describe('useMe', () => {
  it('is null when nobody is signed in', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useMe(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('is the user when a session exists', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({ user: testUser })))
    const { wrapper } = setup()
    const { result } = renderHook(() => useMe(), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual(testUser))
  })

  it('reports a server error instead of "signed out"', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({}, { status: 503 })))
    const { wrapper } = setup()
    const { result } = renderHook(() => useMe(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
  })
})

describe('sign-in mutations', () => {
  it.each([
    ['login', () => useLogin(), credentials],
    ['register', () => useRegister(), credentials],
    ['demo login', () => useDemoLogin(), undefined],
  ])('%s stores the user in the me cache', async (_name, useHook, variables) => {
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useHook(), { wrapper })

    await act(() => result.current.mutateAsync(variables as never))

    expect(me(queryClient)).toEqual(testUser)
  })

  it('a failed login leaves the cache alone', async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json({ message: 'No' }, { status: 401 })),
    )
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(meQueryKey, null)
    const { result } = renderHook(() => useLogin(), { wrapper })

    let error: unknown
    await act(async () => {
      error = await result.current.mutateAsync(credentials).catch((e: unknown) => e)
    })

    expect(error).toMatchObject({ status: 401 })
    expect(me(queryClient)).toBeNull()
  })

  it('drops other cached data when a different user signs in', async () => {
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['plants'], ['previous user data'])
    const { result } = renderHook(() => useLogin(), { wrapper })

    await act(() => result.current.mutateAsync(credentials))

    expect(queryClient.getQueryData(['plants'])).toBeUndefined()
  })
})

describe('useLogout', () => {
  it('sets the me cache to null and drops other cached data', async () => {
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(meQueryKey, testUser)
    queryClient.setQueryData(['plants'], ['private'])
    const { result } = renderHook(() => useLogout(), { wrapper })

    await act(() => result.current.mutateAsync())

    expect(me(queryClient)).toBeNull()
    expect(queryClient.getQueryData(['plants'])).toBeUndefined()
  })

  it('keeps the user when the request fails', async () => {
    server.use(http.post('/api/auth/logout', () => HttpResponse.error()))
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(meQueryKey, testUser)
    const { result } = renderHook(() => useLogout(), { wrapper })

    await act(() => result.current.mutateAsync().catch(() => undefined))

    expect(me(queryClient)).toEqual(testUser)
  })
})
