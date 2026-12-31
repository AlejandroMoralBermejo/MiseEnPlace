import { mealTypeColor } from '@/lib/meals';

export function MealChip({ typeId, name }: { typeId: number; name: string }) {
  return (
    <span className={`max-w-full flex-none truncate rounded-xl px-2 py-0.5 text-xs font-semibold text-ink ${mealTypeColor(typeId)}`}>
      {name}
    </span>
  );
}
