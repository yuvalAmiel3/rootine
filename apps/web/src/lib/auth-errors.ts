import { ApiError } from './api';

// What to tell the user when a sign-in request fails. Login never says whether the email or
// the password was wrong (the API answers the same 401 for both).
export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Invalid email or password';
    if (error.status === 429) return 'Too many attempts. Please try again in a minute.';
    if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}
