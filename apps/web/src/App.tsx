import type { ReactNode } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { SplashGate } from '@/components/brand/splash-gate';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ScrollManager } from '@/components/layout/scroll-manager';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/auth';
import { SignedInRoutes } from './signed-in-routes';

// Signed-out screens are centered on the page; signed-in screens bring their own layout.
function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">{children}</main>
  );
}

function Screen({ me }: { me: ReturnType<typeof useMe> }) {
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

// The session check runs behind the loading screen; the app is rendered under it once it is done.
function App() {
  const me = useMe();

  return (
    <>
      <ScrollManager />
      <SplashGate ready={!me.isPending} failed={me.isError}>
        <Screen me={me} />
      </SplashGate>
    </>
  );
}

export default App;
