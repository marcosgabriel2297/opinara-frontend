import { AlertTriangleIcon, CheckIcon } from 'lucide-react';
import { Link } from 'react-router';

import { paths } from '@/app/paths';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { type QrRequest, type QrRequestStatus } from '../api/schemas';
import { type Destination, type DestinationProblem } from '../destination';

const STEPS: QrRequestStatus[] = ['PENDING', 'IN_PROGRESS', 'DELIVERED'];

interface QrRequestCardProps {
  qrRequest: QrRequest | null;
  destination: Destination;
  /** Solo OWNER y ADMIN piden el QR (el backend lo exige). */
  canRequest: boolean;
  request: { run: () => void; isPending: boolean; isError: boolean; justRequested: boolean };
}

/**
 * El QR impreso de la campaña. El comercio no ve el QR ni su link: lo pide, y Opinara lo prepara,
 * lo imprime y se lo entrega. Acá se sigue en qué paso está.
 *
 * Si la campaña no lleva a Google (pausada, sucursal sin link…) no se ofrece pedirlo: quien lo
 * escanee terminaría en "no disponible".
 */
export function QrRequestCard({ qrRequest, destination, canRequest, request }: QrRequestCardProps) {
  const copy = t.campaigns.detail.qrRequest;
  const open = qrRequest !== null && qrRequest.status !== 'DELIVERED';
  const canAsk = canRequest && destination.ok && !open;

  return (
    <Card>
      <CardHeader>
        <CardTitle asChild>
          <h2>{copy.title}</h2>
        </CardTitle>
        <CardDescription>{copy.intro}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {!destination.ok && <BlockedNotice problem={destination.problem} locationTitle={destination.location?.title} />}

        {qrRequest === null ? (
          <p className="text-sm">{copy.none}</p>
        ) : (
          <>
            <Steps current={qrRequest.status} />
            <p className="text-sm">
              {copy.status[qrRequest.status].replace('{date}', formatDate(qrRequest.statusChangedAt) ?? '')}
            </p>
          </>
        )}

        {request.justRequested && open && (
          <p role="status" className="text-sm font-medium">
            {copy.requested}
          </p>
        )}

        {request.isError && (
          <Alert variant="destructive">
            <AlertDescription>{copy.error}</AlertDescription>
          </Alert>
        )}

        {canAsk && (
          <div>
            <Button type="button" onClick={request.run} disabled={request.isPending}>
              {request.isPending ? copy.requesting : qrRequest === null ? copy.request : copy.reprint}
            </Button>
          </div>
        )}

        {!canRequest && destination.ok && !open && <p className="text-muted-foreground text-sm">{copy.ownerOnly}</p>}
      </CardContent>
    </Card>
  );
}

function Steps({ current }: { current: QrRequestStatus }) {
  const copy = t.campaigns.detail.qrRequest;
  const reached = STEPS.indexOf(current);

  return (
    <ol className="grid grid-cols-3 gap-2 text-sm">
      {STEPS.map((step, index) => {
        const done = index <= reached;
        return (
          <li
            key={step}
            aria-current={index === reached ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 border-t-2 pt-2',
              done ? 'border-primary font-medium' : 'border-muted text-muted-foreground',
            )}
          >
            {done && <CheckIcon aria-hidden className="text-primary size-4 shrink-0" />}
            <span>{copy.steps[step]}</span>
            {index === reached && <span className="sr-only">({copy.current})</span>}
          </li>
        );
      })}
    </ol>
  );
}

function BlockedNotice({ problem, locationTitle }: { problem: DestinationProblem; locationTitle: string | undefined }) {
  const copy = t.campaigns.detail.blocked[problem];
  const isLocationProblem = problem.startsWith('location-');

  return (
    <Alert variant="warning">
      <AlertTriangleIcon aria-hidden />
      <AlertTitle>{copy.title.replace('{location}', locationTitle ?? '')}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{copy.body}</p>
        {isLocationProblem && (
          <Button asChild size="sm" variant="outline">
            <Link viewTransition to={paths.google}>
              {t.campaigns.detail.blocked.action}
            </Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
