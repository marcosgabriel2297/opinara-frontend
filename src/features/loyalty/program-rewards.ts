import { plural, t } from '@/i18n';

import { type ClientLoyaltyReward, type LoyaltyProgram } from './api/schemas';

/** "Con 15 sellos: Un desayuno · 2 premios intermedios", para el panel. */
export function rewardSummary(program: LoyaltyProgram): string {
  const line = t.loyalty.rewardLine
    .replace('{count}', String(program.stampsRequired))
    .replace('{reward}', program.rewardDescription);
  return program.milestones.length === 0
    ? line
    : `${line} · ${plural(program.milestones.length, t.loyalty.milestonesCount)}`;
}

/** El próximo premio de un cliente con esos sellos, como lo lee él: si es sorpresa, sin decir cuál es. */
export function nextClientReward(program: LoyaltyProgram, stamps: number): { stamps: number; description: string } {
  const reward = program.milestones.find((milestone) => milestone.stamps > stamps) ?? {
    stamps: program.stampsRequired,
    description: program.rewardDescription,
    hidden: program.rewardHidden,
  };
  return { stamps: reward.stamps, description: reward.hidden ? t.loyalty.hiddenReward : reward.description };
}

/** En qué sellos hay premio, para marcarlos en la tarjeta. Con uno solo, al final, no hace falta. */
export const rewardStamps = (rewards: Pick<ClientLoyaltyReward, 'stamps'>[]): number[] =>
  rewards.length > 1 ? rewards.map((reward) => reward.stamps) : [];
