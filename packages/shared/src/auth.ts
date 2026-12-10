import { z } from 'zod';

// Trimmed and lowercased so "Foo@Example.com " and "foo@example.com" are the same account.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254, 'Email is too long'));

export const registerSchema = z.object({
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a name or leave it empty')
    .max(50, 'Use at most 50 characters')
    .optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

// No minimum length on login: the check is "does it match", not "is it strong".
export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128, 'Password is too long'),
});
export type LoginInput = z.infer<typeof loginSchema>;

// What the API returns about a user. Never includes the password hash.
export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof userSchema>;
