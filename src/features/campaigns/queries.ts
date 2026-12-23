import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';

import * as campaignsApi from './api/campaigns-api';
import { type CreateCampaignInput } from './api/campaigns-api';

export function useCampaigns(businessUrn: string) {
  return useQuery({
    queryKey: queryKeys.campaigns(businessUrn),
    queryFn: () => campaignsApi.listCampaigns(businessUrn),
  });
}

export function useCampaign(businessUrn: string, campaignUrn: string) {
  return useQuery({
    queryKey: queryKeys.campaign(businessUrn, campaignUrn),
    queryFn: () => campaignsApi.getCampaign(businessUrn, campaignUrn),
  });
}

export function useCreateCampaign(businessUrn: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCampaignInput) => campaignsApi.createCampaign(businessUrn, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.campaigns(businessUrn) }),
  });
}

/** Pide el QR impreso. Deja el detalle actualizado con el pedido y refresca el listado. */
export function useRequestQr(businessUrn: string, campaignUrn: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => campaignsApi.requestQr(businessUrn, campaignUrn),
    onSuccess: (campaign) => {
      queryClient.setQueryData(queryKeys.campaign(businessUrn, campaignUrn), campaign);
      return queryClient.invalidateQueries({ queryKey: queryKeys.campaigns(businessUrn) });
    },
  });
}

export const SCAN_WEEKS = 12;

export function useScansByWeek(businessUrn: string, campaignUrn: string | null) {
  return useQuery({
    queryKey: queryKeys.scans(businessUrn, campaignUrn, SCAN_WEEKS),
    queryFn: () => campaignsApi.getScansByWeek(businessUrn, campaignUrn, SCAN_WEEKS),
  });
}

/**
 * Vuelve a pedir los escaneos: los totales (vienen en las campañas) y la evolución por semana.
 * Con `throwOnError` para poder avisar si falló, en vez de dejar el número viejo como si fuera nuevo.
 */
export function useRefreshScans(businessUrn: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.campaigns(businessUrn) }, { throwOnError: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.allScans(businessUrn) }, { throwOnError: true }),
      ]),
  });
}
