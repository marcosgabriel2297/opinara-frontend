import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { session } from '@/lib/http';
import { mockBusiness, mockLoyaltyMembers, mockLoyaltyProgram } from '@/mocks/fixtures';
import { givenMock, mockState } from '@/mocks/state';
import { renderApp, signIn } from '@/test/render';

const ANA = mockLoyaltyMembers[0]!;
const PROGRAM = {
  ...mockLoyaltyProgram,
  stampsRequired: 15,
  rewardDescription: 'Un desayuno',
  rewardHidden: true,
  milestones: [
    { id: 'cafe', stamps: 5, description: 'Un café', hidden: false },
    { id: 'torta', stamps: 10, description: 'Una torta', hidden: true },
  ],
};
const programPath = `/loyalty/programs/${encodeURIComponent(PROGRAM.urn)}`;

beforeEach(() => {
  session.clear();
  signIn();
  localStorage.clear();
  givenMock.loyaltyPrograms([PROGRAM]);
});

describe('configurar los premios', () => {
  it('crea una tarjeta con premios intermedios y sorpresa', async () => {
    givenMock.loyaltyPrograms([]);
    const { user } = renderApp(['/loyalty']);

    await user.click(await screen.findByRole('button', { name: 'Crear tarjeta' }));
    await user.type(screen.getByLabelText('Premio'), 'Un desayuno');
    await user.clear(screen.getByLabelText('Sellos para el premio'));
    await user.type(screen.getByLabelText('Sellos para el premio'), '15');
    await user.click(screen.getByRole('button', { name: 'Agregar premio intermedio' }));
    await user.click(screen.getByRole('button', { name: 'Agregar premio intermedio' }));

    // Propone repartirlos: 5 y 10 de 15.
    const first = within(screen.getByRole('group', { name: 'Premio intermedio 1' }));
    const second = within(screen.getByRole('group', { name: 'Premio intermedio 2' }));
    expect(first.getByLabelText('Con cuántos sellos')).toHaveValue(5);
    expect(second.getByLabelText('Con cuántos sellos')).toHaveValue(10);
    await user.type(first.getByLabelText('Qué se lleva'), 'Un café');
    await user.type(second.getByLabelText('Qué se lleva'), 'Una torta');
    await user.click(second.getByLabelText('Premio sorpresa'));
    await user.click(screen.getByRole('button', { name: 'Crear tarjeta' }));

    expect(await screen.findByText(/Con 15 sellos: Un desayuno · 2 premios intermedios/)).toBeInTheDocument();
    expect(mockState.loyalty.programs[0]).toMatchObject({
      rewardHidden: false,
      milestones: [
        { stamps: 5, description: 'Un café', hidden: false },
        { stamps: 10, description: 'Una torta', hidden: true },
      ],
    });
  });

  it('con muchos clics seguidos conserva lo escrito, no repite sellos y frena en 10', async () => {
    renderApp([programPath]);
    const add = await screen.findByRole('button', { name: 'Agregar premio intermedio' });

    // Todos antes de que React vuelva a dibujar.
    act(() => {
      for (let click = 0; click < 15; click += 1) add.click();
    });

    const rewards = screen.getAllByLabelText<HTMLInputElement>('Qué se lleva');
    expect(rewards).toHaveLength(10);
    expect(rewards.slice(0, 2).map((input) => input.value)).toEqual(['Un café', 'Una torta']);
    const stamps = screen.getAllByLabelText<HTMLInputElement>('Con cuántos sellos').map((input) => input.value);
    expect(new Set(stamps).size).toBe(10);
    expect(add).toBeDisabled();
  });

  it('no deja un intermedio después del final ni dos en el mismo sello', async () => {
    const { user } = renderApp([programPath]);

    const first = within(await screen.findByRole('group', { name: 'Premio intermedio 1' }));
    const second = within(screen.getByRole('group', { name: 'Premio intermedio 2' }));
    const retype = async (input: HTMLElement, value: string) => {
      await user.clear(input);
      await user.type(input, value);
    };
    await retype(first.getByLabelText('Con cuántos sellos'), '15');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Tiene que pedir menos sellos que el premio final.')).toBeInTheDocument();

    await retype(first.getByLabelText('Con cuántos sellos'), '10');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await second.findByText('Ya hay otro premio con esos sellos.')).toBeInTheDocument();
    expect(mockState.loyalty.programs[0]?.milestones).toEqual(PROGRAM.milestones);
  });

  it('edita conservando el id, y quita un intermedio', async () => {
    const { user } = renderApp([programPath]);

    const first = within(await screen.findByRole('group', { name: 'Premio intermedio 1' }));
    await user.click(first.getByLabelText('Premio sorpresa'));
    await user.click(screen.getByRole('button', { name: 'Quitar el premio intermedio 2' }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Guardamos los cambios.')).toBeInTheDocument();
    expect(mockState.loyalty.programs[0]?.milestones).toEqual([
      { id: 'cafe', stamps: 5, description: 'Un café', hidden: true },
    ]);
  });
});

describe('la caja con varios premios', () => {
  const openAna = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.type(await screen.findByLabelText('Buscar cliente'), 'ana');
    await user.click(await screen.findByRole('button', { name: /Ana/ }));
  };

  it('avisa el premio intermedio, lo canjea sin gastar sellos y lo deshace', async () => {
    givenMock.loyaltyMembers([{ ...ANA, stamps: 4 }]);
    const { user } = renderApp(['/loyalty/register']);

    await openAna(user);
    await user.click(await screen.findByRole('button', { name: 'Sumar sello' }));
    expect(await screen.findByText('¡Llegó a 5 sellos! Ya puede canjear: Un café.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Canjear premio' }));
    expect(await screen.findByText('Premio canjeado: Un café.')).toBeInTheDocument();
    expect(mockState.loyalty.members[0]).toMatchObject({ stamps: 5, totalRedemptions: 1 });
    expect(screen.getByRole('button', { name: 'Canjear premio' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    await screen.findByText('Listo, lo deshicimos.');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Canjear premio' })).toBeEnabled();
    });
  });

  it('con varios sin canjear, van en orden y el final último', async () => {
    givenMock.loyaltyMembers([{ ...ANA, stamps: 15 }]);
    const { user } = renderApp(['/loyalty/register']);

    await openAna(user);
    // En la caja se ve cuál es, aunque sea sorpresa para el cliente.
    expect(await screen.findByText('¡Tiene un premio! Una torta')).toBeInTheDocument();
    expect(screen.getByText('Se canjean de a uno, en este orden.')).toBeInTheDocument();

    for (const reward of ['Un café', 'Una torta', 'Un desayuno']) {
      await user.click(screen.getByRole('button', { name: 'Canjear premio' }));
      expect(await screen.findByText(`Premio canjeado: ${reward}.`)).toBeInTheDocument();
    }
    expect(mockState.loyalty.members[0]).toMatchObject({ stamps: 0, totalRedemptions: 3, claimedMilestones: [] });
  });

  it('desde la lista de clientes también avisa el intermedio', async () => {
    givenMock.loyaltyMembers([{ ...ANA, stamps: 9 }]);
    const { user } = renderApp([programPath]);

    await user.click(await screen.findByRole('button', { name: 'Sumarle un sello a Ana' }));

    expect(await screen.findByText('Ana llegó a 10 sellos. Ya puede canjear: Una torta.')).toBeInTheDocument();
  });
});

describe('lo que ve el cliente', () => {
  it('en el alta ve los premios, con los sorpresa tapados', async () => {
    renderApp([`/f/${mockBusiness.slug}/${PROGRAM.slug}`]);

    expect(await screen.findByRole('heading', { name: 'Con 15 sellos: una sorpresa' })).toBeInTheDocument();
    const rewards = within(screen.getByRole('list', { name: 'Premios de la tarjeta' })).getAllByRole('listitem');
    expect(rewards.map((item) => item.textContent)).toEqual([
      'Con 5 sellosUn café',
      'Con 10 sellosPremio sorpresa',
      'Con 15 sellosPremio sorpresa',
    ]);
  });

  it('en la tarjeta se revela al alcanzarlo, y dice cuánto falta para el próximo', async () => {
    givenMock.loyaltyMembers([{ ...ANA, stamps: 10, claimedMilestones: ['cafe'] }]);
    renderApp([`/card#token=${ANA.cardToken}`]);

    expect(await screen.findByText('¡Tenés un premio! Pedilo en la caja: Una torta.')).toBeInTheDocument();
    expect(screen.getByText('Te faltan 5 sellos para: una sorpresa')).toBeInTheDocument();
    const rewards = within(screen.getByRole('list', { name: 'Premios de la tarjeta' })).getAllByRole('listitem');
    expect(rewards.map((item) => item.textContent)).toEqual([
      'Con 5 sellosUn caféCanjeado',
      'Con 10 sellosUna tortaListo para canjear',
      'Con 15 sellosPremio sorpresa',
    ]);
    expect(screen.queryByText(/desayuno/i)).not.toBeInTheDocument();
  });

  it('con un solo premio la tarjeta queda como siempre, sin lista', async () => {
    givenMock.loyaltyPrograms([{ ...mockLoyaltyProgram, rewardHidden: true }]);
    renderApp([`/card#token=${ANA.cardToken}`]);

    expect(await screen.findByText('Te faltan 2 sellos para: una sorpresa')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Premios de la tarjeta' })).not.toBeInTheDocument();
  });
});
