import { Home, MessageCircle, ScanLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';

// A tab: icon and label, with a soft green pill behind them while it is the current page.
function Tab({ to, end, icon, children }: { to: string; end?: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      className="flex flex-1 justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {({ isActive }) => (
        <span
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-full px-5 py-1.5 text-xs font-medium transition-colors',
            isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground',
          )}
        >
          {icon}
          {children}
        </span>
      )}
    </NavLink>
  );
}

// A floating pill: Home | Identify (the round button in the middle) | Ask. The round button opens
// Add plant and asks it to open the photo picker right away (see IdentifyFromPhoto, autoStart).
// Ask does nothing yet. Cards scroll underneath, so the pill is translucent and blurred. It sits a
// little above the bottom edge, and above the home indicator on phones that have one.
export function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-10 px-4"
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center rounded-full border border-border/60 bg-background/75 px-2 py-1.5 shadow-lg shadow-black/10 backdrop-blur-md">
        <Tab to="/" end icon={<Home className="size-5" aria-hidden="true" />}>
          Home
        </Tab>
        <NavLink
          to="/plants/new"
          state={{ identify: true }}
          aria-label="Identify a plant from a photo"
          className="-mt-6 flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background/80 outline-none focus-visible:ring-ring aria-[current=page]:ring-primary/30"
        >
          <ScanLine className="size-6" aria-hidden="true" />
        </NavLink>
        <Tab to="/ask" icon={<MessageCircle className="size-5" aria-hidden="true" />}>
          Ask
        </Tab>
      </div>
    </nav>
  );
}
