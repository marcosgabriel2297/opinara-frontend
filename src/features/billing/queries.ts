import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';

import { getBilling } from './api/billing-api';

export function useBilling(businessUrn: string) {
  return useQuery({ queryKey: queryKeys.billing(businessUrn), queryFn: () => getBilling(businessUrn) });
}
