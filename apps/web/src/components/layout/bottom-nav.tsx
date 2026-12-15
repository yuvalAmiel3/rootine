import { Home, MessageCircle, ScanLine } from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';

const tab = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex flex-1 flex-col items-center gap-1 py-2 text-xs font-medium transition-colors',
    isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
  );

// Home | Check (the round button in the middle) | Ask. Only Home does anything yet.
export function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 border-t border-border bg-background"
    >
      <div className="mx-auto flex max-w-md items-center px-4 pb-[env(safe-area-inset-bottom)]">
        <NavLink to="/" end className={tab}>
          <Home className="size-5" aria-hidden="true" />
          Home
        </NavLink>
        <NavLink
          to="/check"
          aria-label="Check a plant"
          className="-mt-5 flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-[current=page]:ring-2 aria-[current=page]:ring-ring"
        >
          <ScanLine className="size-6" aria-hidden="true" />
        </NavLink>
        <NavLink to="/ask" className={tab}>
          <MessageCircle className="size-5" aria-hidden="true" />
          Ask
        </NavLink>
      </div>
    </nav>
  );
}
