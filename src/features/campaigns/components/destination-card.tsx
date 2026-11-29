import { ExternalLinkIcon } from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { t } from '@/i18n';

import { type Destination } from '../destination';

interface DestinationCardProps {
  businessName: string;
  destination: Destination;
}

/**
 * A dónde lleva el QR: el negocio, la sucursal y la página de reseñas de Google a la que termina
 * llevando. No muestra el link del QR (`/r/...`): el QR lo imprime Opinara.
 *
 * El link a Google va **directo** a `googleReviewUrl` (la misma URL a la que redirige el backend):
 * así se puede revisar el destino sin sumar un escaneo a las métricas.
 */
export function DestinationCard({ businessName, destination }: DestinationCardProps) {
  const copy = t.campaigns.detail.destination;
  const location = destination.location;

  return (
    <Card>
      <CardHeader>
        <CardTitle asChild>
          <h2>{copy.title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <dl className="grid gap-4">
          <div className="grid gap-0.5">
            <dt className="text-muted-foreground">{copy.business}</dt>
            <dd className="font-medium">{businessName}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-muted-foreground">{copy.location}</dt>
            <dd className="font-medium">{location?.title ?? t.campaigns.locationMissing}</dd>
            {location?.address !== undefined && <dd className="text-muted-foreground">{location.address}</dd>}
          </div>
          {destination.ok && (
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground">{copy.google}</dt>
              <dd>
                <a
                  href={destination.reviewUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 font-medium underline underline-offset-4"
                >
                  {copy.googleLink}
                  <ExternalLinkIcon aria-hidden className="size-3.5" />
                </a>
              </dd>
              <dd className="text-muted-foreground">{copy.googleHint}</dd>
            </div>
          )}
        </dl>
        <p className="text-muted-foreground">{copy.qrHint}</p>
      </CardContent>
    </Card>
  );
}
