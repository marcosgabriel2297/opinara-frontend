import { RefreshCwIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { t } from '@/i18n';

import { useRefreshScans } from '../queries';

/**
 * Vuelve a pedir los escaneos. Cada escaneo se cuenta en el momento, pero la pantalla no se entera
 * sola: sin esto había que recargar la página para verlo.
 */
export function RefreshScansButton({ businessUrn }: { businessUrn: string }) {
  const refresh = useRefreshScans(businessUrn);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={refresh.isPending}
        onClick={() => {
          refresh.mutate();
        }}
      >
        <RefreshCwIcon aria-hidden className={refresh.isPending ? 'animate-spin' : undefined} />
        {refresh.isPending ? t.campaigns.refresh.pending : t.campaigns.refresh.action}
      </Button>
      <span aria-live="polite" className="text-muted-foreground text-sm">
        {refresh.isSuccess && t.campaigns.refresh.done}
        {refresh.isError && t.campaigns.refresh.error}
      </span>
    </div>
  );
}
