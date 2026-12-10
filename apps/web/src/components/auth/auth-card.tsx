import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError } from '@/lib/api';
import { authErrorMessage } from '@/lib/auth-errors';
import { useDemoLogin } from '@/lib/auth';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';

type Mode = 'login' | 'register';

// What anonymous visitors see: sign in or create an account, or try the demo.
export function AuthCard() {
  const [mode, setMode] = useState<Mode>('login');
  const demo = useDemoLogin();

  // 404: the server has the demo turned off. 503: the demo user is not set up.
  const demoMessage =
    demo.error instanceof ApiError && (demo.error.status === 404 || demo.error.status === 503)
      ? 'The demo is not available right now.'
      : authErrorMessage(demo.error);

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{mode === 'login' ? 'Sign in' : 'Create an account'}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {mode === 'login' ? <LoginForm /> : <RegisterForm />}

        <Button
          type="button"
          variant="link"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
        >
          {mode === 'login' ? 'No account yet? Create one' : 'Already have an account? Sign in'}
        </Button>

        <div className="grid gap-2 border-t pt-4">
          {demo.isError && (
            <Alert variant="destructive">
              <AlertDescription>{demoMessage}</AlertDescription>
            </Alert>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={demo.isPending}
            onClick={() => demo.mutate()}
          >
            {demo.isPending ? 'Starting the demo…' : 'Try the demo'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
