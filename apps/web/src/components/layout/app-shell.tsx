import type { User } from '@rootine/shared';
import { Link, Outlet } from 'react-router';
import { Brand } from '@/components/auth/brand';
import { BottomNav } from './bottom-nav';

// Header with the avatar, the page, and the bottom nav. Wraps the main tabs (home, check, ask).
export function AppShell({ user }: { user: User }) {
  const initial = (user.displayName ?? user.email).charAt(0).toUpperCase();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col">
      <header className="flex items-center justify-between px-5 py-4">
        <Brand />
        <Link
          to="/profile"
          aria-label="Open profile"
          className="flex size-10 items-center justify-center rounded-full bg-muted text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {initial}
        </Link>
      </header>
      {/* Bottom padding keeps the last item clear of the fixed nav. */}
      <main className="flex-1 px-5 pb-28">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
