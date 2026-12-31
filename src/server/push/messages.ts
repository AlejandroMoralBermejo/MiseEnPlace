import { DAY_NAMES_FULL, MONTH_NAMES } from '../../lib/dates';
import type { Task } from '../../types';
import type { PushPayload } from './sender';

const MAX_TITLE = 80;
const short = (text: string) => (text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1).trimEnd()}…` : text);

// Absolute on purpose: "mañana" would be wrong if the phone shows it a day late.
function dueLabel(due: string): string {
  const date = new Date(`${due}T00:00:00Z`);
  const weekday = DAY_NAMES_FULL[date.getUTCDay()].toLowerCase();
  return `para el ${weekday} ${date.getUTCDate()} de ${MONTH_NAMES[date.getUTCMonth()].toLowerCase()}`;
}

/** Whether saving a task tells its new assignee: only when someone else hands them a pending one. */
export function shouldNotifyAssigned(
  actorId: string,
  previousAssigneeId: string | null,
  task: Pick<Task, 'assignee_id' | 'done_on'>,
): boolean {
  const assignee = task.assignee_id;
  return assignee !== null && assignee !== actorId && assignee !== previousAssigneeId && task.done_on === null;
}

export function assignedMessage(actorName: string, task: Pick<Task, 'id' | 'title' | 'due_date'>): PushPayload {
  const due = task.due_date ? ` (${dueLabel(task.due_date)})` : '';
  return {
    title: 'Nueva tarea para ti',
    body: `${short(actorName)}: ${short(task.title)}${due}`,
    url: '/tasks',
    tag: `task-${task.id}`,
  };
}

/** `tasks` are one person's pending ones due `today` or before, oldest first. Null when there are none. */
export function dailyMessage(tasks: Pick<Task, 'title' | 'due_date'>[], today: string): PushPayload | null {
  if (tasks.length === 0) return null;
  const rest = tasks.length - 3;
  const overdue = tasks.filter((task) => task.due_date !== null && task.due_date < today).length;
  const titles = tasks.slice(0, 3).map((task) => short(task.title)).join(', ');
  const more = rest > 0 ? ` y ${rest} más` : '';
  const late = overdue > 0 ? `. ${overdue} ${overdue === 1 ? 'atrasada' : 'atrasadas'}` : '';
  return { title: 'Tus tareas de hoy', body: `${titles}${more}${late}`, url: '/tasks', tag: 'tasks-daily' };
}

export const testMessage: PushPayload = {
  title: 'Aviso de prueba',
  body: 'Los avisos funcionan en este dispositivo.',
  url: '/account/notifications',
  tag: 'test',
};
