import { Link } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Brand } from './brand';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';
import { useDemo } from './use-demo';

// The sign-in and sign-up screens (/sign-in, /sign-up): the form for the mode, a link to the other
// one, and "Try the demo". The round back arrow goes back to the Welcome screen: an app installed on
// a phone's home screen has no browser Back button, so the screen has to bring its own.
export function AuthCard({ mode }: { mode: 'login' | 'register' }) {
  const demo = useDemo();

  return (
    <div className="grid w-full max-w-sm gap-8">
      <BackButton fallback="/welcome" className="fixed top-[calc(env(safe-area-inset-top)+1rem)] left-4" />
      <Brand />
      <h1 className="text-3xl font-semibold tracking-tight">
        {mode === 'login' ? 'Sign in' : 'Create an account'}
      </h1>

      <div className="grid gap-4">
        {mode === 'login' ? <LoginForm /> : <RegisterForm />}

        <Button asChild variant="link">
          <Link to={mode === 'login' ? '/sign-up' : '/sign-in'} replace>
            {mode === 'login' ? 'No account yet? Create one' : 'Already have an account? Sign in'}
          </Link>
        </Button>
      </div>

      <div className="grid gap-3 border-t pt-6">
        {demo.message && (
          <Alert variant="destructive">
            <AlertDescription>{demo.message}</AlertDescription>
          </Alert>
        )}
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          disabled={demo.pending}
          onClick={demo.start}
        >
          {demo.pending ? 'Starting the demo…' : 'Try the demo'}
        </Button>
      </div>
    </div>
  );
}
