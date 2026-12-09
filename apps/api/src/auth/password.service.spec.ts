import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with argon2id and verifies the right password', async () => {
    const hash = await service.hash('correct horse');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await service.verify(hash, 'correct horse')).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await service.hash('correct horse');
    expect(await service.verify(hash, 'wrong horse')).toBe(false);
  });

  it('salts: hashing the same password twice gives different hashes', async () => {
    expect(await service.hash('same')).not.toBe(await service.hash('same'));
  });

  it('returns false (does not throw) for a malformed hash', async () => {
    expect(await service.verify('not-a-hash', 'whatever')).toBe(false);
  });

  it('returns false when there is no hash (unknown email or passwordless account)', async () => {
    expect(await service.verify(null, 'whatever')).toBe(false);
    expect(await service.verify(undefined, 'whatever')).toBe(false);
  });
});
