import type { User } from '@rootine/shared';
import { Navigate, Route, Routes, useParams } from 'react-router';
import { AppShell } from '@/components/layout/app-shell';
import { ComingSoonPage } from '@/pages/coming-soon-page';
import { AddPlantPage } from '@/pages/add-plant-page';
import { CreditsPage } from '@/pages/credits-page';
import { HomePage } from '@/pages/home-page';
import { NotFoundPage } from '@/pages/not-found-page';
import { PlantDetailPage } from '@/pages/plant-detail-page';
import { PlantHistoryPage } from '@/pages/plant-history-page';
import { ProfilePage } from '@/pages/profile-page';

// Everything a signed-in user can reach. Signed-out users never get here (see App).
// The signed-out addresses send a signed-in user Home: that is also where signing in or creating
// an account lands, since the address stays /sign-in or /sign-up while the session changes.
const SIGNED_OUT_PATHS = ['welcome', 'sign-in', 'sign-up'];

// The compare screen is part of the History page now; old links and bookmarks land there.
function CompareRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={`/plants/${id}/history`} replace />;
}

export function SignedInRoutes({ user }: { user: User }) {
  return (
    <Routes>
      {SIGNED_OUT_PATHS.map((path) => (
        <Route key={path} path={path} element={<Navigate to="/" replace />} />
      ))}
      <Route path="credits" element={<CreditsPage />} />
      <Route path="profile" element={<ProfilePage user={user} />} />
      <Route path="plants/new" element={<AddPlantPage />} />
      <Route path="plants/:id" element={<PlantDetailPage />} />
      <Route path="plants/:id/history" element={<PlantHistoryPage />} />
      <Route path="plants/:id/compare" element={<CompareRedirect />} />
      <Route element={<AppShell user={user} />}>
        <Route index element={<HomePage />} />
        <Route path="ask" element={<ComingSoonPage title="Ask Rootine" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
