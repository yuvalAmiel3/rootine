import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useLocation, useNavigate } from 'react-router';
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
const welcomeTitle = () => screen.findByRole('heading', { name: 'Your plants, remembered.' });

// Shows the current address, so tests can say where a redirect ended up.
function Where() {
  return <output aria-label="address">{useLocation().pathname}</output>;
}
const address = () => screen.getByLabelText('address');

// The sign-in form, as its own screen.
const renderSignIn = () => renderWithClient(<App />, { route: '/sign-in' });

async function fillLogin() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret-password');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('App on load', () => {
  it('shows the loading screen, then the welcome screen when nobody is signed in', async () => {
    renderWithClient(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading Rootine');
    expect(await welcomeTitle()).toBeVisible();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('on the first load of a session, the welcome screen is ready under the loading screen, which stays a little while', async () => {
    sessionStorage.clear();
    renderWithClient(<App />);

    expect(await welcomeTitle()).toBeVisible();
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

    expect(await welcomeTitle()).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('App signing in', () => {
  it('shows the home screen after login', async () => {
    renderSignIn();

    await fillLogin();

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('switches between sign in and create account, at their own addresses', async () => {
    renderWithClient(
      <>
        <App />
        <Where />
      </>,
      { route: '/sign-in' },
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'No account yet? Create one' }));
    expect(pageTitle()).toHaveTextContent('Create an account');
    expect(screen.getByLabelText('Name (optional)')).toBeVisible();
    expect(address()).toHaveTextContent('/sign-up');

    await user.click(screen.getByRole('link', { name: 'Already have an account? Sign in' }));
    expect(pageTitle()).toHaveTextContent('Sign in');
    expect(address()).toHaveTextContent('/sign-in');
    expect(screen.queryByLabelText('Name (optional)')).not.toBeInTheDocument();
  });

  it('registers and shows the home screen', async () => {
    renderWithClient(<App />, { route: '/sign-up' });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it('shows the login error and stays on the form', async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json({ message: 'x' }, { status: 401 })),
    );
    renderSignIn();

    await fillLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByText(/^Hello/)).not.toBeInTheDocument();
  });

  it('"Try the demo" signs in without a form', async () => {
    renderSignIn();

    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it.each([404, 503])('says the demo is unavailable on a %i', async (status) => {
    server.use(http.post('/api/auth/demo', () => HttpResponse.json({}, { status })));
    renderSignIn();

    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The demo is not available right now.')).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeVisible();
  });
});

describe('App signing out', () => {
  it('returns to the welcome screen after logout', async () => {
    signedInAs(testUser);
    renderWithClient(<App />, { route: '/profile' });

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await welcomeTitle()).toBeVisible();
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
    expect(await welcomeTitle()).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Sign in' }));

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

describe('App routes for signed-out visitors', () => {
  const renderAt = (route: string | string[]) =>
    renderWithClient(
      <>
        <App />
        <BackButton />
        <Where />
      </>,
      { route },
    );

  it.each(['/', '/welcome', '/profile', '/plants/new', '/plants/abc', '/ask', '/nowhere/at/all'])(
    'opens %s as the welcome screen, at /welcome',
    async (route) => {
      renderAt(route);

      expect(await welcomeTitle()).toBeVisible();
      expect(address()).toHaveTextContent(/^\/welcome$/);
    },
  );

  it('replaces the address it redirects from, so Back does not bounce through it', async () => {
    renderAt(['/sign-in', '/profile']);
    expect(await welcomeTitle()).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Browser back' }));

    // /profile was replaced by /welcome: one Back reaches the entry before it, the sign-in form.
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(address()).toHaveTextContent(/^\/sign-in$/);
  });

  it('"Sign in" and "Create an account" open the forms at /sign-in and /sign-up', async () => {
    renderAt('/welcome');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Sign in' }));
    expect(pageTitle()).toHaveTextContent('Sign in');
    expect(address()).toHaveTextContent(/^\/sign-in$/);

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await welcomeTitle()).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(pageTitle()).toHaveTextContent('Create an account');
    expect(address()).toHaveTextContent(/^\/sign-up$/);
  });

  it('the back gesture from a form goes to the welcome screen, also after switching between the forms', async () => {
    renderAt('/welcome');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Sign in' }));
    await user.click(screen.getByRole('link', { name: 'No account yet? Create one' }));
    await user.click(screen.getByRole('link', { name: 'Already have an account? Sign in' }));
    expect(address()).toHaveTextContent(/^\/sign-in$/);

    // Switching replaced the entry instead of stacking: one Back is enough.
    await user.click(screen.getByRole('button', { name: 'Browser back' }));

    expect(await welcomeTitle()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/welcome$/);
  });

  // A phone app installed to the home screen has no browser Back button: the forms bring their own arrow.
  describe('the back arrow on the forms', () => {
    const arrow = () => screen.getByRole('button', { name: 'Go back' });

    it.each([
      ['/sign-in', 'Sign in'],
      ['/sign-up', 'Create an account'],
    ])('%s has the round back arrow, in the same style as the other screens', async (route, title) => {
      renderAt(route);

      expect(await screen.findByRole('heading', { name: title })).toBeVisible();
      expect(arrow()).toHaveClass('rounded-full', 'size-tap');
      expect(arrow().querySelector('svg')).toBeInTheDocument();
    });

    it('the welcome screen has none: there is nothing behind it', async () => {
      renderAt('/welcome');
      await welcomeTitle();
      expect(screen.queryByRole('button', { name: 'Go back' })).not.toBeInTheDocument();
    });

    it.each([
      ['Sign in', '/sign-in'],
      ['Create an account', '/sign-up'],
    ])('from "%s" the arrow goes back to the welcome screen', async (link, path) => {
      renderAt('/welcome');
      const user = userEvent.setup();
      await user.click(await screen.findByRole('link', { name: link }));
      expect(address()).toHaveTextContent(new RegExp('^' + path + '$'));

      await user.click(arrow());

      expect(await welcomeTitle()).toBeVisible();
      expect(address()).toHaveTextContent(/^\/welcome$/);
    });

    it('goes to the welcome screen in one tap also after switching between the forms, and can be used again', async () => {
      renderAt('/welcome');
      const user = userEvent.setup();
      await user.click(await screen.findByRole('link', { name: 'Sign in' }));
      await user.click(screen.getByRole('link', { name: 'No account yet? Create one' }));

      await user.click(arrow());
      expect(await welcomeTitle()).toBeVisible();

      await user.click(screen.getByRole('link', { name: 'Sign in' }));
      await user.click(arrow());
      expect(await welcomeTitle()).toBeVisible();
      expect(address()).toHaveTextContent(/^\/welcome$/);
    });

    it('goes to the welcome screen even when the form was opened directly, with no history behind it', async () => {
      renderAt('/sign-in');
      await screen.findByRole('heading', { name: 'Sign in' });

      await userEvent.click(arrow());

      expect(await welcomeTitle()).toBeVisible();
      expect(address()).toHaveTextContent(/^\/welcome$/);
    });
  });

  it('opens the forms directly too (a reload or a typed address)', async () => {
    renderAt('/sign-up');
    expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeVisible();
  });
});

describe('App routes for signed-in users', () => {
  it.each(['/welcome', '/sign-in', '/sign-up'])('sends a signed-in user from %s to Home', async (route) => {
    signedInAs(testUser);
    renderWithClient(
      <>
        <App />
        <Where />
      </>,
      { route },
    );

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });

  it('keeps the other addresses as they are', async () => {
    signedInAs(testUser);
    renderWithClient(
      <>
        <App />
        <Where />
      </>,
      { route: '/profile' },
    );

    expect(await screen.findByText(hello('Ada'))).toBeVisible();
    expect(address()).toHaveTextContent(/^\/profile$/);
  });
});

describe('App after signing in from each screen', () => {
  const home = () => screen.findByRole('heading', { name: 'Your jungle' });
  const renderAtWithWhere = (route: string) =>
    renderWithClient(
      <>
        <App />
        <Where />
      </>,
      { route },
    );

  it('login at /sign-in lands on Home at /', async () => {
    renderAtWithWhere('/sign-in');
    await fillLogin();
    expect(await home()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });

  it('registering at /sign-up lands on Home at /', async () => {
    renderAtWithWhere('/sign-up');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await home()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });

  it('the demo from /welcome lands on Home at /', async () => {
    renderAtWithWhere('/welcome');
    await userEvent.click(await screen.findByRole('button', { name: 'Try it with a demo garden' }));
    expect(await home()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });

  it('the demo from the sign-in card lands on Home at /', async () => {
    renderAtWithWhere('/sign-in');
    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
    expect(await home()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });

  it('after signing in, Back does not return to a signed-out screen', async () => {
    renderWithClient(
      <>
        <App />
        <BackButton />
        <Where />
      </>,
      { route: ['/welcome', '/sign-in'] },
    );
    await fillLogin();
    await home();

    await userEvent.click(screen.getByRole('button', { name: 'Browser back' }));

    // The entry before was /welcome: a signed-in user is sent on to Home.
    expect(await home()).toBeVisible();
    expect(address()).toHaveTextContent(/^\/$/);
  });
});
