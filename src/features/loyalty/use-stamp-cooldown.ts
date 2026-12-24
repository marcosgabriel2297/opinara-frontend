import { useEffect, useState } from 'react';

export interface StampCooldown {
  until: number;
  remainingMs: number;
}

/**
 * Cuánto falta para poder sumar otro sello, o `null` si ya se puede. Corre cada segundo mientras
 * falta y se apaga sola al llegar: ahí el botón se vuelve a habilitar. El backend sigue siendo el
 * que decide: si el reloj del dispositivo está adelantado, responde `LOYALTY_STAMP_COOLDOWN`.
 */
export function useStampCooldown(nextStampAt: string | null): StampCooldown | null {
  const until = nextStampAt === null ? null : Date.parse(nextStampAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null || Number.isNaN(until)) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= until) window.clearInterval(timer);
    };
    // El primer tick enseguida: `now` puede venir de hace rato si la tarjeta estuvo abierta sin espera.
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [until]);

  if (until === null || Number.isNaN(until) || until <= now) return null;
  return { until, remainingMs: until - now };
}

const timeFormat = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' });

/** La hora desde la que se puede sumar el próximo sello. */
export function formatStampTime(time: number): string {
  return timeFormat.format(time);
}
