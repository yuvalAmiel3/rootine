import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { meQueryKey } from '@/lib/auth';
import { testUser } from '@/test/handlers';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { RegisterForm } from './register-form';

function trackRegister(respond: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    http.post('/api/auth/register', async ({ request }) => {
      bodies.push(await request.json());
      return respond();
    }),
  );
  return bodies;
}

async function fillAndSubmit(fields: { name?: string; email?: string; password?: string }) {
  const user = userEvent.setup();
  if (fields.name) await user.type(screen.getByLabelText('Name (optional)'), fields.name);
  if (fields.email) await user.type(screen.getByLabelText('Email'), fields.email);
  if (fields.password) await user.type(screen.getByLabelText('Password'), fields.password);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('RegisterForm validation', () => {
  it('rejects a short password and sends nothing', async () => {
    const bodies = trackRegister(() => HttpResponse.json({ user: testUser }, { status: 201 }));
    renderWithClient(<RegisterForm />);

    await fillAndSubmit({ email: 'ada@example.com', password: 'short' });

    expect(await screen.findByText(/8/, { selector: 'p.text-destructive' })).toBeVisible();
    expect(screen.getByLabelText('Password')).toBeInvalid();
    expect(screen.getByLabelText('Email')).toBeValid();
    expect(bodies).toHaveLength(0);
  });
});

describe('RegisterForm submit', () => {
  it('omits an empty display name', async () => {
    const bodies = trackRegister(() => HttpResponse.json({ user: testUser }, { status: 201 }));
    const { queryClient } = renderWithClient(<RegisterForm />);

    await fillAndSubmit({ email: 'Ada@Example.com', password: 'secret-password' });

    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toEqual(testUser));
    expect(bodies).toEqual([{ email: 'ada@example.com', password: 'secret-password' }]);
  });

  it('sends a trimmed display name', async () => {
    const bodies = trackRegister(() => HttpResponse.json({ user: testUser }, { status: 201 }));
    renderWithClient(<RegisterForm />);

    await fillAndSubmit({ name: '  Ada ', email: 'ada@example.com', password: 'secret-password' });

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({
      displayName: 'Ada',
      email: 'ada@example.com',
      password: 'secret-password',
    });
  });

  it('puts a duplicate-email error on the email field, not in an alert', async () => {
    trackRegister(() =>
      HttpResponse.json({ message: 'Email already registered' }, { status: 409 }),
    );
    const { queryClient } = renderWithClient(<RegisterForm />);

    await fillAndSubmit({ email: 'ada@example.com', password: 'secret-password' });

    expect(await screen.findByText('This email is already registered')).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(queryClient.getQueryData(meQueryKey)).toBeUndefined();
  });

  it('shows an alert for other failures', async () => {
    trackRegister(() => HttpResponse.json({ message: 'x' }, { status: 500 }));
    renderWithClient(<RegisterForm />);

    await fillAndSubmit({ email: 'ada@example.com', password: 'secret-password' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });
});
