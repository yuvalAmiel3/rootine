import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { LoginInput, RegisterInput, User } from '@rootine/shared';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';
import { toUserDto, userSelect } from './user.mapper';

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  async register(input: RegisterInput): Promise<{ user: User; token: string; expiresAt: Date }> {
    // Hash before opening the transaction: argon2 is slow and shouldn't hold a DB connection.
    const passwordHash = await this.passwords.hash(input.password);

    try {
      // User and session are created together or not at all.
      const { user, session } = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: input.email, passwordHash, displayName: input.displayName },
          select: userSelect,
        });
        const session = await this.sessions.create(user.id, tx);
        return { user, session };
      });
      return { user: toUserDto(user), ...session };
    } catch (error) {
      // Rely on the unique index (P2002) instead of check-then-insert, which races.
      if (isUniqueViolation(error)) throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  /**
   * Always issues a NEW session id (prevents session fixation). If the request already carried
   * a session cookie, that old session is ended in the same transaction.
   */
  async login(
    input: LoginInput,
    previousToken?: string,
  ): Promise<{ user: User; token: string; expiresAt: Date }> {
    const found = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { ...userSelect, passwordHash: true },
    });

    // Unknown email, wrong password and passwordless accounts all fail identically, and
    // verify() takes the same time for each, so neither the message nor the timing leaks which.
    const valid = await this.passwords.verify(found?.passwordHash, input.password);
    if (!found || !valid) throw new UnauthorizedException('Invalid email or password');

    const session = await this.prisma.$transaction(async (tx) => {
      if (previousToken) await this.sessions.deleteByToken(previousToken, tx);
      return this.sessions.create(found.id, tx);
    });
    return { user: toUserDto(found), ...session };
  }

  /** Ends the session. Does nothing (no error) if there is none, so logout can be repeated. */
  async logout(token?: string): Promise<void> {
    if (token) await this.sessions.deleteByToken(token);
  }
}
