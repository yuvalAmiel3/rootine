import { ConflictException, Injectable } from '@nestjs/common';
import type { RegisterInput, User } from '@rootine/shared';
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
}
