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
        className="flex size-tap items-center justify-center rounded-full bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </Link>
      <main className="grid gap-8">
        <SignedIn user={user} />
        <Link
          to="/credits"
          className="w-fit text-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Photo credits
        </Link>
      </main>
    </div>
  );
}
