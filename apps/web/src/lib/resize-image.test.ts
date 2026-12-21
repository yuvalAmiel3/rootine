import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_SIDE, resizeImage, UnreadableImageError } from './resize-image'

// jsdom has no image decoding or canvas, so both are stubbed: these tests check our sizing,
// fallbacks and cleanup, not the browser's JPEG encoder.
function stubBrowser({ width, height, encoded = new Blob(['jpeg']) as Blob | null }: { width: number; height: number; encoded?: Blob | null }) {
  const bitmap = { width, height, close: vi.fn() }
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: vi.fn((callback: (blob: Blob | null) => void) => callback(encoded)),
  }
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
  vi.spyOn(document, 'createElement').mockReturnValue(canvas as unknown as HTMLCanvasElement)
  return { bitmap, canvas, context }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('resizeImage', () => {
  it('scales a large landscape photo to a long side of 1024 and keeps the proportions', async () => {
    const { canvas, bitmap } = stubBrowser({ width: 4032, height: 3024 })

    await resizeImage(new Blob(['x']))

    expect([canvas.width, canvas.height]).toEqual([MAX_SIDE, 768])
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('scales a portrait photo by its height', async () => {
    const { canvas } = stubBrowser({ width: 3000, height: 4000 })
    await resizeImage(new Blob(['x']))
    expect([canvas.width, canvas.height]).toEqual([768, MAX_SIDE])
  })

  it('never enlarges a small photo', async () => {
    const { canvas } = stubBrowser({ width: 300, height: 200 })
    await resizeImage(new Blob(['x']))
    expect([canvas.width, canvas.height]).toEqual([300, 200])
  })

  it('encodes JPEG at 0.85 on a white background', async () => {
    const { canvas, context } = stubBrowser({ width: 10, height: 10 })
    const result = await resizeImage(new Blob(['x']))
    expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85)
    expect(context.fillStyle).toBe('#fff')
    expect(result).toBeInstanceOf(Blob)
  })

  it('throws UnreadableImageError when the browser cannot decode the file', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad')))
    await expect(resizeImage(new Blob(['not an image']))).rejects.toBeInstanceOf(UnreadableImageError)
  })

  it('throws UnreadableImageError, and still frees the bitmap, when encoding fails', async () => {
    const { bitmap } = stubBrowser({ width: 10, height: 10, encoded: null })
    await expect(resizeImage(new Blob(['x']))).rejects.toBeInstanceOf(UnreadableImageError)
    expect(bitmap.close).toHaveBeenCalled()
  })
})
