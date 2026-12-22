import { Home, MessageCircle, ScanLine, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';

// A tab: icon and label. The current page tints the whole slot (the NavLink is the slot, so the
// tint fills it evenly next to the round button) with a solid soft green, and the icon turns solid.
function Tab({
  to,
  end,
  icon: Icon,
  children,
}: {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-h-tap flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
          isActive ? 'bg-secondary text-primary' : 'text-muted-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-5', isActive && 'fill-current')} aria-hidden="true" />
          {children}
        </>
      )}
    </NavLink>
  );
}

// A floating pill: Home | Identify (the round button in the middle) | Ask. The round button opens
// Add plant and asks it to open the photo picker right away (see IdentifyFromPhoto, autoStart).
// Ask does nothing yet. Cards scroll underneath, so the pill is solid white (a see-through nav
// looks muddy over photos). It sits a little above the bottom edge, and above the home indicator on phones that have one.
export function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-10 px-4"
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center rounded-full border border-border bg-card px-2 py-1.5 shadow-lg shadow-black/10">
        <Tab to="/" end icon={Home}>
          Home
        </Tab>
        <NavLink
          to="/plants/new"
          state={{ identify: true }}
          aria-label="Identify a plant from a photo"
          className="-mt-6 flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-card outline-none focus-visible:ring-ring aria-[current=page]:ring-secondary"
        >
          <ScanLine className="size-6" aria-hidden="true" />
        </NavLink>
        <Tab to="/ask" icon={MessageCircle}>
          Ask
        </Tab>
      </div>
    </nav>
  );
}
