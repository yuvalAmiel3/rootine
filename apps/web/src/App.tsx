import type { ReactNode } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/auth';
import { SignedInRoutes } from './signed-in-routes';

// Signed-out screens are centered on the page; signed-in screens bring their own layout.
function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">{children}</main>
  );
}

function Screen() {
  const me = useMe();

  if (me.isPending) {
    return (
      <Centered>
        <p className="text-muted-foreground">Loading…</p>
      </Centered>
    );
  }

  if (me.isError) {
    return (
      <Centered>
        <div className="grid w-full max-w-sm gap-3">
          <Alert variant="destructive">
            <AlertDescription>Could not check your session. Please try again.</AlertDescription>
          </Alert>
          <Button type="button" onClick={() => void me.refetch()}>
            Retry
          </Button>
        </div>
      </Centered>
    );
  }

  // me.data is the user, or null when nobody is signed in.
  return me.data ? (
    <SignedInRoutes user={me.data} />
  ) : (
    <Centered>
      <AuthCard />
    </Centered>
  );
}

function App() {
  return <Screen />;
}

export default App;
