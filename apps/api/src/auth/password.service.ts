import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, { type: argon2.argon2id });
  }

  /**
   * Returns false for a wrong password, a malformed hash, or when there is no hash at all
   * (unknown email, or an account without a password such as the demo user).
   * With no hash it still does a full verification against a dummy hash, so the response
   * time doesn't reveal whether the account exists.
   */
  async verify(hash: string | null | undefined, plain: string): Promise<boolean> {
    const target = hash ?? (await this.getDummyHash());
    let matches = false;
    try {
      matches = await argon2.verify(target, plain);
    } catch {
      // Malformed hash: treat as a mismatch.
    }
    return hash ? matches : false;
  }

  // Same parameters as real hashes, so the verification takes the same time. Created once, lazily.
  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    return this.dummyHash;
  }
}
