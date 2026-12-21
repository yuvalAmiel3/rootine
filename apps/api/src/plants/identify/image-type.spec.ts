import { detectImageType } from './image-type';

const bytes = (...values: number[]) => Buffer.from(values);

describe('detectImageType', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0x00))).toBe('image/jpeg');
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00))).toBe('image/png');
    expect(detectImageType(Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1'))).toBe('image/webp');
  });

  it.each([
    ['text', Buffer.from('hello, I am not an image')],
    ['a GIF', Buffer.from('GIF89a......')],
    ['a WAV file (RIFF, but not WEBP)', Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1')],
    ['an empty file', Buffer.alloc(0)],
    ['a truncated PNG header', bytes(0x89, 0x50, 0x4e)],
  ])('rejects %s', (_label, data) => {
    expect(detectImageType(data)).toBeNull();
  });
});
