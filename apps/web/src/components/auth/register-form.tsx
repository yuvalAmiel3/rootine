import { registerSchema, type RegisterInput } from '@rootine/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { authErrorMessage } from '@/lib/auth-errors';
import { useRegister } from '@/lib/auth';
import { TextField } from './text-field';

export function RegisterForm() {
  const registerUser = useRegister();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof registerSchema>, unknown, RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = (values: RegisterInput) =>
    registerUser.mutate(values, {
      onError: (error) => {
        // A taken email belongs on the email field, not in a generic alert.
        if (error instanceof ApiError && error.status === 409) {
          setError('email', { message: 'This email is already registered' });
        }
      },
    });

  const showAlert =
    registerUser.isError &&
    !(registerUser.error instanceof ApiError && registerUser.error.status === 409);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      {showAlert && (
        <Alert variant="destructive">
          <AlertDescription>{authErrorMessage(registerUser.error)}</AlertDescription>
        </Alert>
      )}
      <TextField
        label="Name (optional)"
        autoComplete="name"
        error={errors.displayName?.message}
        // An empty field means "no display name", not an empty string (the schema needs 1+ chars).
        {...register('displayName', { setValueAs: (value: string) => value || undefined })}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" className="w-full" disabled={registerUser.isPending}>
        {registerUser.isPending ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}
