import type { User } from '@rootine/shared';

// The columns that are safe to expose. Selecting only these keeps password_hash out of memory too.
export const userSelect = { id: true, email: true, displayName: true, createdAt: true } as const;

export function toUserDto(user: {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
}): User {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt.toISOString(),
  };
}
