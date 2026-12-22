import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { ApiError } from './api'
import { uploadPhoto } from './photos-api'

const UPLOAD_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f'
const STORAGE = 'https://rootine-photos.s3.eu-central-1.amazonaws.com/'
const permission = { uploadId: UPLOAD_ID, url: STORAGE, fields: { 'Content-Type': 'image/jpeg', key: 'pending/u/x.jpg', Policy: 'p' } }
const photo = new Blob(['jpeg'], { type: 'image/jpeg' })

afterEach(() => vi.unstubAllGlobals())

describe('uploadPhoto', () => {
  it('asks the API for permission, then sends the fields first and the file last to the address it names', async () => {
    server.use(
      http.post('/api/photo-uploads', () => HttpResponse.json(permission, { status: 201 })),
      http.post(STORAGE, () => new HttpResponse(null, { status: 204 })),
    )
    const sent: { url: string; form: FormData }[] = []
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body instanceof FormData) sent.push({ url: String(input), form: init.body })
      return realFetch(input, init)
    })

    await expect(uploadPhoto(photo)).resolves.toBe(UPLOAD_ID)

    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe(STORAGE)
    expect([...sent[0].form.keys()]).toEqual(['Content-Type', 'key', 'Policy', 'file'])
    expect(sent[0].form.get('file')).toBeInstanceOf(Blob)
  })

  it('stops at the API when it refuses, and sends nothing to storage', async () => {
    let storageCalls = 0
    server.use(
      http.post('/api/photo-uploads', () => HttpResponse.json({ message: 'Daily photo limit reached' }, { status: 429 })),
      http.post(STORAGE, () => (storageCalls++, new HttpResponse(null, { status: 204 }))),
    )

    await expect(uploadPhoto(photo)).rejects.toMatchObject({ status: 429, message: 'Daily photo limit reached' })
    expect(storageCalls).toBe(0)
  })

  it('throws ApiError with the storage status when storage refuses the file', async () => {
    server.use(
      http.post('/api/photo-uploads', () => HttpResponse.json(permission, { status: 201 })),
      http.post(STORAGE, () => new HttpResponse('<Error><Code>AccessDenied</Code></Error>', { status: 403 })),
    )

    const error = await uploadPhoto(photo).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 403 })
  })

  it('turns a network failure to storage into an ApiError with status 0', async () => {
    server.use(
      http.post('/api/photo-uploads', () => HttpResponse.json(permission, { status: 201 })),
      http.post(STORAGE, () => HttpResponse.error()),
    )

    await expect(uploadPhoto(photo)).rejects.toMatchObject({ status: 0 })
  })

  it('fails loudly when the permission does not match the shared schema', async () => {
    server.use(http.post('/api/photo-uploads', () => HttpResponse.json({ uploadId: 'nope' }, { status: 201 })))
    await expect(uploadPhoto(photo)).rejects.toThrow()
  })
})
