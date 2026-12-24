import { CheckIcon, CircleQuestionMarkIcon, GiftIcon } from 'lucide-react';

import { plural, t } from '@/i18n';
import { cn } from '@/lib/utils';

import { type ClientLoyaltyReward } from '../api/schemas';

/** Los premios de la tarjeta, para el cliente. Los sorpresa que no alcanzó llegan sin su descripción. */
export function RewardsList({ rewards }: { rewards: ClientLoyaltyReward[] }) {
  const c = t.loyalty.card;

  return (
    <ol aria-label={c.rewardsLabel} className="grid w-full gap-2 text-left">
      {rewards.map((reward) => {
        const Icon = reward.status === 'CLAIMED' ? CheckIcon : reward.hidden ? CircleQuestionMarkIcon : GiftIcon;
        return (
          <li
            key={reward.stamps}
            className={cn(
              'flex items-center gap-3 rounded-lg border px-3 py-2',
              reward.status === 'AVAILABLE' && 'border-primary bg-brand-soft',
              reward.status === 'CLAIMED' && 'text-muted-foreground',
            )}
          >
            <Icon aria-hidden className="size-5 shrink-0" />
            <span className="grid min-w-0 flex-1">
              <span className="text-muted-foreground text-xs tabular-nums">{plural(reward.stamps, c.rewardAt)}</span>
              <span className="font-medium [overflow-wrap:anywhere]">
                {reward.hidden ? c.hiddenReward : reward.description}
              </span>
            </span>
            {reward.status !== 'PENDING' && (
              <span className="shrink-0 text-xs font-medium">{c.rewardStatus[reward.status]}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
