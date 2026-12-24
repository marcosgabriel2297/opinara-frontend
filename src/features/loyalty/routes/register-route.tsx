import {
  ArrowLeftIcon,
  ClockIcon,
  GiftIcon,
  MessageCircleIcon,
  MinusIcon,
  PlusIcon,
  ScanLineIcon,
  StampIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { paths } from '@/app/paths';
import { ErrorState } from '@/components/error-state';
import { FullPageLoader } from '@/components/full-page-loader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { hasFeature } from '@/features/businesses/api/schemas';
import { useCurrentBusiness } from '@/features/businesses/use-business';
import { errorMessage, plural, t } from '@/i18n';
import { isApiError } from '@/lib/http';
import { useDebouncedValue } from '@/lib/use-debounced-value';

import { type LoyaltyActionResult, type LoyaltyMember, type LoyaltyProgram, type LoyaltyReward } from '../api/schemas';
import { LoyaltyUpsell } from '../components/loyalty-upsell';
import { QrScanner } from '../components/qr-scanner';
import { StampDots } from '../components/stamp-dots';
import { formatMemberCode, memberCodeFromQr } from '../member-code';
import { rewardStamps } from '../program-rewards';
import { useCardLink, useMemberByCode, useMembers, usePrograms, useRegisterActions } from '../queries';
import { whatsAppUrl } from '../whatsapp';
import { readRegisterProgram, writeRegisterProgram } from '../register-storage';
import { formatStampTime, useStampCooldown, type StampCooldown } from '../use-stamp-cooldown';

/**
 * La caja: pensada para usarse muchas veces por día, con una mano y apurado. Pantalla completa,
 * botones grandes y el resultado de cada acción bien visible, con "Deshacer" por si fue un error.
 *
 * La sucursal se elige una vez por dispositivo: la tarjeta de un cliente vale solo en la suya. Abrir
 * la caja desde el detalle de una sucursal la cambia a esa.
 */
export default function RegisterRoute() {
  const business = useCurrentBusiness();
  const included = hasFeature(business, 'LOYALTY');
  const programsQuery = usePrograms(business.urn, included);
  // Desde el detalle de una sucursal se llega con `?program=`: esa pasa a ser la caja de este
  // dispositivo, y el parámetro se saca para que recargar no la vuelva a forzar.
  const [params, setParams] = useSearchParams();
  const requested = params.get('program');
  const [programUrn, setProgramUrn] = useState<string | null>(() => requested ?? readRegisterProgram(business.urn));

  useEffect(() => {
    if (requested === null) return;
    writeRegisterProgram(business.urn, requested);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('program');
        return next;
      },
      { replace: true },
    );
  }, [requested, business.urn, setParams]);

  const choose = (urn: string | null) => {
    setProgramUrn(urn);
    writeRegisterProgram(business.urn, urn);
  };

  if (!included) {
    return (
      <RegisterShell>
        <LoyaltyUpsell />
      </RegisterShell>
    );
  }
  if (programsQuery.isPending) return <FullPageLoader />;
  if (programsQuery.isError) {
    return (
      <RegisterShell>
        <ErrorState error={programsQuery.error} onRetry={() => void programsQuery.refetch()} />
      </RegisterShell>
    );
  }

  // Si la guardada ya no existe (la borraron, o el dispositivo cambió de negocio), se vuelve a elegir.
  // Con una sola sucursal con tarjeta no hay nada que preguntar.
  const programs = programsQuery.data;
  const program =
    programs.find((candidate) => candidate.urn === programUrn) ?? (programs.length === 1 ? programs[0] : undefined);

  if (program === undefined) {
    return (
      <RegisterShell>
        <ChooseProgram programs={programs} onChoose={choose} />
      </RegisterShell>
    );
  }

  return (
    <RegisterShell
      header={
        <div className="flex items-center justify-between gap-3">
          <h1 className="truncate text-lg font-semibold">
            {t.loyalty.register.at.replace('{location}', program.location.title)}
          </h1>
          {programs.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                choose(null);
              }}
            >
              {t.loyalty.register.change}
            </Button>
          )}
        </div>
      }
    >
      <Register key={program.urn} program={program} />
    </RegisterShell>
  );
}

function RegisterShell({ header, children }: { header?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-xl content-start gap-5 px-4 pt-4 pb-10">
      <Link
        to={paths.loyalty}
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t.loyalty.register.exit}
      </Link>
      {header}
      {children}
    </main>
  );
}

function ChooseProgram({ programs, onChoose }: { programs: LoyaltyProgram[]; onChoose: (urn: string) => void }) {
  if (programs.length === 0) {
    return (
      <Alert>
        <AlertDescription>{t.loyalty.register.noPrograms}</AlertDescription>
      </Alert>
    );
  }

  return (
    <section className="grid gap-3" aria-labelledby="choose-title">
      <div className="grid gap-1">
        <h1 id="choose-title" className="text-xl font-semibold">
          {t.loyalty.register.chooseLocation}
        </h1>
        <p className="text-muted-foreground text-sm">{t.loyalty.register.chooseHint}</p>
      </div>
      <div className="grid gap-2">
        {programs.map((program) => (
          <Button
            key={program.urn}
            variant="outline"
            size="lg"
            className="h-14 justify-start text-base"
            onClick={() => {
              onChoose(program.urn);
            }}
          >
            {program.location.title}
          </Button>
        ))}
      </div>
    </section>
  );
}

/** Buscar o escanear, y lo que se hace con la tarjeta elegida. */
function Register({ program }: { program: LoyaltyProgram }) {
  const business = useCurrentBusiness();
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [memberCode, setMemberCode] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const debounced = useDebouncedValue(search.trim());
  // Celular, nombre o código de la tarjeta: el backend busca de todas las formas.
  const membersQuery = useMembers(business.urn, debounced === '' ? null : program.urn, {
    search: debounced,
    limit: 8,
  });

  const select = (code: string) => {
    setMemberCode(code);
    setScanning(false);
    setScanNotice(null);
  };

  const next = () => {
    setMemberCode(null);
    setSearch('');
    window.requestAnimationFrame(() => searchRef.current?.focus());
  };

  if (memberCode !== null) {
    return <MemberPanel program={program} memberCode={memberCode} onDone={next} />;
  }

  return (
    <div className="grid gap-5">
      {scanning ? (
        <QrScanner
          onResult={(content) => {
            const code = memberCodeFromQr(content);
            if (code === null) setScanNotice(t.loyalty.register.notACard);
            else select(code);
          }}
          onClose={() => {
            setScanning(false);
          }}
        />
      ) : (
        <Button
          size="lg"
          className="h-16 text-lg"
          onClick={() => {
            setScanNotice(null);
            setScanning(true);
          }}
        >
          <ScanLineIcon aria-hidden className="size-6" />
          {t.loyalty.register.scan}
        </Button>
      )}
      {scanNotice !== null && (
        <p role="status" className="text-destructive text-center text-sm">
          {scanNotice}
        </p>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="register-search">{t.loyalty.register.searchLabel}</Label>
        <Input
          id="register-search"
          ref={searchRef}
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder={t.loyalty.register.searchPlaceholder}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          className="h-12 text-base"
        />
        <p className="text-muted-foreground text-xs">{t.loyalty.register.searchHint}</p>
      </div>

      {debounced !== '' && (
        <div aria-live="polite">
          {membersQuery.isFetching && membersQuery.data === undefined && <Spinner label={t.common.loading} />}
          {membersQuery.data?.items.length === 0 && (
            <p className="text-muted-foreground text-sm">
              {t.loyalty.register.noResults.replace('{search}', debounced)}
            </p>
          )}
          {membersQuery.data !== undefined && membersQuery.data.items.length > 0 && (
            <ul className="grid gap-2">
              {membersQuery.data.items.map((member) => (
                <li key={member.urn}>
                  <button
                    type="button"
                    onClick={() => {
                      select(member.memberCode);
                    }}
                    className="bg-card hover:bg-accent flex min-h-14 w-full items-center justify-between gap-3 rounded-md border px-4 py-2 text-left"
                  >
                    <span className="grid min-w-0">
                      <span className="truncate font-medium">{member.name}</span>
                      <span className="text-muted-foreground text-sm tabular-nums">{member.phone}</span>
                    </span>
                    <StampDots stamps={member.stamps} total={member.stampsRequired} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

type LastAction =
  | { kind: 'stamp' | 'remove'; result: LoyaltyActionResult }
  /** `reward`: el que se entregó. Después de canjearlo ya no es el próximo. */
  | { kind: 'redeem'; result: LoyaltyActionResult; reward: string }
  | { kind: 'undone' };

/**
 * La tarjeta elegida: sumar, canjear, deshacer, o el link nuevo si perdió el suyo. Un ADMIN
 * además puede sacar sellos mal puestos cuando ya no se puede deshacer.
 */
function MemberPanel({
  program,
  memberCode,
  onDone,
}: {
  program: LoyaltyProgram;
  memberCode: string;
  onDone: () => void;
}) {
  const business = useCurrentBusiness();
  const memberQuery = useMemberByCode(business.urn, memberCode);
  const actions = useRegisterActions(business.urn);
  const [last, setLast] = useState<LastAction | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const canUndo = useUndoWindow(last);
  const lastResultMember = last !== null && last.kind !== 'undone' ? last.result.member : null;
  const cooldown = useStampCooldown((lastResultMember ?? memberQuery.data)?.nextStampAt ?? null);
  // Solo ADMIN, a pedido del negocio: ni el OWNER.
  const canCorrect = business.role === 'ADMIN';

  if (memberQuery.isPending) return <Spinner label={t.common.loading} />;
  if (memberQuery.isError) {
    return (
      <div className="grid gap-4">
        <Alert
          variant={isApiError(memberQuery.error) && memberQuery.error.statusCode === 404 ? 'warning' : 'destructive'}
        >
          <AlertDescription>{errorMessage(memberQuery.error)}</AlertDescription>
        </Alert>
        <Button size="lg" variant="outline" onClick={onDone}>
          {t.loyalty.register.next}
        </Button>
      </div>
    );
  }

  const detail = memberQuery.data;
  const otherLocation = detail.program.urn !== program.urn;
  // Lo último que respondió el backend manda: la consulta se refresca un instante después.
  const member: LoyaltyMember = last !== null && last.kind !== 'undone' ? last.result.member : detail;
  // De a uno y en orden: el final va último, para que no se pierda un intermedio sin canjear.
  const available = member.rewards.filter((reward) => reward.status === 'AVAILABLE');
  const toRedeem = available[0];
  const paused = program.status !== 'ACTIVE' || !program.location.isActive;
  const busy =
    actions.stamp.isPending || actions.redeem.isPending || actions.removeStamps.isPending || actions.undo.isPending;

  const stamp = async () => {
    setActionError(null);
    try {
      const result = await actions.stamp.mutateAsync({ programUrn: program.urn, memberCode: detail.memberCode });
      setLast({ kind: 'stamp', result });
    } catch (error) {
      setActionError(error);
    }
  };

  const redeem = async ({ milestoneId, description }: LoyaltyReward) => {
    setActionError(null);
    try {
      const result = await actions.redeem.mutateAsync({
        programUrn: program.urn,
        memberCode: detail.memberCode,
        milestoneId,
      });
      setLast({ kind: 'redeem', result, reward: description });
    } catch (error) {
      setActionError(error);
    }
  };

  const removeStamps = async (stamps: number) => {
    setActionError(null);
    try {
      const result = await actions.removeStamps.mutateAsync({
        programUrn: program.urn,
        memberCode: detail.memberCode,
        stamps,
      });
      setLast({ kind: 'remove', result });
    } catch (error) {
      setActionError(error);
    }
  };

  const undo = async () => {
    if (last === null || last.kind === 'undone') return;
    setActionError(null);
    try {
      await actions.undo.mutateAsync(last.result.event.urn);
      setLast({ kind: 'undone' });
    } catch (error) {
      setActionError(error);
    }
  };

  return (
    <div className="grid gap-5">
      <Card>
        <CardContent className="grid gap-4">
          <div className="grid gap-0.5">
            <p className="text-2xl font-semibold">{member.name}</p>
            <p className="text-muted-foreground text-sm tabular-nums">
              {member.phone} · {formatMemberCode(member.memberCode)}
            </p>
          </div>
          <StampDots
            stamps={member.stamps}
            total={member.stampsRequired}
            size="lg"
            rewardAt={rewardStamps(member.rewards)}
          />
          <p className="text-lg font-medium tabular-nums">
            {t.loyalty.register.progress
              .replace('{count}', String(member.stamps))
              .replace('{total}', String(member.stampsRequired))}
          </p>
          {!otherLocation &&
            available.map((reward) => (
              <p
                key={reward.stamps}
                className="bg-brand-soft text-brand-strong flex items-center gap-2 rounded-md px-3 py-2 font-semibold"
              >
                <GiftIcon aria-hidden className="size-5 shrink-0" />
                {t.loyalty.register.rewardAvailable} {reward.description}
              </p>
            ))}
          {!otherLocation && available.length > 1 && (
            <p className="text-muted-foreground text-sm">{t.loyalty.register.redeemInOrder}</p>
          )}
        </CardContent>
      </Card>

      {otherLocation ? (
        <Alert variant="warning">
          <AlertTitle>
            {t.loyalty.register.otherLocation.replace('{location}', detail.program.locationTitle)}
          </AlertTitle>
          <AlertDescription>{t.loyalty.register.otherLocationBody}</AlertDescription>
        </Alert>
      ) : paused ? (
        <Alert variant="warning">
          <AlertDescription>{t.loyalty.register.paused}</AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Button
              size="lg"
              className="h-16 text-lg"
              disabled={busy || cooldown !== null}
              aria-describedby={cooldown !== null ? 'next-stamp' : undefined}
              onClick={() => void stamp()}
            >
              <StampIcon aria-hidden className="size-6" />
              {t.loyalty.register.addStamp}
            </Button>
            {cooldown !== null && <NextStamp id="next-stamp" cooldown={cooldown} />}
          </div>
          <Button
            size="lg"
            variant={toRedeem !== undefined ? 'default' : 'outline'}
            className="h-16 text-lg"
            disabled={busy || toRedeem === undefined}
            onClick={() => {
              if (toRedeem !== undefined) void redeem(toRedeem);
            }}
          >
            <GiftIcon aria-hidden className="size-6" />
            {t.loyalty.register.redeem}
          </Button>
        </div>
      )}

      <div aria-live="polite" className="grid gap-3">
        {last !== null && <LastActionNotice last={last} />}
        {canUndo && (
          <Button variant="outline" disabled={busy} onClick={() => void undo()}>
            {t.loyalty.register.undo}
          </Button>
        )}
        {actionError !== null && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(actionError)}</AlertDescription>
          </Alert>
        )}
      </div>

      {canCorrect && !otherLocation && member.stamps > 0 && (
        <RemoveStamps
          // Al cambiar el saldo se cierra: así no queda pedida una cantidad que ya no tiene.
          key={member.stamps}
          stamps={member.stamps}
          busy={busy}
          onConfirm={(count) => void removeStamps(count)}
        />
      )}

      <Button size="lg" variant={last === null ? 'outline' : 'default'} className="h-14" onClick={onDone}>
        {t.loyalty.register.next}
      </Button>

      {!otherLocation && <SendCard member={detail} />}
    </div>
  );
}

function LastActionNotice({ last }: { last: LastAction }) {
  if (last.kind === 'undone') {
    return <p className="text-center font-medium">{t.loyalty.register.undone}</p>;
  }

  const { member, rewardReached, reachedReward } = last.result;
  if (last.kind === 'remove') {
    return (
      <p className="bg-muted rounded-lg px-4 py-3 text-center text-lg font-semibold">
        {plural(last.result.event.amount, t.loyalty.register.stampsRemoved)}.{' '}
        {t.loyalty.register.stampsRemovedBalance
          .replace('{count}', String(member.stamps))
          .replace('{total}', String(member.stampsRequired))}
      </p>
    );
  }
  const text =
    last.kind === 'redeem'
      ? t.loyalty.register.redeemed.replace('{reward}', last.reward)
      : reachedReward !== null
        ? (rewardReached ? t.loyalty.register.rewardReached : t.loyalty.register.milestoneReached)
            .replace('{count}', String(member.stamps))
            .replace('{reward}', reachedReward.description)
        : t.loyalty.register.stamped
            .replace('{count}', String(member.stamps))
            .replace('{total}', String(member.stampsRequired));

  return (
    <p
      className={
        reachedReward !== null || last.kind === 'redeem'
          ? 'bg-primary text-primary-foreground rounded-lg px-4 py-4 text-center text-xl font-semibold'
          : 'bg-brand-soft text-brand-strong rounded-lg px-4 py-3 text-center text-lg font-semibold'
      }
    >
      {text}
    </p>
  );
}

/**
 * Corrección solo para ADMIN: sacar sellos puestos por error, cuando ya pasó el "Deshacer". Va
 * plegada y pide la cantidad antes de confirmar, para que no se toque sin querer en la caja.
 */
function RemoveStamps({
  stamps,
  busy,
  onConfirm,
}: {
  stamps: number;
  busy: boolean;
  onConfirm: (count: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const r = t.loyalty.register;

  if (!open) {
    return (
      <Button
        variant="ghost"
        className="justify-self-center"
        disabled={busy}
        onClick={() => {
          setOpen(true);
        }}
      >
        <MinusIcon aria-hidden />
        {r.removeStamps}
      </Button>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="grid gap-1">
          <p id="remove-stamps-title" className="font-medium">
            {r.removeStampsTitle}
          </p>
          <p className="text-muted-foreground text-sm">{r.removeStampsHint}</p>
        </div>
        <div role="group" aria-labelledby="remove-stamps-title" className="flex items-center justify-center gap-4">
          <Button
            variant="outline"
            size="icon"
            aria-label={r.removeStampsLess}
            disabled={count <= 1}
            onClick={() => {
              setCount((current) => current - 1);
            }}
          >
            <MinusIcon aria-hidden />
          </Button>
          <output aria-live="polite" className="min-w-8 text-center text-2xl font-semibold tabular-nums">
            {count}
          </output>
          <Button
            variant="outline"
            size="icon"
            aria-label={r.removeStampsMore}
            disabled={count >= stamps}
            onClick={() => {
              setCount((current) => current + 1);
            }}
          >
            <PlusIcon aria-hidden />
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
            }}
          >
            {r.removeStampsCancel}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              onConfirm(count);
            }}
          >
            {plural(count, r.removeStampsConfirm)}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** "Faltan 9:42" (o "1:05:00" si el tiempo mínimo es de horas). */
function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${String(minutes)}:${seconds}`;
}

/**
 * Cuándo se vuelve a poder sellar. La hora es lo que se lee (y lo que anuncia un lector de
 * pantalla); la cuenta regresiva va aparte y sin `aria-live`, para no anunciar cada segundo.
 */
function NextStamp({ id, cooldown }: { id: string; cooldown: StampCooldown }) {
  const r = t.loyalty.register;
  return (
    <p id={id} className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
      <ClockIcon aria-hidden className="size-4" />
      <span>{r.nextStampAt.replace('{time}', formatStampTime(cooldown.until))}</span>
      <span aria-hidden className="tabular-nums">
        · {r.nextStampIn.replace('{remaining}', formatRemaining(cooldown.remainingMs))}
      </span>
    </p>
  );
}

/** "Deshacer" se ve mientras el backend lo permite (`undoableUntil`) y se esconde solo al vencer. */
function useUndoWindow(last: LastAction | null): boolean {
  const until =
    last !== null && last.kind !== 'undone' && last.result.event.urn !== ''
      ? Date.parse(last.result.event.undoableUntil)
      : null;
  const [expired, setExpired] = useState<number | null>(null);

  useEffect(() => {
    if (until === null) return;
    const timer = window.setTimeout(
      () => {
        setExpired(until);
      },
      Math.max(0, until - Date.now()),
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [until]);

  // Si ya venció al llegar, el timer de 0 ms lo esconde en el próximo ciclo.
  return until !== null && expired !== until;
}

/**
 * Mandarle la tarjeta al cliente: por WhatsApp, desde el WhatsApp del local (en el celular o en
 * WhatsApp Web), o como QR para que lo escanee. Es el link actual: no se cambia, así no se rompe la
 * tarjeta que el cliente ya tenga guardada.
 */
function SendCard({ member }: { member: Pick<LoyaltyMember, 'memberCode' | 'name' | 'phone'> }) {
  const business = useCurrentBusiness();
  const linkQuery = useCardLink(business.urn, member.memberCode, true);
  const [showQr, setShowQr] = useState(false);
  const r = t.loyalty.register;

  if (linkQuery.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorMessage(linkQuery.error)}</AlertDescription>
      </Alert>
    );
  }

  const link = linkQuery.data;
  const message =
    link === undefined
      ? ''
      : r.whatsAppMessage
          .replace('{name}', member.name.split(' ')[0] ?? member.name)
          .replace('{business}', business.name)
          .replace('{url}', link.cardUrl);

  return (
    <div className="grid gap-2 border-t pt-4">
      {link === undefined ? (
        <Button variant="outline" disabled>
          <MessageCircleIcon aria-hidden />
          {r.sendWhatsApp}
        </Button>
      ) : (
        <Button asChild variant="outline">
          <a href={whatsAppUrl(member.phone, message)} target="_blank" rel="noopener noreferrer">
            <MessageCircleIcon aria-hidden />
            {r.sendWhatsApp}
          </a>
        </Button>
      )}
      <p className="text-muted-foreground text-center text-xs">{r.sendWhatsAppHint}</p>

      {showQr && link !== undefined ? (
        <Card>
          <CardContent className="grid justify-items-center gap-3 text-center">
            <img
              src={link.pngDataUrl}
              alt={r.cardLinkAlt.replace('{name}', member.name)}
              width={512}
              height={512}
              className="w-56 [image-rendering:pixelated]"
            />
            <p className="text-muted-foreground text-sm">{r.cardLinkHint}</p>
          </CardContent>
        </Card>
      ) : (
        <Button
          variant="ghost"
          disabled={link === undefined}
          onClick={() => {
            setShowQr(true);
          }}
        >
          {r.cardLink}
        </Button>
      )}
    </div>
  );
}
