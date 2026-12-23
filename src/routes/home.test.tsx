import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { API_BASE_URL, session } from '@/lib/http';
import { mockCampaigns, mockReviews } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { givenMock } from '@/mocks/state';
import { renderApp, signIn } from '@/test/render';

beforeEach(() => {
  session.clear();
  signIn();
  localStorage.removeItem('opinara.business');
  sessionStorage.clear();
});

describe('Hoy', () => {
  it('dice cuántas esperan respuesta y lleva al modo foco', async () => {
    renderApp(['/']);

    const title = await screen.findByRole('heading', { level: 1 });
    expect(title).toHaveTextContent('Tenés 3 reseñas esperando tu respuesta.');
    expect(screen.getByRole('link', { name: /Empezar a responder/ })).toHaveAttribute('href', '/reviews/respond');
  });

  it('muestra las primeras de la fila, la que más espera primero', async () => {
    renderApp(['/']);

    const section = (await screen.findByRole('heading', { name: 'Próximas en la fila' })).closest('section')!;
    const items = await within(section).findAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Sin estrellas, solo texto.');
    expect(within(section).getByRole('link', { name: 'Ver las 3' })).toHaveAttribute('href', '/reviews/respond');
  });

  it('el promedio no cuenta las reseñas sin calificación', async () => {
    renderApp(['/']);

    // 5, 2 y 4 (la de 0 no cuenta): 3,67 → "3,7".
    expect(await screen.findByText('3,7')).toBeInTheDocument();
    expect(screen.getByText('4 reseñas en total')).toBeInTheDocument();
  });

  it('con todo respondido no ofrece un botón que no lleva a nada', async () => {
    givenMock.reviews(mockReviews.map((review) => ({ ...review, reply: { comment: 'Gracias' } })));
    renderApp(['/']);

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Respondiste todas tus reseñas.');
    expect(screen.queryByRole('link', { name: /Empezar a responder/ })).not.toBeInTheDocument();
  });

  it('muestra los escaneos totales y su evolución por semana, también como tabla', async () => {
    renderApp(['/']);

    expect(await screen.findByText('escaneos en total')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Escaneos por semana' });
    // 12 semanas + el encabezado.
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).getAllByRole('row').at(-1)).toHaveTextContent('45');
  });

  it('con escaneos solo de antes del registro por fecha, explica en vez de dibujar columnas vacías', async () => {
    givenMock.scanWeeks([]);
    renderApp(['/']);

    expect(await screen.findByText('escaneos en total')).toBeInTheDocument();
    expect(await screen.findByText(/Todavía no hay escaneos con fecha/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Escaneos por semana' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Semana del/)).not.toBeInTheDocument();
  });

  it('actualiza el total y la evolución de escaneos sin recargar la página', async () => {
    givenMock.scanWeeks([]);
    renderApp(['/']);
    const section = (await screen.findByRole('heading', { name: 'Tus QR' })).closest('section')!;
    await within(section).findByText(/Todavía no hay escaneos con fecha/);
    expect(within(section).queryByText('777')).not.toBeInTheDocument();

    server.use(
      http.get(`${API_BASE_URL}/businesses/:businessUrn/campaigns`, () =>
        HttpResponse.json([{ ...mockCampaigns[0]!, stats: { scans: 777, googleClicks: 777 } }]),
      ),
    );
    givenMock.scanWeeks([1]);
    await userEvent.click(within(section).getByRole('button', { name: 'Actualizar escaneos' }));

    expect(await within(section).findByText('777')).toBeInTheDocument();
    expect(await within(section).findByRole('table', { name: 'Escaneos por semana' })).toBeInTheDocument();
    expect(await within(section).findByText('Actualizado.')).toBeInTheDocument();
  });

  it('si no puede actualizar los escaneos, lo dice', async () => {
    renderApp(['/']);
    const button = await screen.findByRole('button', { name: 'Actualizar escaneos' });

    server.use(http.get(`${API_BASE_URL}/businesses/:businessUrn/scans`, () => HttpResponse.json({}, { status: 400 })));
    await userEvent.click(button);

    expect(await screen.findByText(/No pudimos actualizar los escaneos/)).toBeInTheDocument();
  });

  it('sin Google ni sucursales, guía con los primeros pasos', async () => {
    givenMock.connection(null);
    givenMock.noImportedLocations();
    renderApp(['/']);

    const steps = (await screen.findByRole('heading', { name: 'Primeros pasos' })).closest('section')!;
    const current = within(steps)
      .getAllByRole('listitem')
      .filter((item) => item.getAttribute('aria-current') === 'step');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Conectar tu cuenta de Google');
    expect(within(current[0]!).getByRole('link', { name: /Seguir/ })).toHaveAttribute('href', '/settings/google');
  });

  it('la navegación avisa cuántas esperan respuesta', async () => {
    renderApp(['/']);

    const nav = await screen.findByRole('navigation', { name: 'Secciones' });
    expect(await within(nav).findByRole('link', { name: 'Reseñas, 3 sin responder' })).toHaveAttribute(
      'href',
      '/reviews',
    );
  });
});
