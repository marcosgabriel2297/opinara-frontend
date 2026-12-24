import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { browser } from '@/lib/browser';
import { session } from '@/lib/http';
import { mockBusiness, mockLoyaltyMembers, mockLoyaltyProgram } from '@/mocks/fixtures';
import { givenMock, mockState } from '@/mocks/state';
import { renderApp } from '@/test/render';

import { readCardTokens } from './card-storage';

const ANA = mockLoyaltyMembers[0]!;
const BRUNO = mockLoyaltyMembers[1]!;
const SIGNUP = `/f/${mockBusiness.slug}/${mockLoyaltyProgram.slug}`;

beforeEach(() => {
  // Lo público no necesita sesión: el cliente del comercio no tiene cuenta en Opinara.
  session.clear();
  localStorage.clear();
});

describe('el alta de la tarjeta', () => {
  it('muestra el premio y las condiciones del comercio', async () => {
    renderApp([SIGNUP]);

    expect(await screen.findByRole('heading', { name: 'Con 5 sellos: Un café gratis' })).toBeInTheDocument();
    expect(screen.getByText(mockBusiness.name)).toBeInTheDocument();
    expect(screen.getByText('No acumulable con otras promociones.')).toBeInTheDocument();
    expect(screen.queryByText(/reseña/i)).not.toBeInTheDocument();
  });

  it('avisa en las condiciones que puede recibir avisos de su tarjeta por WhatsApp', async () => {
    renderApp([SIGNUP]);

    const accept = await screen.findByRole('checkbox', { name: /Acepto la política de privacidad/ });
    expect(accept).toHaveAccessibleDescription(
      `${mockBusiness.name} puede escribirte por WhatsApp para avisarte de tu tarjeta, por ejemplo cuando te falta poco para el premio. Lo podés apagar cuando quieras desde tu tarjeta.`,
    );
  });

  it('exige aceptar las condiciones', async () => {
    const { user } = renderApp([SIGNUP]);

    await user.type(await screen.findByLabelText('Tu nombre'), 'Carla');
    await user.type(screen.getByLabelText('Celular'), '11 4444-5555');
    await user.click(screen.getByRole('button', { name: 'Sacar mi tarjeta' }));

    expect(await screen.findByText('Para sacar la tarjeta tenés que aceptar las condiciones.')).toBeInTheDocument();
    expect(mockState.loyalty.members).toHaveLength(2);
  });

  it('crea la tarjeta, la guarda en el teléfono y la muestra', async () => {
    const { user, router } = renderApp([SIGNUP]);

    await user.type(await screen.findByLabelText('Tu nombre'), 'Carla');
    await user.type(screen.getByLabelText('Celular'), '11 4444-5555');
    await user.click(screen.getByRole('checkbox', { name: /Acepto la política de privacidad/ }));
    await user.click(screen.getByRole('button', { name: 'Sacar mi tarjeta' }));

    expect(await screen.findByText('0 de 5 sellos')).toBeInTheDocument();
    expect(screen.getAllByText('Carla').length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe('/card');
    expect(router.state.location.hash).toMatch(/^#token=/);
    expect(readCardTokens()).toHaveLength(1);
    // Recién creada, ofrece mandarse el link por WhatsApp al propio número.
    expect(screen.getByRole('heading', { name: '¡Listo, ya tenés tu tarjeta!' })).toBeInTheDocument();
    const whatsapp = screen.getByRole('link', { name: 'Mandarme el link por WhatsApp' });
    expect(whatsapp.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5491144445555\?text=/);
    expect(decodeURIComponent(whatsapp.getAttribute('href') ?? '')).toContain('/card#token=');
    expect(mockState.loyalty.members.at(-1)).toMatchObject({
      name: 'Carla',
      phone: '+5491144445555',
      marketing: false,
    });
  });

  it('el campo trampa contra bots no se parece a nada que autocomplete el navegador', async () => {
    const { container } = renderApp([SIGNUP]);

    await screen.findByLabelText('Celular');
    const trap = container.querySelector('#signup-hp');
    expect(trap).not.toBeNull();
    expect(trap?.outerHTML).not.toMatch(/website|url|web/i);
    expect(trap).toHaveAttribute('autocomplete', 'off');
  });

  it('si el celular ya tiene tarjeta, no saca otra y dice cómo recuperarla', async () => {
    const { user } = renderApp([SIGNUP]);

    await user.type(await screen.findByLabelText('Tu nombre'), 'Ana');
    await user.type(screen.getByLabelText('Celular'), '011 15 2345-6789');
    await user.click(screen.getByRole('checkbox', { name: /Acepto la política de privacidad/ }));
    await user.click(screen.getByRole('button', { name: 'Sacar mi tarjeta' }));

    expect(await screen.findByText(/Ya tenés una tarjeta con ese celular/)).toBeInTheDocument();
    expect(mockState.loyalty.members).toHaveLength(2);
  });

  it('un programa pausado o inexistente no muestra el formulario', async () => {
    givenMock.loyaltyPrograms([{ ...mockLoyaltyProgram, status: 'PAUSED' }]);
    renderApp([SIGNUP]);

    expect(await screen.findByText('Esta tarjeta no está disponible')).toBeInTheDocument();
    expect(screen.queryByLabelText('Celular')).not.toBeInTheDocument();
  });
});

describe('la tarjeta', () => {
  it('muestra los sellos, lo que falta y el código para la caja', async () => {
    renderApp([`/card#token=${ANA.cardToken}`]);

    expect(await screen.findByText('3 de 5 sellos')).toBeInTheDocument();
    expect(screen.getAllByText('Ana').length).toBeGreaterThan(0);
    expect(screen.getByText('Te faltan 2 sellos para: Un café gratis')).toBeInTheDocument();
    expect(screen.getByAltText('Código QR de tu tarjeta de sellos')).toBeInTheDocument();
    expect(screen.getByText('K3F 9QX')).toBeInTheDocument();
    expect(screen.queryByText(/reseña/i)).not.toBeInTheDocument();
  });

  it('desde "Tenela a mano" se puede mandar el link al propio WhatsApp', async () => {
    const { user } = renderApp([`/card#token=${ANA.cardToken}`]);

    await user.click(await screen.findByText('Tenela a mano'));

    const href = screen.getByRole('link', { name: 'Mandarme el link por WhatsApp' }).getAttribute('href') ?? '';
    expect(href).toMatch(/^https:\/\/wa\.me\/5491123456789\?text=/);
    expect(decodeURIComponent(href)).toContain(`/card#token=${ANA.cardToken}`);
    expect(screen.queryByRole('heading', { name: '¡Listo, ya tenés tu tarjeta!' })).not.toBeInTheDocument();
  });

  it('con la tarjeta completa, avisa el premio', async () => {
    renderApp([`/card#token=${BRUNO.cardToken}`]);

    expect(await screen.findByText('¡Tenés un premio! Pedilo en la caja: Un café gratis.')).toBeInTheDocument();
  });

  it('se recuerda en el teléfono: /card sin link abre la guardada', async () => {
    localStorage.setItem('opinara.loyalty-cards', JSON.stringify([ANA.cardToken]));
    const { router } = renderApp(['/card']);

    expect(await screen.findByText('3 de 5 sellos')).toBeInTheDocument();
    expect(router.state.location.hash).toBe(`#token=${ANA.cardToken}`);
  });

  it('con varias guardadas, deja elegir', async () => {
    localStorage.setItem('opinara.loyalty-cards', JSON.stringify([ANA.cardToken, BRUNO.cardToken]));
    const { user } = renderApp(['/card']);

    expect(await screen.findByRole('heading', { name: 'Tus tarjetas' })).toBeInTheDocument();
    const links = await screen.findAllByRole('link', { name: new RegExp(mockBusiness.name) });
    expect(links).toHaveLength(2);

    await user.click(links[1]!);
    expect(await screen.findByText('¡Tenés un premio! Pedilo en la caja: Un café gratis.')).toBeInTheDocument();
  });

  it('sin tarjetas guardadas ni link, explica cómo conseguirla', async () => {
    renderApp(['/card']);

    expect(await screen.findByText('No hay tarjetas guardadas en este teléfono')).toBeInTheDocument();
  });

  it('un link que ya no sirve se olvida', async () => {
    localStorage.setItem('opinara.loyalty-cards', JSON.stringify(['token-viejo']));
    renderApp(['/card#token=token-viejo']);

    expect(await screen.findByText('No encontramos tu tarjeta')).toBeInTheDocument();
    await waitFor(() => {
      expect(readCardTokens()).toEqual([]);
    });
  });

  it('el cliente borra sus datos, con confirmación', async () => {
    const { user } = renderApp([`/card#token=${ANA.cardToken}`]);

    await user.click(await screen.findByText('Tus datos'));
    expect(screen.getByText('ana@mail.test')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Borrar mis datos' }));
    await user.click(screen.getByRole('button', { name: 'Sí, borrar todo' }));

    expect(await screen.findByText('Borramos tus datos')).toBeInTheDocument();
    expect(mockState.loyalty.members.some((member) => member.urn === ANA.urn)).toBe(false);
  });

  it('pausada (o fuera del plan), la tarjeta se sigue viendo', async () => {
    givenMock.withoutLoyalty();
    renderApp([`/card#token=${ANA.cardToken}`]);

    expect(await screen.findByText('3 de 5 sellos')).toBeInTheDocument();
    expect(screen.getByText('Por ahora esta tarjeta no suma sellos.')).toBeInTheDocument();
  });
});

describe('los avisos por WhatsApp desde la tarjeta', () => {
  it('el cliente los apaga y los vuelve a prender', async () => {
    const { user } = renderApp([`/card#token=${ANA.cardToken}`]);

    const toggle = await screen.findByRole('checkbox', { name: /me avise por WhatsApp/ });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(await screen.findByText('Listo, no te van a llegar más avisos.')).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
    expect(mockState.loyalty.members[0]?.remindersOptOutBy).toBe('CLIENT');

    await user.click(toggle);
    expect(await screen.findByText('Listo, te vamos a avisar.')).toBeInTheDocument();
    expect(mockState.loyalty.members[0]?.remindersOptOutBy).toBeNull();
  });
});

describe('agregar la tarjeta a la pantalla de inicio', () => {
  const card = `/card#token=${ANA.cardToken}`;
  const action = 'Agregar a la pantalla de inicio';

  afterEach(() => {
    // El aviso de instalación queda guardado a nivel de módulo: esto lo descarta.
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    vi.restoreAllMocks();
  });

  function offerInstall(outcome: 'accepted' | 'dismissed') {
    const prompt = vi.fn(() => Promise.resolve());
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    return prompt;
  }

  it('en Android, el botón abre el diálogo de instalación del navegador', async () => {
    vi.spyOn(browser, 'isAndroid').mockReturnValue(true);
    const { user } = renderApp([card]);
    await screen.findByText('3 de 5 sellos');
    expect(document.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/card.webmanifest');

    const prompt = offerInstall('accepted');
    await user.click(screen.getByRole('button', { name: action }));

    expect(prompt).toHaveBeenCalledOnce();
    expect(await screen.findByText(/¡Listo! Buscá «Mi tarjeta»/)).toBeInTheDocument();
  });

  it('en Android, si cancela o el navegador no lo ofrece, quedan los pasos a mano', async () => {
    vi.spyOn(browser, 'isAndroid').mockReturnValue(true);
    const { user } = renderApp([card]);
    await screen.findByText('3 de 5 sellos');

    offerInstall('dismissed');
    await user.click(screen.getByRole('button', { name: action }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: action })).toHaveAttribute('aria-expanded', 'false');
    });
    await user.click(screen.getByRole('button', { name: action }));

    expect(screen.getByText('Tocá el menú del navegador (⋮).')).toBeVisible();
  });

  it('en iPhone muestra los pasos y no lleva manifest: el ícono tiene que guardar el link', async () => {
    vi.spyOn(browser, 'isAppleMobile').mockReturnValue(true);
    const { user } = renderApp([card]);

    await user.click(await screen.findByRole('button', { name: action }));

    expect(screen.getByText(/Elegí «Agregar a inicio»/)).toBeVisible();
    expect(document.querySelector('link[rel="manifest"]')).toBeNull();
    expect(document.querySelector('link[rel="apple-touch-icon"]')).not.toBeNull();
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
      'content',
      mockBusiness.name,
    );
  });

  it('en Chrome de iPhone, los pasos son los de Chrome y se puede llevar el link a Safari', async () => {
    vi.spyOn(browser, 'isAppleMobile').mockReturnValue(true);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
    );
    const { user } = renderApp([card]);

    await user.click(await screen.findByRole('button', { name: action }));
    expect(screen.getByText(/al lado de la barra de direcciones/)).toBeVisible();

    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Copiar link para Safari' }));
    expect(await screen.findByText(/Link copiado/)).toBeInTheDocument();
    expect(write).toHaveBeenCalledWith(window.location.href);
  });

  it('en Safari no hace falta copiar el link', async () => {
    vi.spyOn(browser, 'isAppleMobile').mockReturnValue(true);
    vi.spyOn(browser, 'appleBrowser').mockReturnValue('safari');
    const { user } = renderApp([card]);

    await user.click(await screen.findByRole('button', { name: action }));
    expect(screen.queryByRole('button', { name: 'Copiar link para Safari' })).not.toBeInTheDocument();
  });

  it('abierta desde el ícono, no se ofrece de nuevo', async () => {
    vi.spyOn(browser, 'isAndroid').mockReturnValue(true);
    vi.spyOn(browser, 'isStandalone').mockReturnValue(true);
    renderApp([card]);

    await screen.findByText('3 de 5 sellos');
    expect(screen.queryByRole('button', { name: action })).not.toBeInTheDocument();
  });
});
