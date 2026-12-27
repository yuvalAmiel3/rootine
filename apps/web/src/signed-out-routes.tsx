import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AuthCard } from '@/components/auth/auth-card';
import { WelcomeScreen } from '@/components/welcome/welcome-screen';

// Sign-in and sign-up are screens of their own, centered on the page.
function Centered({ children }: { children: ReactNode }) {
  return <main className="flex min-h-screen flex-col items-center justify-center p-6">{children}</main>;
}

// Everything a signed-out visitor can reach: the Welcome screen, sign in and create an account.
// Any other address goes to /welcome (the signed-in routes send these three to Home, see
// SignedInRoutes). They are real addresses, so the browser's Back button and the phone's back
// gesture walk between them instead of leaving the app.
export function SignedOutRoutes() {
  return (
    <Routes>
      <Route path="welcome" element={<WelcomeScreen />} />
      <Route
        path="sign-in"
        element={
          <Centered>
            <AuthCard mode="login" />
          </Centered>
        }
      />
      <Route
        path="sign-up"
        element={
          <Centered>
            <AuthCard mode="register" />
          </Centered>
        }
      />
      <Route path="*" element={<Navigate to="/welcome" replace />} />
    </Routes>
  );
}
