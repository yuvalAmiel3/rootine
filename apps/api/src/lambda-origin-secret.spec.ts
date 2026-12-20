import { isOriginVerified, ORIGIN_SECRET_HEADER } from './lambda-origin-secret';

describe('isOriginVerified', () => {
  it('accepts a request that carries the secret', () => {
    expect(isOriginVerified({ [ORIGIN_SECRET_HEADER]: 's3cret' }, 's3cret')).toBe(true);
  });

  it('rejects a wrong secret, including one of a different length', () => {
    expect(isOriginVerified({ [ORIGIN_SECRET_HEADER]: 'wrong' }, 's3cret')).toBe(false);
    expect(isOriginVerified({ [ORIGIN_SECRET_HEADER]: 's3cret-and-more' }, 's3cret')).toBe(false);
  });

  it('rejects a request without the header or without any headers', () => {
    expect(isOriginVerified({}, 's3cret')).toBe(false);
    expect(isOriginVerified(undefined, 's3cret')).toBe(false);
  });

  it('rejects everything when no secret is configured', () => {
    expect(isOriginVerified({ [ORIGIN_SECRET_HEADER]: '' }, '')).toBe(false);
    expect(isOriginVerified({ [ORIGIN_SECRET_HEADER]: 'x' }, undefined)).toBe(false);
  });
});
