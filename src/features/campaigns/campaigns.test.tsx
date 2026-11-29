import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { API_BASE_URL, session } from '@/lib/http';
import { apiErrorBody, mockBusiness, mockCampaigns, mockImportedLocation } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { givenMock } from '@/mocks/state';
import { renderApp, signIn } from '@/test/render';

const LISTA = '/campaigns';
const detalle = (campaignUrn: string) => `/campaigns/${encodeURIComponent(campaignUrn)}`;

beforeEach(() => {
  session.clear();
  signIn();
  localStorage.removeItem('opinara.business');
});

describe('listado de campañas', () => {
  it('muestra los escaneos de cada campaña', async () => {
    renderApp([LISTA]);

    expect(await screen.findByRole('link', { name: 'Mostrador' })).toBeInTheDocument();
    expect(screen.getByText('Escaneos')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
  });

  it('no presenta las redirecciones a Google como otra métrica: el backend las cuenta con cada escaneo', async () => {
    renderApp([LISTA]);

    await screen.findByText('200');
    // `googleClicks` (41 en el mock) no se muestra, ni suelto ni como porcentaje.
    expect(screen.queryByText('41')).not.toBeInTheDocument();
    expect(screen.queryByText('Fueron a Google')).not.toBeInTheDocument();
    expect(screen.queryByText(/de los escaneos/)).not.toBeInTheDocument();
  });

  it('no muestra opiniones internas: ya no existen', async () => {
    renderApp([LISTA]);

    await screen.findByText('200');
    expect(screen.queryByText(/opiniones internas/i)).not.toBeInTheDocument();
  });

  it('una campaña sin escaneos muestra 0', async () => {
    givenMock.campaigns([{ ...mockCampaigns[0]!, stats: { scans: 0, googleClicks: 0 } }]);
    renderApp([LISTA]);

    await screen.findByRole('link', { name: 'Mostrador' });
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('sin campañas invita a crear la primera', async () => {
    givenMock.campaigns([]);
    renderApp([LISTA]);

    expect(await screen.findByText('Todavía no tenés campañas')).toBeInTheDocument();
  });

  it('sin sucursales ofrece cargar una a mano o importarla de Google', async () => {
    givenMock.noImportedLocations();
    renderApp([LISTA]);

    expect(await screen.findByText('Primero sumá una sucursal')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agregar sucursal' })).toHaveAttribute('href', '/settings/locations/new');
    expect(screen.getByRole('link', { name: 'Importar desde Google' })).toHaveAttribute('href', '/settings/google');
  });

  it('a un MEMBER sin sucursales no le ofrece acciones que no puede hacer', async () => {
    givenMock.noImportedLocations();
    givenMock.businesses([{ ...mockBusiness, role: 'MEMBER' }]);
    renderApp([LISTA]);

    expect(await screen.findByText('Primero sumá una sucursal')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Agregar sucursal' })).not.toBeInTheDocument();
  });

  it('a un MEMBER no le ofrece crear campañas', async () => {
    givenMock.businesses([{ ...mockBusiness, role: 'MEMBER' }]);
    renderApp([LISTA]);

    await screen.findByRole('heading', { name: 'Campañas y QR' });
    expect(screen.queryByRole('button', { name: 'Crear campaña' })).not.toBeInTheDocument();
  });

  it('si la sucursal de una campaña ya no existe, lo dice en vez de mostrar el URN', async () => {
    givenMock.campaigns([{ ...mockCampaigns[0]!, locationUrn: 'urn:location:borrada' }]);
    renderApp([LISTA]);

    expect(await screen.findByText('Sucursal no encontrada')).toBeInTheDocument();
    expect(screen.queryByText('urn:location:borrada')).not.toBeInTheDocument();
  });

  it('a un MEMBER sin campañas no le pide que cree una', async () => {
    givenMock.businesses([{ ...mockBusiness, role: 'MEMBER' }]);
    givenMock.campaigns([]);
    renderApp([LISTA]);

    expect(
      await screen.findByText('Cuando el dueño o un administrador cree una, va a aparecer acá.'),
    ).toBeInTheDocument();
  });
});

describe('crear campaña', () => {
  it('crea la campaña, va al detalle y el QR ya queda pedido', async () => {
    const { user, router } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));
    await user.type(screen.getByLabelText('Nombre de la campaña'), 'Mesas');
    await user.click(screen.getByRole('button', { name: 'Crear campaña' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns/urn%3Acampaign%3Amesas');
    });
    expect(await screen.findByText(/Lo pediste el/)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Pedido');
  });

  it('no pide ni muestra el link del QR: lo arma Opinara', async () => {
    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));
    await user.type(screen.getByLabelText('Nombre de la campaña'), 'Mesas de afuera');

    expect(screen.queryByLabelText('Identificador en la URL')).not.toBeInTheDocument();
    expect(screen.queryByText(/\/r\//)).not.toBeInTheDocument();
  });

  it('si ya hay una campaña con ese nombre, lo marca en el nombre, con el foco ahí y qué hacer', async () => {
    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));
    await user.type(screen.getByLabelText('Nombre de la campaña'), 'Mostrador');
    await user.click(screen.getByRole('button', { name: 'Crear campaña' }));

    const name = screen.getByLabelText('Nombre de la campaña');
    const error = await screen.findByText(
      'Ya tenés una campaña que se llama «Mostrador». Usá otro nombre, por ejemplo «Mostrador 2».',
    );
    expect(name).toHaveFocus();
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name.getAttribute('aria-describedby')).toContain(error.id);
  });

  it('dice en qué negocio se crea la campaña', async () => {
    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));

    expect(screen.getByText(/Se crea en/)).toHaveTextContent('Se crea en Café de la Esquina.');
  });
});

describe('sucursales sin link de reseñas', () => {
  it('deshabilita la sucursal en el selector y explica por qué', async () => {
    givenMock.locationWithoutReviewUrl(mockImportedLocation.urn);
    givenMock.campaigns([]);
    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));

    // Con una sola sucursal y sin link, directamente no se puede crear nada.
    expect(await screen.findByText('Ninguna de tus sucursales tiene link de reseñas en Google')).toBeInTheDocument();
  });

  it('con varias sucursales, deja elegir solo las que sirven', async () => {
    server.use(
      http.get(`${API_BASE_URL}/businesses/:businessUrn/locations`, () =>
        HttpResponse.json([
          {
            urn: mockImportedLocation.urn,
            title: 'Centro',
            hasVoiceOfMerchant: true,
            isActive: true,
            createdAt: '2026-06-16T02:26:10.637Z',
            googleReviewUrl: 'https://search.google.com/local/writereview?placeid=ficticio',
          },
          {
            urn: 'urn:location:deposito',
            title: 'Depósito',
            hasVoiceOfMerchant: false,
            isActive: true,
            createdAt: '2026-06-16T02:26:10.637Z',
          },
        ]),
      ),
    );

    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));

    const select = screen.getByLabelText('Sucursal');
    const sinLink = within(select).getByRole('option', { name: /Depósito/ });

    expect(sinLink).toBeDisabled();
    expect(sinLink).toHaveTextContent('sin link de reseñas en Google');
    expect(within(select).getByRole('option', { name: 'Centro' })).toBeEnabled();
  });

  it('si el backend igual lo rechaza, muestra su mensaje', async () => {
    server.use(
      http.post(`${API_BASE_URL}/businesses/:businessUrn/campaigns`, () =>
        HttpResponse.json(apiErrorBody(400, 'LOCATION_NOT_REVIEWABLE'), { status: 400 }),
      ),
    );

    const { user } = renderApp([LISTA]);

    await user.click(await screen.findByRole('button', { name: 'Crear campaña' }));
    await user.type(screen.getByLabelText('Nombre de la campaña'), 'Mesas');
    await user.click(screen.getByRole('button', { name: 'Crear campaña' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Esa sucursal no tiene link de reseñas en Google.');
  });
});

/**
 * Cuenta los pedidos de QR. Sin `respond`, el pedido sigue al handler del mock, que actualiza el
 * estado como el backend: la recarga posterior de la campaña ya trae el pedido nuevo.
 */
function countQrRequests(respond?: () => Response | Promise<Response>) {
  const counter = { calls: 0 };
  server.use(
    http.post(`${API_BASE_URL}/businesses/:b/campaigns/:c/qr-request`, () => {
      counter.calls += 1;
      return respond?.();
    }),
  );
  return counter;
}

const withQrRequest = (qrRequest: (typeof mockCampaigns)[number]['qrRequest']) =>
  givenMock.campaigns([{ ...mockCampaigns[0]!, qrRequest }]);

describe('QR impreso', () => {
  it('nunca muestra el QR, su link ni el estudio de impresión', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    await screen.findByRole('heading', { name: 'Tu QR impreso' });
    expect(screen.queryByRole('img', { name: /Código QR/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/\/r\//)).not.toBeInTheDocument();
    expect(screen.queryByText('Estudio de impresión')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Imprimir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descargar solo el QR' })).not.toBeInTheDocument();
  });

  it('entregado: lo dice con la fecha y ofrece otra impresión', async () => {
    const counter = countQrRequests();
    const { user } = renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText(/Te lo entregamos el/)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Entregado');

    await user.click(screen.getByRole('button', { name: 'Pedir otra impresión' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Listo, ya pedimos tu QR.');
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Pedido');
    expect(screen.queryByRole('button', { name: 'Pedir otra impresión' })).not.toBeInTheDocument();
    expect(counter.calls).toBe(1);
  });

  it('una campaña sin pedido lo puede pedir', async () => {
    const counter = countQrRequests();
    withQrRequest(null);
    const { user } = renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText('Todavía no pediste el QR de esta campaña.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pedir el QR' }));

    expect(await screen.findByText(/Lo pediste el/)).toBeInTheDocument();
    expect(counter.calls).toBe(1);
  });

  it.each([
    ['PENDING', /Lo pediste el/, 'Pedido'],
    ['IN_PROGRESS', /Lo estamos preparando desde el/, 'En preparación'],
  ] as const)('con un pedido %s muestra el paso y no deja pedir otro', async (status, text, step) => {
    const counter = countQrRequests();
    withQrRequest({
      urn: 'urn:qr-request:abierto',
      status,
      requestedAt: '2026-11-20T10:00:00.000Z',
      statusChangedAt: '2026-11-21T10:00:00.000Z',
    });
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(step);
    expect(screen.queryByRole('button', { name: /Pedir/ })).not.toBeInTheDocument();
    expect(counter.calls).toBe(0);
  });

  it('si el pedido falla, lo dice y deja volver a intentar', async () => {
    countQrRequests(() => HttpResponse.json(apiErrorBody(500, 'INTERNAL_SERVER_ERROR'), { status: 500 }));
    const { user } = renderApp([detalle('urn:campaign:mostrador')]);

    await user.click(await screen.findByRole('button', { name: 'Pedir otra impresión' }));

    expect(await screen.findByText('No pudimos pedir el QR. Probá de nuevo en un rato.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pedir otra impresión' })).toBeEnabled();
  });

  it('a un MEMBER no le ofrece pedirlo y le dice quién puede', async () => {
    const counter = countQrRequests();
    givenMock.businesses([{ ...mockBusiness, role: 'MEMBER' }]);
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText('El QR lo pide el dueño o un administrador del negocio.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pedir/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A dónde lleva' })).toBeInTheDocument();
    expect(counter.calls).toBe(0);
  });

  it('muestra a dónde lleva: negocio, sucursal con dirección y la página de Google, sin el link del QR', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    const heading = await screen.findByRole('heading', { name: 'A dónde lleva' });
    const card = heading.closest<HTMLElement>('[data-slot="card"]')!;
    expect(within(card).getByText('Café de la Esquina — Centro')).toBeInTheDocument();
    expect(within(card).getByText('Av. Corrientes 1234, CABA')).toBeInTheDocument();
    expect(card).not.toHaveTextContent('/r/');
  });

  it('el link a Google va directo a la página de reseñas: no pasa por el QR ni suma escaneos', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    const google = await screen.findByRole('link', { name: 'Ver la página de reseñas' });
    expect(google).toHaveAttribute('href', 'https://search.google.com/local/writereview?placeid=ficticio');
    expect(google.getAttribute('href')).not.toContain('/r/');
    expect(google.getAttribute('href')).not.toContain('/public/');
    expect(google).toHaveAttribute('target', '_blank');
  });

  it('aclara qué son los escaneos', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText('Veces que se abrió el QR.')).toBeInTheDocument();
  });

  it('no ofrece pedirlo hasta poder confirmar la sucursal', async () => {
    server.use(http.get(`${API_BASE_URL}/businesses/:businessUrn/locations`, () => delay('infinite')));
    renderApp([detalle('urn:campaign:mostrador')]);

    await screen.findByRole('heading', { name: 'Mostrador' });
    expect(screen.getByText('Cargando…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pedir/ })).not.toBeInTheDocument();
  });

  it('si las sucursales no cargan, deja reintentar', async () => {
    server.use(
      http.get(`${API_BASE_URL}/businesses/:businessUrn/locations`, () =>
        HttpResponse.json(apiErrorBody(400, 'BAD_REQUEST'), { status: 400 }),
      ),
    );
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText('No pudimos comprobar a dónde lleva el QR')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pedir/ })).not.toBeInTheDocument();
  });

  it('con un backend anterior a los pedidos (sin qrRequest, con targetUrl) no se rompe', async () => {
    const { qrRequest: _omitido, ...anterior } = mockCampaigns[0]!;
    server.use(
      http.get(`${API_BASE_URL}/businesses/:b/campaigns/:c`, () =>
        HttpResponse.json({ ...anterior, targetUrl: 'http://localhost:5173/r/cafe-de-la-esquina/mostrador' }),
      ),
    );
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText('Todavía no pediste el QR de esta campaña.')).toBeInTheDocument();
    expect(screen.queryByText(/\/r\//)).not.toBeInTheDocument();
  });

  it('muestra el mensaje propio si la campaña no existe', async () => {
    renderApp([detalle('urn:campaign:no-existe')]);

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos la campaña.');
  });
});

describe('QR que no llevaría a Google: no se puede pedir', () => {
  const expectBlocked = async (title: string | RegExp, counter: { calls: number }) => {
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pedir/ })).not.toBeInTheDocument();
    expect(counter.calls).toBe(0);
  };

  it.each([
    ['PAUSED', 'Esta campaña está pausada'],
    ['ARCHIVED', 'Esta campaña está archivada'],
  ] as const)('campaña %s', async (status, title) => {
    const counter = countQrRequests();
    givenMock.campaigns([{ ...mockCampaigns[0]!, status }]);
    renderApp([detalle('urn:campaign:mostrador')]);

    await expectBlocked(title, counter);
  });

  it.each(['PAUSED', 'ARCHIVED'] as const)(
    'campaña %s: muestra su sucursal real, no "no encontrada"',
    async (status) => {
      givenMock.campaigns([{ ...mockCampaigns[0]!, status }]);
      renderApp([detalle('urn:campaign:mostrador')]);

      await screen.findByRole('heading', { name: 'Mostrador' });
      expect(await screen.findAllByText('Café de la Esquina — Centro')).not.toHaveLength(0);
      expect(screen.queryByText('Sucursal no encontrada')).not.toBeInTheDocument();
    },
  );

  it('sucursal desactivada', async () => {
    const counter = countQrRequests();
    givenMock.locationInactive(mockImportedLocation.urn);
    renderApp([detalle('urn:campaign:mostrador')]);

    await expectBlocked('La sucursal Café de la Esquina — Centro está desactivada', counter);
    expect(screen.getByRole('link', { name: 'Revisar sucursales' })).toHaveAttribute('href', '/settings/google');
  });

  it('sucursal sin link de reseñas en Google', async () => {
    const counter = countQrRequests();
    givenMock.locationWithoutReviewUrl(mockImportedLocation.urn);
    renderApp([detalle('urn:campaign:mostrador')]);

    await expectBlocked('Café de la Esquina — Centro no tiene link de reseñas en Google', counter);
  });

  it('sucursal que ya no existe', async () => {
    const counter = countQrRequests();
    givenMock.campaigns([{ ...mockCampaigns[0]!, locationUrn: 'urn:location:borrada' }]);
    renderApp([detalle('urn:campaign:mostrador')]);

    await expectBlocked('No encontramos la sucursal de esta campaña', counter);
    // Nunca el URN crudo como si fuera un nombre.
    expect(screen.queryByText('urn:location:borrada')).not.toBeInTheDocument();
  });

  it('sucursal con un link que no es una URL https válida', async () => {
    const counter = countQrRequests();
    server.use(
      http.get(`${API_BASE_URL}/businesses/:businessUrn/locations`, () =>
        HttpResponse.json([
          {
            urn: mockImportedLocation.urn,
            title: mockImportedLocation.title,
            hasVoiceOfMerchant: true,
            isActive: true,
            createdAt: '2026-06-16T02:26:10.637Z',
            googleReviewUrl: 'javascript:alert(1)',
          },
        ]),
      ),
    );
    renderApp([detalle('urn:campaign:mostrador')]);

    await expectBlocked(/no tiene link de reseñas en Google/, counter);
  });

  it('campaña activa y sucursal activa con link: se puede pedir', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByRole('button', { name: 'Pedir otra impresión' })).toBeInTheDocument();
  });
});

describe('escaneos por semana en el detalle', () => {
  it('muestra la evolución y desde cuándo hay datos con fecha', async () => {
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByRole('heading', { name: 'Escaneos por semana' })).toBeInTheDocument();
    expect(await screen.findByText(/Escaneos con fecha desde el/)).toBeInTheDocument();
  });

  it('sin escaneos con fecha lo explica en vez de dibujar un gráfico vacío sin contexto', async () => {
    givenMock.scanWeeks([]);
    renderApp([detalle('urn:campaign:mostrador')]);

    expect(await screen.findByText(/Todavía no hay escaneos con fecha/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Escaneos por semana' })).not.toBeInTheDocument();
  });
});
