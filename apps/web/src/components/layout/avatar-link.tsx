import type { User } from '@rootine/shared';
import { Link } from 'react-router';

// The round button with the user's initial that opens the profile.
export function AvatarLink({ user }: { user: Pick<User, 'displayName' | 'email'> }) {
  const initial = (user.displayName ?? user.email).charAt(0).toUpperCase();
  return (
    <Link
      to="/profile"
      aria-label="Open profile"
      className="flex size-tap shrink-0 items-center justify-center rounded-full bg-primary font-heading text-base font-bold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {initial}
    </Link>
  );
}
