import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithClient } from '@/test/render';
import { SignedInRoutes } from './signed-in-routes';

const user = { id: 'u1', email: 'demo@example.com', displayName: 'Demo', createdAt: '2026-01-01T00:00:00.000Z' };

describe('SignedInRoutes', () => {
  it('sends the old compare address to the History page', async () => {
    renderWithClient(<SignedInRoutes user={user} />, { route: '/plants/p-monty/compare' });

    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeVisible();
    expect(await screen.findByText('No photos of this plant yet.')).toBeVisible();
  });
});
