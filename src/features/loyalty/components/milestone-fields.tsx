import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { t } from '@/i18n';
import { describedBy } from '@/lib/described-by';

import { MAX_MILESTONES, type RewardValues } from '../api/validation';

/** Dónde proponer el próximo premio: a la misma distancia que los anteriores, o el último lugar libre. */
function suggestStamps(total: number, used: number[]): number | null {
  if (!Number.isInteger(total)) return null;
  const free = Array.from({ length: Math.max(0, total - 1) }, (_, index) => index + 1).filter(
    (stamps) => !used.includes(stamps),
  );
  const last = Math.max(0, ...used.filter(Number.isFinite));
  const step = used[0] ?? Math.max(1, Math.round(total / 3));
  return free.find((stamps) => stamps === last + step) ?? free.at(-1) ?? null;
}

/** Los premios antes de completar la tarjeta: cuántos sellos, qué se lleva y si es sorpresa. */
export function MilestoneFields({ idPrefix }: { idPrefix: string }) {
  const {
    control,
    getValues,
    register,
    formState: { errors },
  } = useFormContext<RewardValues>();
  // `keyName`: el `id` de cada premio es del backend, no el de la lista de React Hook Form.
  const { fields, append, remove } = useFieldArray({ control, name: 'milestones', keyName: 'key' });
  const total = useWatch({ control, name: 'stampsRequired' });
  const milestones = useWatch({ control, name: 'milestones' });
  const suggested = suggestStamps(
    total,
    milestones.map((milestone) => milestone.stamps),
  );
  const f = t.loyalty.fields;

  // Con los valores del momento, no los del último render: varios clics seguidos no repiten sellos
  // ni pasan el máximo.
  const add = () => {
    const current = getValues('milestones');
    const stamps = suggestStamps(
      getValues('stampsRequired'),
      current.map((milestone) => milestone.stamps),
    );
    if (stamps === null || current.length >= MAX_MILESTONES) return;
    append({ stamps, description: '', hidden: false });
  };

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{f.milestones}</legend>
      <p className="text-muted-foreground text-xs">{f.milestonesHint}</p>

      {fields.map((field, index) => {
        const id = `${idPrefix}-milestone-${String(index)}`;
        const error = errors.milestones?.[index];
        // eslint-disable-next-line @typescript-eslint/restrict-template-expressions -- React Hook Form tipa la ruta con el número.
        const name = `milestones.${index}` as const;
        const title = f.milestoneTitle.replace('{number}', String(index + 1));
        return (
          <div key={field.key} role="group" aria-label={title} className="grid gap-3 rounded-md border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{title}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={f.milestoneRemove.replace('{number}', String(index + 1))}
                onClick={() => {
                  remove(index);
                }}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
            <Field id={`${id}-stamps`} label={f.milestoneStamps} error={error?.stamps?.message}>
              <Input
                id={`${id}-stamps`}
                type="number"
                inputMode="numeric"
                min={1}
                max={19}
                className="w-28"
                aria-invalid={error?.stamps !== undefined}
                aria-describedby={describedBy(`${id}-stamps`, { error: error?.stamps?.message })}
                {...register(`${name}.stamps`, { valueAsNumber: true })}
              />
            </Field>
            <Field id={`${id}-description`} label={f.milestoneReward} error={error?.description?.message}>
              <Input
                id={`${id}-description`}
                aria-invalid={error?.description !== undefined}
                aria-describedby={describedBy(`${id}-description`, { error: error?.description?.message })}
                {...register(`${name}.description`)}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox {...register(`${name}.hidden`)} />
              {f.hidden}
            </label>
          </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={suggested === null || fields.length >= MAX_MILESTONES}
        onClick={add}
      >
        <PlusIcon aria-hidden />
        {f.milestoneAdd}
      </Button>
    </fieldset>
  );
}
