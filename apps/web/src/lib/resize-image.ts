export const MAX_SIDE = 1024
export const JPEG_QUALITY = 0.85

// The browser could not read the file as an image (not an image, or a format it cannot decode).
export class UnreadableImageError extends Error {
  constructor() {
    super('The file could not be read as an image')
    this.name = 'UnreadableImageError'
  }
}

// Shrinks a photo so its long side is at most MAX_SIDE and re-encodes it as JPEG. Phone photos are
// several MB; this keeps the upload small and the model fast. Drawing onto a canvas also drops
// EXIF data, including the GPS position, so it never leaves the device. Never enlarges.
export async function resizeImage(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file) // applies the EXIF rotation by default
  } catch {
    throw new UnreadableImageError()
  }

  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new UnreadableImageError()
    // JPEG has no transparency: a transparent PNG would turn black without this.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    )
    if (!blob) throw new UnreadableImageError()
    return blob
  } finally {
    bitmap.close()
  }
}
