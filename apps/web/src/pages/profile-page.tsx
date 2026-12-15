import type { User } from '@rootine/shared';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { SignedIn } from '@/components/auth/signed-in';

// No bottom nav here, like the prototype: a back arrow instead. Holds the log-out button.
export function ProfilePage({ user }: { user: User }) {
  return (
    <div className="mx-auto grid w-full max-w-md gap-6 p-5">
      <Link
        to="/"
        aria-label="Go back"
        className="flex size-10 items-center justify-center rounded-full bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </Link>
      <main>
        <SignedIn user={user} />
      </main>
    </div>
  );
}
