import { MinusIcon, PlusIcon } from 'lucide-react';

import { useToast } from '@/components/toast-context';
import { Button } from '@/components/ui/button';
import { useCurrentBusiness } from '@/features/businesses/use-business';
import { t } from '@/i18n';

import { type LoyaltyActionResult, type LoyaltyMember, type LoyaltyProgram } from '../api/schemas';
import { useRegisterActions } from '../queries';
import { formatStampTime, useStampCooldown } from '../use-stamp-cooldown';

/** Más que un aviso común: es la única forma de corregir un toque de más sin ir a la caja. */
const UNDO_TOAST_MS = 10_000;

/**
 * Sumar o quitar un sello desde la lista de clientes, con las mismas reglas que la caja: el tiempo
 * mínimo entre sellos, nada de sumar con la tarjeta pausada, y quitar solo para ADMIN.
 */
export function MemberStampActions({
  program,
  member,
  onError,
}: {
  program: LoyaltyProgram;
  member: LoyaltyMember;
  /** `null` al empezar otra acción, para limpiar el error anterior. */
  onError: (error: unknown) => void;
}) {
  const business = useCurrentBusiness();
  const actions = useRegisterActions(business.urn);
  const toast = useToast();
  const cooldown = useStampCooldown(member.nextStampAt);
  const p = t.loyalty.program;

  // Solo ADMIN, a pedido del negocio: ni el OWNER.
  const canCorrect = business.role === 'ADMIN';
  const active = program.status === 'ACTIVE' && program.location.isActive;
  const busy = actions.stamp.isPending || actions.removeStamps.isPending || actions.undo.isPending;

  const undo = async (eventUrn: string) => {
    onError(null);
    try {
      await actions.undo.mutateAsync(eventUrn);
      toast.show({ message: t.loyalty.register.undone });
    } catch (error) {
      onError(error);
    }
  };

  const run = async (action: () => Promise<LoyaltyActionResult>, message: (result: LoyaltyActionResult) => string) => {
    onError(null);
    try {
      const result = await action();
      toast.show({
        message: message(result)
          .replace('{count}', String(result.member.stamps))
          .replace('{total}', String(result.member.stampsRequired))
          .replace('{reward}', result.reachedReward?.description ?? '')
          .replace('{name}', member.name),
        duration: UNDO_TOAST_MS,
        // Sin `urn` el backend no pudo guardar el historial: el cambio vale, pero no se deshace.
        ...(result.event.urn !== '' && {
          action: { label: t.common.undo, onClick: () => void undo(result.event.urn) },
        }),
      });
    } catch (error) {
      onError(error);
    }
  };

  const target = { programUrn: program.urn, memberCode: member.memberCode };
  const nextStamp =
    cooldown === null ? null : t.loyalty.register.nextStampAt.replace('{time}', formatStampTime(cooldown.until));
  const nextStampId = `next-stamp-${member.memberCode}`;

  if (!active && !canCorrect) return null;

  return (
    <div className="flex items-center gap-1.5">
      {canCorrect && (
        <Button
          variant="outline"
          size="icon"
          disabled={busy || member.stamps === 0}
          aria-label={p.removeStamp.replace('{name}', member.name)}
          onClick={() =>
            void run(
              () => actions.removeStamps.mutateAsync({ ...target, stamps: 1 }),
              () => p.stampRemoved,
            )
          }
        >
          <MinusIcon aria-hidden />
        </Button>
      )}
      {active && (
        // El `title` va afuera: un botón deshabilitado no recibe el puntero.
        <span title={nextStamp ?? undefined}>
          <Button
            variant="outline"
            size="icon"
            disabled={busy || cooldown !== null}
            aria-label={p.addStamp.replace('{name}', member.name)}
            aria-describedby={nextStamp !== null ? nextStampId : undefined}
            onClick={() =>
              void run(
                () => actions.stamp.mutateAsync(target),
                (result) =>
                  result.reachedReward === null
                    ? p.stampAdded
                    : result.rewardReached
                      ? p.stampCompleted
                      : p.stampReachedReward,
              )
            }
          >
            <PlusIcon aria-hidden />
          </Button>
          {nextStamp !== null && (
            <span id={nextStampId} className="sr-only">
              {nextStamp}
            </span>
          )}
        </span>
      )}
    </div>
  );
}
