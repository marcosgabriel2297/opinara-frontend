import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { session } from '@/lib/http';
import { mockBusiness } from '@/mocks/fixtures';
import { givenMock, mockState } from '@/mocks/state';
import { renderApp, signIn } from '@/test/render';

beforeEach(() => {
  session.clear();
  signIn();
  localStorage.removeItem('opinara.business');
});

const BLOCKED_TITLE = 'Tu cuenta está pausada por falta de pago';

describe('pagos', () => {
  it('Configuración muestra si está al día y lleva al historial', async () => {
    const { user, router } = renderApp(['/settings']);

    const heading = await screen.findByRole('heading', { name: /Pagos/ });
    const card = heading.closest<HTMLElement>('[data-slot="card"]')!;
    expect(await within(card).findByText('Al día')).toBeInTheDocument();
    expect(within(card).getByText(/Estás al día: tu plan está pago hasta el/)).toBeInTheDocument();

    await user.click(within(card).getByRole('link', { name: /Ver pagos/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/settings/billing');
    });
  });

  it('el historial muestra cada pago con fecha, monto, hasta cuándo cubre y el detalle', async () => {
    renderApp(['/settings/billing']);

    const table = await screen.findByRole('table', { name: 'Historial de pagos' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('5 nov 2026');
    expect(rows[1]).toHaveTextContent(/\$\s?30\.000/);
    expect(rows[1]).toHaveTextContent('Transferencia');
    expect(rows[2]).toHaveTextContent('—');
    expect(screen.getByRole('link', { name: 'opinara.soporte@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:opinara.soporte@gmail.com',
    );
  });

  it('vencido: lo dice con la fecha del último pago', async () => {
    givenMock.payments([
      { urn: 'urn:payment:1', paidAt: '2026-01-05', amount: 1000, paidUntil: '2026-02-05', note: null },
    ]);
    renderApp(['/settings/billing']);

    expect(await screen.findByText('Vencido')).toBeInTheDocument();
    expect(screen.getByText(/Tu último pago cubrió hasta el 5 feb 2026/)).toBeInTheDocument();
  });

  it('sin pagos registrados', async () => {
    givenMock.payments([]);
    renderApp(['/settings/billing']);

    expect(await screen.findByText('Sin pagos')).toBeInTheDocument();
    expect(screen.getByText('Cuando registremos un pago, va a aparecer acá.')).toBeInTheDocument();
  });

  it('todo el equipo lo ve, también un MEMBER', async () => {
    givenMock.businesses([{ ...mockBusiness, role: 'MEMBER' }]);
    renderApp(['/settings/billing']);

    expect(await screen.findByRole('table', { name: 'Historial de pagos' })).toBeInTheDocument();
  });
});

describe('bloqueado por falta de pago', () => {
  it('en lugar del dashboard: comunicate con administración, los pagos y salir', async () => {
    givenMock.billingBlocked();
    renderApp(['/']);

    expect(await screen.findByRole('heading', { name: BLOCKED_TITLE })).toBeInTheDocument();
    expect(screen.getByText(/comunicate con administración/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'opinara.soporte@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:opinara.soporte@gmail.com',
    );
    expect(
      screen.getByText('Mientras tanto, tus QR no funcionan: quien los escanee ve que el código no está disponible.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Bloqueado')).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Historial de pagos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    // Sin la navegación del dashboard.
    expect(screen.queryByRole('navigation', { name: 'Secciones' })).not.toBeInTheDocument();
  });

  it('cualquier pantalla del dashboard lleva a lo mismo', async () => {
    givenMock.billingBlocked();
    renderApp(['/campaigns']);

    expect(await screen.findByRole('heading', { name: BLOCKED_TITLE })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Campañas y QR' })).not.toBeInTheDocument();
  });

  it('si lo bloquean con la sesión abierta, al próximo pedido muestra la pantalla de bloqueo', async () => {
    const { router } = renderApp(['/settings']);
    await screen.findByRole('heading', { name: 'Configuración' });

    givenMock.billingBlocked();
    await router.navigate('/campaigns');

    expect(await screen.findByRole('heading', { name: BLOCKED_TITLE })).toBeInTheDocument();
  });

  it('con otro negocio, deja pasar a ese', async () => {
    const otro = { ...mockBusiness, urn: 'urn:business:otro', name: 'Peluquería Estilo', slug: 'peluqueria' };
    givenMock.businesses([mockBusiness, otro]);
    givenMock.billingBlocked();
    const { user } = renderApp(['/settings']);

    await user.click(await screen.findByRole('button', { name: 'Ir a Peluquería Estilo' }));

    expect(await screen.findByRole('heading', { name: 'Configuración' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: BLOCKED_TITLE })).not.toBeInTheDocument();
    expect(mockState.businesses.find((business) => business.urn === otro.urn)?.billingBlocked).toBe(false);
  });
});
