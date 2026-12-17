import { createFileRoute } from '@tanstack/react-router';

import { TransfersPage } from '@/features/transfers/TransfersPage';

export interface TransfersSearchParams {
  readonly offerId?: string;
  readonly offerPlayerId?: string;
  readonly requestPlayerId?: string;
  readonly targetTeamId?: string;
}

export const Route = createFileRoute('/transfers/')({
  validateSearch: (search: Record<string, unknown>): TransfersSearchParams => ({
    ...(typeof search['offerId'] === 'string' ? { offerId: search['offerId'] } : {}),
    ...(typeof search['offerPlayerId'] === 'string'
      ? { offerPlayerId: search['offerPlayerId'] }
      : {}),
    ...(typeof search['requestPlayerId'] === 'string'
      ? { requestPlayerId: search['requestPlayerId'] }
      : {}),
    ...(typeof search['targetTeamId'] === 'string' ? { targetTeamId: search['targetTeamId'] } : {}),
  }),
  component: TransfersPage,
});
