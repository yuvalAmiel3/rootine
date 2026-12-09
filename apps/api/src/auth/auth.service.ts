import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { LoginInput, RegisterInput, User } from '@rootine/shared';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_USER_EMAIL } from './demo';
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
    @Inject(ENV) private readonly env: Env,
  ) {}

  async register(input: RegisterInput): Promise<{ user: User; token: string; expiresAt: Date }> {
    // Reserved: otherwise someone could register the demo account before it is seeded and
    // then receive every recruiter who clicks "demo".
    if (input.email === DEMO_USER_EMAIL) throw new ConflictException('Email is already registered');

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

    const session = await this.rotateSession(found.id, previousToken);
    return { user: toUserDto(found), ...session };
  }

  /**
   * One-click login as the seeded demo user, no password. Disabled (404) unless
   * DEMO_LOGIN_ENABLED=true. Fails closed (503) if the demo user is missing or has a password,
   * since a demo user with a password means the account was taken over.
   */
  async demoLogin(previousToken?: string): Promise<{ user: User; token: string; expiresAt: Date }> {
    if (!this.env.DEMO_LOGIN_ENABLED) throw new NotFoundException();

    const demo = await this.prisma.user.findUnique({
      where: { email: DEMO_USER_EMAIL },
      select: { ...userSelect, passwordHash: true },
    });
    if (!demo || demo.passwordHash !== null) {
      throw new ServiceUnavailableException('Demo account is not available');
    }

    const session = await this.rotateSession(demo.id, previousToken);
    return { user: toUserDto(demo), ...session };
  }

  // A new session id every time; the one the request came with (if any) ends in the same transaction.
  private rotateSession(userId: string, previousToken?: string) {
    return this.prisma.$transaction(async (tx) => {
      if (previousToken) await this.sessions.deleteByToken(previousToken, tx);
      return this.sessions.create(userId, tx);
    });
  }

  /** Ends the session. Does nothing (no error) if there is none, so logout can be repeated. */
  async logout(token?: string): Promise<void> {
    if (token) await this.sessions.deleteByToken(token);
  }
}
