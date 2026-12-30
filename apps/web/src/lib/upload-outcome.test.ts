import type { IdentifyResponse, PlantPhoto } from '@rootine/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { uploadOutcome, type UploadResult } from './upload-outcome';

const photo: PlantPhoto = {
  id: 'photo-1',
  plantId: 'plant-1',
  url: '/photo-1.jpg',
  source: 'diary',
  takenAt: '2026-12-30T12:00:00.000Z',
  createdAt: '2026-12-30T12:00:00.000Z',
};
const scan: IdentifyResponse = {
  isPlant: true,
  candidates: [{ commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.9 }],
  note: null,
  condition: { status: 'healthy', symptoms: [], note: null },
  analysisId: '11111111-1111-4111-8111-111111111111',
};

const ok = <T>(value: T): PromiseSettledResult<T> => ({ status: 'fulfilled', value });
const failed = <T>(reason: unknown): PromiseSettledResult<T> => ({ status: 'rejected', reason });
const outcome = (result: Partial<UploadResult>) => uploadOutcome({ photo: ok(photo), scan: ok(scan), ...result });
const read = (changes: Partial<IdentifyResponse>) => outcome({ scan: ok({ ...scan, ...changes }) });

describe('uploadOutcome', () => {
  it('is "read" when the photo is saved and a plant was read', () => {
    expect(outcome({})).toBe('read');
  });

  it('is "read" for a symptom, and for a health that is "unclear"', () => {
    expect(read({ condition: { status: 'symptom', symptoms: ['drooping'], note: null } })).toBe('read');
    expect(read({ condition: { status: 'unclear', symptoms: [], note: null } })).toBe('read');
  });

  it('is "read" for a plant the model could not name', () => {
    expect(read({ candidates: [] })).toBe('read');
  });

  it.each([
    ['the daily limit', new ApiError(429, 'Too many')],
    ['the AI being off', new ApiError(503, 'Unavailable')],
    ['a timeout', new ApiError(504, 'Too long')],
    ['no network', new ApiError(0, 'Network error')],
  ])('is "saved-unread" when the photo is saved and the scan failed: %s', (_, error) => {
    expect(outcome({ scan: failed(error) })).toBe('saved-unread');
  });

  it('is "saved-unread" when no plant was found', () => {
    expect(read({ isPlant: false, candidates: [] })).toBe('saved-unread');
  });

  it('is "saved-unread" when the server did not keep the scan (no analysisId)', () => {
    expect(read({ analysisId: undefined })).toBe('saved-unread');
  });

  it('is "failed" when the photo was not saved, even though it was read', () => {
    expect(outcome({ photo: failed(new ApiError(0, 'Network error')) })).toBe('failed');
  });

  it('is "failed" when neither worked', () => {
    expect(outcome({ photo: failed(new ApiError(500, 'x')), scan: failed(new ApiError(500, 'x')) })).toBe('failed');
  });
});
