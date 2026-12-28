import type { User } from '@rootine/shared';
import { Outlet, useLocation } from 'react-router';
import { Brand } from '@/components/auth/brand';
import { AvatarLink } from './avatar-link';
import { BottomNav } from './bottom-nav';

// The page and, on the tabs other than Home, a header with the brand and the avatar, and the
// bottom nav. Home has its own greeting header (with the avatar) and its own scan button, so the
// shell leaves both out there.
export function AppShell({ user }: { user: User }) {
  const onHome = useLocation().pathname === '/';

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col">
      {!onHome && (
        <header className="flex items-center justify-between px-screen py-4">
          <Brand />
          <AvatarLink user={user} />
        </header>
      )}
      {/* Bottom padding keeps the last row clear of the floating nav (about 6rem tall, plus its offset). */}
      <main className="flex-1 px-screen pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      {/* Home has its own floating "Scan a plant" button instead of the nav. */}
      {!onHome && <BottomNav />}
    </div>
  );
}
