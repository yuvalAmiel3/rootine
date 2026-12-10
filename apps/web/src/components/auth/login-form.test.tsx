import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { meQueryKey } from '@/lib/auth';
import { testUser } from '@/test/handlers';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { LoginForm } from './login-form';

// Records every login request body; answers with `respond`.
function trackLogin(respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = [];
  server.use(
    http.post('/api/auth/login', async ({ request }) => {
      bodies.push(await request.json());
      return respond();
    }),
  );
  return bodies;
}

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginForm validation', () => {
  it('shows field errors and sends nothing when the form is empty', async () => {
    const bodies = trackLogin(() => HttpResponse.json({ user: testUser }));
    renderWithClient(<LoginForm />);

    await fillAndSubmit('', '');

    expect(await screen.findByText('Enter a valid email address')).toBeVisible()
    expect(screen.getByText('Enter your password')).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(screen.getByLabelText('Password')).toBeInvalid();
    expect(bodies).toHaveLength(0);
  });

  it('rejects a malformed email', async () => {
    const bodies = trackLogin(() => HttpResponse.json({ user: testUser }));
    renderWithClient(<LoginForm />);

    await fillAndSubmit('not-an-email', 'secret-password');

    expect(await screen.findByText('Enter a valid email address')).toBeVisible();
    expect(screen.getByLabelText('Password')).toBeValid();
    expect(bodies).toHaveLength(0);
  });
});

describe('LoginForm submit', () => {
  it('sends the parsed values (trimmed, lowercased email) and stores the user', async () => {
    const bodies = trackLogin(() => HttpResponse.json({ user: testUser }));
    const { queryClient } = renderWithClient(<LoginForm />);

    await fillAndSubmit('  Ada@Example.COM ', 'secret-password');

    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toEqual(testUser));
    expect(bodies).toEqual([{ email: 'ada@example.com', password: 'secret-password' }]);
  });

  it.each([
    [401, 'Invalid email or password'],
    [429, 'Too many attempts. Please try again in a minute.'],
    [500, 'Something went wrong. Please try again.'],
  ])('shows an alert for a %i answer', async (status, message) => {
    trackLogin(() => HttpResponse.json({ message: 'x' }, { status }));
    const { queryClient } = renderWithClient(<LoginForm />);

    await fillAndSubmit('ada@example.com', 'secret-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(queryClient.getQueryData(meQueryKey)).toBeUndefined();
  });

  it('shows a connection message when the network fails', async () => {
    trackLogin(() => HttpResponse.error());
    renderWithClient(<LoginForm />);

    await fillAndSubmit('ada@example.com', 'secret-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });

  it('disables the button while the request is pending', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    trackLogin(async () => {
      await gate;
      return HttpResponse.json({ user: testUser });
    });
    renderWithClient(<LoginForm />);

    await fillAndSubmit('ada@example.com', 'secret-password');

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled();
    release();
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
  });
});
