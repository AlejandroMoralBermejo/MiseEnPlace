import type { Member } from '@/types';

const COLORS = ['bg-meal-3', 'bg-meal-4', 'bg-meal-2', 'bg-meal-5', 'bg-meal-1'];

/** Small initial with a colour per household member; "?" when the task is anyone's. */
export function AssigneeBadge({ members, assigneeId }: { members: Member[]; assigneeId: string | null }) {
  const index = members.findIndex((member) => member.id === assigneeId);
  const name = members[index]?.full_name.trim();
  return (
    <span
      className={`flex h-8 w-8 flex-none items-center justify-center rounded-full font-display text-[13px] font-bold ${
        name ? COLORS[index % COLORS.length] : 'bg-soft'
      }`}
    >
      <span aria-hidden="true">{name ? name.charAt(0).toUpperCase() : '?'}</span>
      <span className="sr-only">{name ? `Para ${name}` : 'Para cualquiera'}</span>
    </span>
  );
}
