import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import App from '@/App';
import { photoCredits } from '@/lib/photo-credits';
import { testUser } from '@/test/handlers';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';

const signedIn = () =>
  server.use(http.get('/api/auth/me', () => HttpResponse.json({ user: testUser })));

describe('Photo credits', () => {
  it('is one link away from the profile page, and the back arrow returns to the profile', async () => {
    signedIn();
    const user = userEvent.setup();
    renderWithClient(<App />, { route: '/profile' });

    await user.click(await screen.findByRole('link', { name: 'Photo credits' }));
    expect(await screen.findByRole('heading', { name: 'Photo credits' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Go back' }));
    expect(await screen.findByRole('link', { name: 'Photo credits' })).toBeVisible();
  });

  it('credits every demo photo with its author, license and source', async () => {
    signedIn();
    renderWithClient(<App />, { route: '/credits' });

    const items = await screen.findAllByRole('listitem');
    expect(items).toHaveLength(photoCredits.length);
    for (const [index, credit] of photoCredits.entries()) {
      const item = within(items[index]);
      expect(item.getByText(credit.plant)).toBeVisible();
      expect(item.getByText(new RegExp(`Photo by ${credit.author}`))).toBeVisible();
      expect(item.getByRole('link', { name: credit.license })).toHaveAttribute('href', credit.licenseUrl);
      expect(item.getByRole('link', { name: /Wikimedia Commons/ })).toHaveAttribute('href', credit.sourceUrl);
    }
  });

  it('covers the same six photos as the demo seed', () => {
    expect(photoCredits.map((c) => c.plant)).toEqual([
      'Monstera',
      'Fiddle-leaf fig',
      'Snake plant',
      'Golden pothos',
      'Peperomia',
      'ZZ plant',
    ]);
  });
});
