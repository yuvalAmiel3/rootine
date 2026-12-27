import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import { testUser } from '@/test/handlers'
import { ApiError, demoLogin, getMe, login, logout, register, request } from './api'

describe('getMe', () => {
  it('returns the signed-in user', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({ user: testUser })))

    await expect(getMe()).resolves.toEqual(testUser)
  })

  it('returns null on 401: nobody is signed in', async () => {
    await expect(getMe()).resolves.toBeNull()
  })

  it('throws ApiError for a server error', async () => {
    server.use(
      http.get('/api/auth/me', () => HttpResponse.json({ message: 'Boom' }, { status: 500 })),
    )

    await expect(getMe()).rejects.toMatchObject({ name: 'ApiError', status: 500, message: 'Boom' })
  })

  it('throws ApiError with status 0 when the network fails', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.error()))

    const error = await getMe().catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, message: 'Network error' })
  })

  it('rejects a response that does not match the user contract', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ user: { ...testUser, createdAt: 'yesterday' } }),
      ),
    )

    await expect(getMe()).rejects.toThrow()
  })
})

describe('login', () => {
  it('posts the credentials as JSON and returns the user', async () => {
    let received: { body: unknown; contentType: string | null } | undefined
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        received = { body: await request.json(), contentType: request.headers.get('content-type') }
        return HttpResponse.json({ user: testUser })
      }),
    )

    const user = await login({ email: 'ada@example.com', password: 'secret-password' })

    expect(user).toEqual(testUser)
    expect(received).toEqual({
      body: { email: 'ada@example.com', password: 'secret-password' },
      contentType: 'application/json',
    })
  })

  it('throws ApiError 401 with the server message for wrong credentials', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ message: 'Invalid email or password' }, { status: 401 }),
      ),
    )

    await expect(login({ email: 'ada@example.com', password: 'wrong' })).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password',
    })
  })

  it('throws ApiError 429 when rate limited', async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json({ message: 'Too Many' }, { status: 429 })),
    )

    await expect(login({ email: 'ada@example.com', password: 'x' })).rejects.toMatchObject({
      status: 429,
    })
  })
})

describe('register', () => {
  it('returns the new user', async () => {
    await expect(
      register({ email: 'ada@example.com', password: 'secret-password' }),
    ).resolves.toEqual(testUser)
  })

  it('throws ApiError 409 for a duplicate email', async () => {
    server.use(
      http.post('/api/auth/register', () =>
        HttpResponse.json({ message: 'Email already registered' }, { status: 409 }),
      ),
    )

    await expect(
      register({ email: 'ada@example.com', password: 'secret-password' }),
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe('demoLogin and logout', () => {
  it('demoLogin returns the demo user', async () => {
    await expect(demoLogin()).resolves.toEqual(testUser)
  })

  it('logout resolves on 204', async () => {
    await expect(logout()).resolves.toBeUndefined()
  })
})

describe('request with FormData', () => {
  it('leaves the content type to the browser so the multipart boundary is set', async () => {
    let contentType: string | null = 'unset'
    server.use(
      http.post('/api/upload', ({ request }) => {
        contentType = request.headers.get('content-type')
        return HttpResponse.json({})
      }),
    )
    const form = new FormData()
    form.append('photo', new Blob(['x']), 'x.jpg')

    await request('/api/upload', { method: 'POST', body: form })

    expect(contentType).toMatch(/^multipart\/form-data; boundary=/)
  })
})

describe('ApiError.retryAfter', () => {
  const fail = (headers: Record<string, string>) =>
    server.use(http.get('/api/x', () => HttpResponse.json({ message: 'Slow down' }, { status: 429, headers })))

  it.each([
    ['whole seconds', '45', 45],
    ['seconds with spaces', ' 90 ', 90],
    ['an HTTP date (not used)', 'Wed, 21 Oct 2026 07:28:00 GMT', undefined],
    ['a fraction', '1.5', undefined],
    ['a negative number', '-5', undefined],
    ['empty', '', undefined],
  ])('reads Retry-After as %s', async (_name, header, expected) => {
    fail({ 'Retry-After': header })
    await expect(request('/api/x')).rejects.toMatchObject({ status: 429, retryAfter: expected })
  })

  it('is undefined when there is no Retry-After header', async () => {
    fail({})
    const error = await request('/api/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).retryAfter).toBeUndefined()
  })
})
