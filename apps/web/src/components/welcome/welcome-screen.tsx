import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { useDemo } from '@/components/auth/use-demo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { WelcomeCards } from './welcome-cards';

// What signed-out visitors see first (/welcome): two photo cards of the same plant, sick and then
// recovered, the promise, and three ways in: the demo garden, sign in, create an account.
// The buttons work from the first frame; the card animation never blocks them.
export function WelcomeScreen() {
  const demo = useDemo();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[calc(env(safe-area-inset-top)+3.75rem)] pb-[calc(env(safe-area-inset-bottom)+2.125rem)]">
      <WelcomeCards />

      <div className="welcome-rise mt-[1.875rem] grid gap-3" style={{ '--welcome-delay': '400ms' } as CSSProperties}>
        <h1 className="text-[2.5rem] leading-none font-bold tracking-[-0.035em]">
          Your plants,{' '}
          <br />
          remembered.
        </h1>
        <p className="text-base leading-normal text-muted-foreground">
          Snap it today. Snap it again next month. See exactly what changed.
        </p>
      </div>

      <div className="mt-auto grid gap-2.5 pt-8">
        {demo.message && (
          <Alert variant="destructive">
            <AlertDescription>{demo.message}</AlertDescription>
          </Alert>
        )}
        <Button type="button" size="lg" disabled={demo.pending} onClick={demo.start}>
          {demo.pending ? 'Starting the demo…' : 'Try it with a demo garden'}
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/sign-in">Sign in</Link>
        </Button>
        <Link to="/sign-up" className="mx-auto p-1.5 text-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Create an account
        </Link>
      </div>
    </main>
  );
}
