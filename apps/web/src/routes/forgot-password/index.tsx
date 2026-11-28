import { createFileRoute } from '@tanstack/react-router';

import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';

export const Route = createFileRoute('/forgot-password/')({
  validateSearch: (search: Record<string, unknown>): { readonly email?: string } => {
    const rawEmail = typeof search['email'] === 'string' ? search['email'].trim() : '';
    return rawEmail.length > 0 ? { email: rawEmail } : {};
  },
  component: ForgotPasswordPage,
});
