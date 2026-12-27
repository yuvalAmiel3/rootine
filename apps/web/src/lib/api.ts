import { userSchema, type LoginInput, type RegisterInput, type User } from '@rootine/shared'

// A non-2xx answer from the API. status 0 means the request never got an answer (network down).
// retryAfter is the Retry-After header in seconds, when the API sent one (rate limits).
export class ApiError extends Error {
  status: number
  retryAfter?: number

  constructor(status: number, message: string, retryAfter?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.retryAfter = retryAfter
  }
}

// Same origin as the page (Vite proxies /api in dev, nginx in production), so the httpOnly
// session cookie is sent automatically and the browser adds the Origin header the API checks.
// Node's fetch (tests) needs an absolute URL, hence the origin.
export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  // FormData is left alone: the browser sets multipart/form-data with its boundary itself.
  if (init.body !== undefined && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  let res: Response
  try {
    res = await fetch(new URL(path, window.location.origin), { ...init, headers })
  } catch {
    throw new ApiError(0, 'Network error')
  }

  if (!res.ok) throw new ApiError(res.status, await readMessage(res), readRetryAfter(res))
  return res
}

// Retry-After as whole seconds (the API sends seconds, not a date); anything else is ignored.
function readRetryAfter(res: Response): number | undefined {
  const value = res.headers.get('Retry-After')
  if (value === null || !/^\d+$/.test(value.trim())) return undefined
  return Number(value)
}

async function readMessage(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json()
    if (typeof body === 'object' && body !== null && 'message' in body) {
      if (typeof body.message === 'string') return body.message
    }
  } catch {
    // not JSON: fall through
  }
  return res.statusText || `Request failed (${res.status})`
}

// The API answers `{ user }`. Parsing it means a contract change fails loudly here.
async function readUser(res: Response): Promise<User> {
  const body = (await res.json()) as { user?: unknown }
  return userSchema.parse(body.user)
}

function postJson(path: string, body?: unknown): Promise<Response> {
  return request(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

// 401 is a normal answer ("nobody is signed in"), not an error.
export async function getMe(): Promise<User | null> {
  try {
    return await readUser(await request('/api/auth/me'))
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export async function login(input: LoginInput): Promise<User> {
  return readUser(await postJson('/api/auth/login', input))
}

export async function register(input: RegisterInput): Promise<User> {
  return readUser(await postJson('/api/auth/register', input))
}

export async function demoLogin(): Promise<User> {
  return readUser(await postJson('/api/auth/demo'))
}

export async function logout(): Promise<void> {
  await postJson('/api/auth/logout')
}
