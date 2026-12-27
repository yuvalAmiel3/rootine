import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { testUser } from '@/test/handlers';
import { hello } from '@/test/hello';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import App from './App';

const signedInAs = (user: typeof testUser) =>
  server.use(http.get('/api/auth/me', () => HttpResponse.json({ user })));

// Stands in for the browser's Back button.
function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>Browser back</button>;
}

const pageTitle = () => screen.getByRole('heading', { level: 1 });

async function fillLogin() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret-password');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('App on load', () => {
  it('shows the loading screen, then the sign-in form when nobody is signed in', async () => {
    renderWithClient(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading Rootine');
    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(pageTitle()).toHaveTextContent('Sign in');
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('on the first load of a session, the sign-in form is ready under the loading screen, which stays for a full cycle', async () => {
    sessionStorage.clear();
    renderWithClient(<App />);

    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Loading Rootine');
  });

  it('greets the signed-in user by display name', async () => {
    signedInAs(testUser);
    renderWithClient(<App />, { route: '/profile' });

    expect(await screen.findByText(hello('Ada'))).toBeVisible();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeVisible();
  });

  it('falls back to the email when there is no display name', async () => {
    signedInAs({ ...testUser, displayName: null });
    renderWithClient(<App />, { route: '/profile' });

    expect(await screen.findByText(hello('ada@example.com'))).toBeVisible();
  });

  it('shows an error with a Retry button when the session check fails', async () => {
    server.use(
      http.get('/api/auth/me', () => HttpResponse.json({}, { status: 500 }), { once: true }),
    );
    renderWithClient(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not check your session');
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('App signing in', () => {
  it('shows the home screen after login', async () => {
    renderWithClient(<App />);

    await fillLogin();

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('switches between sign in and create account', async () => {
    renderWithClient(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'No account yet? Create one' }));
    expect(pageTitle()).toHaveTextContent('Create an account');
    expect(screen.getByLabelText('Name (optional)')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Already have an account? Sign in' }));
    expect(pageTitle()).toHaveTextContent('Sign in');
    expect(screen.queryByLabelText('Name (optional)')).not.toBeInTheDocument();
  });

  it('registers and shows the home screen', async () => {
    renderWithClient(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'No account yet? Create one' }));
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it('shows the login error and stays on the form', async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json({ message: 'x' }, { status: 401 })),
    );
    renderWithClient(<App />);

    await fillLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByText(/^Hello/)).not.toBeInTheDocument();
  });

  it('"Try the demo" signs in without a form', async () => {
    renderWithClient(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it.each([404, 503])('says the demo is unavailable on a %i', async (status) => {
    server.use(http.post('/api/auth/demo', () => HttpResponse.json({}, { status })));
    renderWithClient(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The demo is not available right now.')).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeVisible();
  });
});

describe('App signing out', () => {
  it('returns to the sign-in form after logout', async () => {
    signedInAs(testUser);
    renderWithClient(<App />, { route: '/profile' });

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByLabelText('Email')).toBeVisible();
    expect(screen.queryByText(hello('Ada'))).not.toBeInTheDocument();
  });

  it('stays signed in and says so when logout fails', async () => {
    signedInAs(testUser);
    server.use(http.post('/api/auth/logout', () => HttpResponse.error()));
    renderWithClient(<App />, { route: '/profile' });

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign out');
    expect(screen.getByText(hello('Ada'))).toBeVisible();
  });
  it('goes back to the home screen after logout, so the next login does not land on /profile', async () => {
    signedInAs(testUser);
    renderWithClient(
      <>
        <App />
        <BackButton />
      </>,
    );
    const user = userEvent.setup();

    // Home -> profile (a normal navigation, so Back would lead to home), then log out.
    await user.click(await screen.findByRole('link', { name: 'Open profile' }));
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByLabelText('Email')).toBeVisible();

    // Sign in again: the address was reset, so the user lands on home, not on the profile.
    await fillLogin();
    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(screen.queryByText(hello('Ada'))).not.toBeInTheDocument();

    // And Back does not return to the profile: the logout replaced that history entry.
    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(screen.queryByText(hello('Ada'))).not.toBeInTheDocument();
  });

});

describe('App scrolling', () => {
  it('starts at the top of the next page, instead of keeping the scroll position of the page before', async () => {
    signedInAs(testUser);
    renderWithClient(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: /Monty/ }));

    expect(await screen.findByRole('heading', { name: 'Monty', level: 1 })).toBeVisible();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
