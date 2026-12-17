import type { User } from '@rootine/shared';
import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/app-shell';
import { ComingSoonPage } from '@/pages/coming-soon-page';
import { AddPlantPage } from '@/pages/add-plant-page';
import { CreditsPage } from '@/pages/credits-page';
import { HomePage } from '@/pages/home-page';
import { NotFoundPage } from '@/pages/not-found-page';
import { PlantDetailPage } from '@/pages/plant-detail-page';
import { ProfilePage } from '@/pages/profile-page';

// Everything a signed-in user can reach. Signed-out users never get here (see App).
export function SignedInRoutes({ user }: { user: User }) {
  return (
    <Routes>
      <Route path="credits" element={<CreditsPage />} />
      <Route path="profile" element={<ProfilePage user={user} />} />
      <Route path="plants/new" element={<AddPlantPage />} />
      <Route path="plants/:id" element={<PlantDetailPage />} />
      <Route element={<AppShell user={user} />}>
        <Route index element={<HomePage />} />
        <Route path="check" element={<ComingSoonPage title="Check a plant" />} />
        <Route path="ask" element={<ComingSoonPage title="Ask Rootine" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
