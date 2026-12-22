import type { User } from '@rootine/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLogout } from '@/lib/auth';
import { useNavigate } from 'react-router';
import { Brand } from './brand';

export function SignedIn({ user }: { user: User }) {
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="grid w-full max-w-sm gap-8">
      <Brand />
      <Card>
        <CardHeader>
          <CardTitle>Hello, <bdi>{user.displayName ?? user.email}</bdi></CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {logout.isError && (
            <Alert variant="destructive">
              <AlertDescription>Could not sign out. Please try again.</AlertDescription>
            </Alert>
          )}
          <Button type="button" disabled={logout.isPending} onClick={() =>
              logout.mutate(undefined, {
                onSuccess: () => navigate('/', { replace: true }),
              })
            }>
            {logout.isPending ? 'Signing out…' : 'Log out'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
