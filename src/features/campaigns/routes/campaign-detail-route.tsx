import { useState } from 'react';
import { useParams } from 'react-router';

import { paths } from '@/app/paths';
import { ErrorState } from '@/components/error-state';
import { BackLink, PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useCurrentBusiness } from '@/features/businesses/use-business';
import { useLocations } from '@/features/locations/queries';
import { t } from '@/i18n';

import { CampaignStatsRow } from '../components/campaign-stats';
import { DestinationCard } from '../components/destination-card';
import { QrRequestCard } from '../components/qr-request-card';
import { RefreshScansButton } from '../components/refresh-scans-button';
import { ScanChart } from '../components/scan-chart';
import { resolveDestination } from '../destination';
import { useCampaign, useRequestQr, useScansByWeek } from '../queries';

/**
 * Detalle de una campaña: en qué está el pedido del QR impreso, los escaneos y a dónde lleva.
 *
 * El comercio no ve el QR ni su link: lo prepara e imprime Opinara (ver `QrRequestCard`). Crear la
 * campaña ya lo pide; desde acá se pide para las campañas anteriores o para una reimpresión.
 */
export default function CampaignDetailRoute() {
  const business = useCurrentBusiness();
  const { campaignUrn = '' } = useParams<{ campaignUrn: string }>();

  const campaignQuery = useCampaign(business.urn, campaignUrn);
  const locationsQuery = useLocations(business.urn);
  const requestQr = useRequestQr(business.urn, campaignUrn);
  const [justRequested, setJustRequested] = useState(false);

  const campaign = campaignQuery.data;
  const destination =
    campaign !== undefined && locationsQuery.data !== undefined
      ? resolveDestination(campaign, locationsQuery.data)
      : undefined;
  const canRequest = business.role === 'OWNER' || business.role === 'ADMIN';
  const scansQuery = useScansByWeek(business.urn, campaign === undefined ? null : campaign.urn);

  const location = destination?.location;

  return (
    <div className="grid gap-6">
      {/* El regreso queda montado siempre: si se reemplazara al llegar los datos, un clic justo en
          ese momento se perdería. */}
      <div className="grid gap-3">
        <BackLink to={paths.campaigns} label={t.campaigns.detail.back} />
        {campaignQuery.isPending && (
          <>
            <Spinner label={t.common.loading} />
            <Skeleton className="h-7 w-48" />
          </>
        )}
        {campaign !== undefined && (
          <PageHeader
            className="mb-0"
            title={campaign.name}
            description={
              <span className="inline-flex flex-wrap items-center gap-2">
                {locationsQuery.isSuccess && (location?.title ?? t.campaigns.locationMissing)}
                <Badge variant={campaign.status === 'ACTIVE' ? 'success' : 'outline'}>
                  {t.campaigns.status[campaign.status]}
                </Badge>
              </span>
            }
          />
        )}
      </div>

      {campaignQuery.isError && <ErrorState error={campaignQuery.error} onRetry={() => void campaignQuery.refetch()} />}

      {campaign !== undefined && (
        <>
          {locationsQuery.isPending && <Spinner label={t.common.loading} />}

          {/* Sin sucursales no se puede confirmar el destino: no se ofrece pedir el QR. */}
          {locationsQuery.isError && (
            <ErrorState
              title={t.campaigns.detail.destination.unknownTitle}
              error={locationsQuery.error}
              onRetry={() => void locationsQuery.refetch()}
            />
          )}

          {destination !== undefined && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
              <div className="grid gap-6">
                <QrRequestCard
                  qrRequest={campaign.qrRequest}
                  destination={destination}
                  canRequest={canRequest}
                  request={{
                    run: () => {
                      requestQr.mutate(undefined, {
                        onSuccess: () => {
                          setJustRequested(true);
                        },
                      });
                    },
                    isPending: requestQr.isPending,
                    isError: requestQr.isError,
                    justRequested,
                  }}
                />

                <Card>
                  <CardContent className="grid gap-5">
                    <CampaignStatsRow campaign={campaign} showHint />
                    {scansQuery.data !== undefined && (
                      <div className="grid gap-3 border-t pt-4">
                        <h2 className="text-sm font-semibold">{t.campaigns.detail.scansTitle}</h2>
                        <ScanChart data={scansQuery.data} />
                      </div>
                    )}
                    <RefreshScansButton businessUrn={business.urn} />
                  </CardContent>
                </Card>
              </div>

              <DestinationCard businessName={business.name} destination={destination} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
