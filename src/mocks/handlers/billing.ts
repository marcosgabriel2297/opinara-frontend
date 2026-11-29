import { http, HttpResponse } from 'msw';

import { API_BASE_URL } from '@/lib/http';

import { apiErrorBody } from '../fixtures';
import { mockState } from '../state';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Como el guard del backend: con el negocio bloqueado por falta de pago, todo lo del negocio
 * responde `BUSINESS_BILLING_BLOCKED` salvo sus pagos. Va antes que los demás handlers.
 */
const billingGuard = http.all(`${API_BASE_URL}/businesses/:businessUrn/*`, ({ params, request }) => {
  const business = mockState.businesses.find(
    (candidate) => candidate.urn === decodeURIComponent(String(params.businessUrn)),
  );
  if (business?.billingBlocked !== true) return undefined;
  if (new URL(request.url).pathname.endsWith('/billing')) return undefined;
  return HttpResponse.json(apiErrorBody(403, 'BUSINESS_BILLING_BLOCKED'), { status: 403 });
});

export const billingHandlers = [
  billingGuard,
  http.get(`${API_BASE_URL}/businesses/:businessUrn/billing`, () => {
    const { payments, blockedAt } = mockState.billing;
    const paidUntil = payments.reduce<string | null>(
      (latest, payment) => (latest === null || payment.paidUntil > latest ? payment.paidUntil : latest),
      null,
    );
    return HttpResponse.json({
      paidUntil,
      upToDate: paidUntil !== null && paidUntil >= today(),
      blocked: blockedAt !== null,
      blockedAt,
      payments,
    });
  }),
];
