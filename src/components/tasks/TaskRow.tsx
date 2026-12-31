import { taskMeta } from '@/lib/tasks';
import type { Member, Task } from '@/types';
import { AssigneeBadge } from './AssigneeBadge';

function doneMeta(task: Task, members: Member[]): string {
  const time = task.done_at
    ? new Date(task.done_at).toLocaleTimeString('es-ES', { hour: 'numeric', minute: '2-digit' })
    : '';
  // Only named when someone else ticked it for its owner.
  const by = task.done_by !== task.assignee_id && members.find((member) => member.id === task.done_by)?.full_name;
  return `Hecha a las ${time}${by ? ` · por ${by}` : ''}`;
}

export function TaskRow({
  task,
  members,
  today,
  onToggle,
  onOpen,
}: {
  task: Task;
  members: Member[];
  today: string;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
}) {
  const done = task.done_on !== null;
  const overdue = !done && task.due_date !== null && task.due_date < today;
  const meta = done ? doneMeta(task, members) : taskMeta(task, today);
  return (
    <li className="flex min-h-12 items-center gap-1 border-b border-soft py-1 pl-1 pr-3 last:border-b-0">
      <label className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={done}
          onChange={() => onToggle(task)}
          aria-label={`Marcar ${task.title} como ${done ? 'pendiente' : 'hecha'}`}
          className="h-6 w-6 accent-primary"
        />
      </label>
      <button type="button" onClick={() => onOpen(task)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`break-words font-semibold leading-tight ${done ? 'text-muted line-through' : ''}`}>
            {task.title}
          </span>
          {meta && <span className={`break-words text-sm ${overdue ? 'text-danger' : 'text-muted'}`}>{meta}</span>}
        </span>
        <AssigneeBadge members={members} assigneeId={task.assignee_id} />
      </button>
    </li>
  );
}
