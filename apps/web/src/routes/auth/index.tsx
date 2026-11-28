import { createFileRoute } from '@tanstack/react-router';

import { AuthPage } from '@/features/auth/AuthPage';

export const Route = createFileRoute('/auth/')({
  validateSearch: (search: Record<string, unknown>): { readonly email?: string } => {
    const rawEmail = typeof search['email'] === 'string' ? search['email'].trim() : '';
    return rawEmail.length > 0 ? { email: rawEmail } : {};
  },
  component: AuthPage,
});
