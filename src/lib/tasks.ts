// Pure chore logic. Dates are "YYYY-MM-DD" keys and the arithmetic runs in UTC, so no time zone can shift a day.
import type { Task } from '../types';
import { DAY_NAMES_FULL, MONTH_NAMES } from './dates';

export const TASK_REPEATS = ['none', 'daily', 'weekly', 'monthly'] as const;
export type TaskRepeat = (typeof TASK_REPEATS)[number];

export const REPEAT_OPTIONS: Record<TaskRepeat, string> = {
  none: 'No',
  daily: 'Cada día',
  weekly: 'Cada semana',
  monthly: 'Cada mes',
};

export const UNASSIGNED_NOTE = 'Sin asignar · Quien la marque se la queda';

const DAY_MS = 86_400_000;
const toTime = (key: string) => Date.parse(`${key}T00:00:00Z`);
const toKey = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (key: string, days: number): string => toKey(new Date(toTime(key) + days * DAY_MS));

/** The Sunday that closes the week of `key`: weeks start on Monday. */
export const endOfWeek = (key: string): string => addDays(key, 6 - ((new Date(toTime(key)).getUTCDay() + 6) % 7));

// Clamps to the target month's last day: Jan 31 goes to Feb 28 or 29, never to March.
function addMonth(key: string): string {
  const date = new Date(toTime(key));
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return toKey(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay))));
}

/** Counts from the due date, or from today when the task had none or was overdue. */
export function nextDueDate(due: string | null, repeat: Exclude<TaskRepeat, 'none'>, today: string): string {
  const base = due !== null && due >= today ? due : today;
  if (repeat === 'monthly') return addMonth(base);
  return addDays(base, repeat === 'daily' ? 1 : 7);
}

export type TaskSectionId = 'overdue' | 'today' | 'week' | 'later' | 'undated' | 'done';

const SECTION_TITLES: Record<TaskSectionId, string> = {
  overdue: 'Atrasadas',
  today: 'Hoy',
  week: 'Esta semana',
  later: 'Más adelante',
  undated: 'Sin fecha',
  done: 'Hechas hoy',
};

/** Null for a task finished on another day, which no screen shows. */
export function sectionOf(task: Pick<Task, 'due_date' | 'done_on'>, today: string): TaskSectionId | null {
  if (task.done_on !== null) return task.done_on === today ? 'done' : null;
  if (task.due_date === null) return 'undated';
  if (task.due_date < today) return 'overdue';
  if (task.due_date === today) return 'today';
  return task.due_date <= endOfWeek(today) ? 'week' : 'later';
}

const byDue = (a: Task, b: Task) =>
  (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.created_at.localeCompare(b.created_at);

/** Non-empty sections in screen order. The finished ones show the latest first. */
export function sectionTasks(tasks: Task[], today: string) {
  return (Object.keys(SECTION_TITLES) as TaskSectionId[]).flatMap((id) => {
    const inSection = tasks.filter((task) => sectionOf(task, today) === id);
    inSection.sort(id === 'done' ? (a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '') : byDue);
    return inSection.length > 0 ? [{ id, title: SECTION_TITLES[id], tasks: inSection }] : [];
  });
}

export const pendingTasks = (tasks: Task[]) => tasks.filter((task) => task.done_on === null);

/** Pending tasks of one person that are overdue or due today, the oldest first. */
export const dueForToday = (tasks: Task[], userId: string, today: string) =>
  pendingTasks(tasks)
    .filter((task) => task.assignee_id === userId && task.due_date !== null && task.due_date <= today)
    .sort(byDue);

export function dayLabel(due: string, today: string): string {
  if (due === today) return 'Hoy';
  if (due === addDays(today, 1)) return 'Mañana';
  if (due === addDays(today, -1)) return 'Era ayer';

  const date = new Date(toTime(due));
  const weekday = DAY_NAMES_FULL[date.getUTCDay()];
  if (due > today && due <= endOfWeek(today)) return weekday;

  const year = date.getUTCFullYear();
  const day = `${date.getUTCDate()} de ${MONTH_NAMES[date.getUTCMonth()].toLowerCase()}`;
  const suffix = String(year) === today.slice(0, 4) ? '' : ` de ${year}`;
  return due < today ? `Era el ${day}${suffix}` : `${weekday} ${day}${suffix}`;
}

/** The line under a pending task. */
export function taskMeta(task: Pick<Task, 'due_date' | 'repeat' | 'assignee_id'>, today: string): string {
  return [
    task.due_date && dayLabel(task.due_date, today),
    task.repeat !== 'none' && `Se repite ${REPEAT_OPTIONS[task.repeat].toLowerCase()}`,
    task.assignee_id === null && UNASSIGNED_NOTE,
  ]
    .filter(Boolean)
    .join(' · ');
}
