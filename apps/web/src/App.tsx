import { AuthCard } from '@/components/auth/auth-card';
import { SignedIn } from '@/components/auth/signed-in';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/auth';

function Screen() {
  const me = useMe();

  if (me.isPending) return <p className="text-muted-foreground">Loading…</p>;

  if (me.isError) {
    return (
      <div className="grid w-full max-w-sm gap-3">
        <Alert variant="destructive">
          <AlertDescription>Could not check your session. Please try again.</AlertDescription>
        </Alert>
        <Button type="button" onClick={() => void me.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  // me.data is the user, or null when nobody is signed in.
  return me.data ? <SignedIn user={me.data} /> : <AuthCard />;
}

function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <h1 className="text-3xl font-bold">Rootine</h1>
      <Screen />
    </main>
  );
}

export default App;
