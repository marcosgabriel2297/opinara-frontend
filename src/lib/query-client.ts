import { QueryClient } from '@tanstack/react-query';

import { isApiError } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';

/** Un 4xx no se arregla reintentando: solo se reintenta lo que puede ser transitorio. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!isApiError(error)) return false;

  return error.statusCode === 0 || error.statusCode >= 500;
}

/**
 * Si bloquean el negocio por falta de pago con la sesión abierta, cualquier pedido responde
 * `BUSINESS_BILLING_BLOCKED`: se vuelven a pedir los negocios, y `RequireBusiness` muestra la
 * pantalla de "comunicate con administración" en lugar de un error suelto.
 *
 * Aparte de `createQueryClient` para que los tests (que arman su propio cliente) lo usen igual.
 */
export function watchBillingBlocked(client: QueryClient): () => void {
  const onError = (error: unknown) => {
    if (isApiError(error) && error.is('BUSINESS_BILLING_BLOCKED')) {
      void client.invalidateQueries({ queryKey: queryKeys.businesses(), exact: true });
    }
  };
  const stopQueries = client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') onError(event.action.error);
  });
  const stopMutations = client.getMutationCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') onError(event.action.error);
  });
  return () => {
    stopQueries();
    stopMutations();
  };
}

export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
  watchBillingBlocked(client);
  return client;
}
