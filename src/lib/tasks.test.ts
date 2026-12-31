import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import {
  addDays,
  dayLabel,
  dueForToday,
  endOfWeek,
  nextDueDate,
  pendingTasks,
  sectionOf,
  sectionTasks,
  taskMeta,
  UNASSIGNED_NOTE,
} from './tasks';

// Thursday; its week runs from Monday the 9th to Sunday the 15th.
const today = '2026-03-12';

const task = (patch: Partial<Task> = {}): Task => ({
  id: 'id',
  title: 'Sacar la basura',
  assignee_id: 'me',
  due_date: today,
  repeat: 'none',
  done_at: null,
  done_on: null,
  done_by: null,
  created_by: 'me',
  created_at: '2026-03-01T10:00:00.000Z',
  ...patch,
});

describe('date arithmetic', () => {
  it('adds days across months, years and the spring clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('closes a Monday-first week on Sunday', () => {
    expect(endOfWeek('2026-03-09')).toBe('2026-03-15');
    expect(endOfWeek('2026-03-15')).toBe('2026-03-15');
    expect(endOfWeek('2026-03-16')).toBe('2026-03-22');
    expect(endOfWeek('2026-12-31')).toBe('2027-01-03');
  });
});

describe('next occurrence', () => {
  it('advances from a due date that is not overdue', () => {
    expect(nextDueDate(today, 'daily', today)).toBe('2026-03-13');
    expect(nextDueDate('2026-03-14', 'weekly', today)).toBe('2026-03-21');
    expect(nextDueDate('2026-03-14', 'monthly', today)).toBe('2026-04-14');
  });

  it('advances from today when the task was overdue or had no date', () => {
    expect(nextDueDate('2026-03-01', 'daily', today)).toBe('2026-03-13');
    expect(nextDueDate('2025-11-30', 'weekly', today)).toBe('2026-03-19');
    expect(nextDueDate(null, 'monthly', today)).toBe('2026-04-12');
  });

  it('clamps a month to its last day, in common and leap years', () => {
    expect(nextDueDate('2026-01-31', 'monthly', '2026-01-31')).toBe('2026-02-28');
    expect(nextDueDate('2028-01-31', 'monthly', '2028-01-01')).toBe('2028-02-29');
    expect(nextDueDate('2028-02-29', 'monthly', '2028-02-29')).toBe('2028-03-29');
    expect(nextDueDate('2026-03-31', 'monthly', today)).toBe('2026-04-30');
    expect(nextDueDate('2026-12-31', 'monthly', today)).toBe('2027-01-31');
  });
});

describe('sections', () => {
  it('places a task by its date, with the week ending on Sunday', () => {
    const at = (due_date: string | null) => sectionOf(task({ due_date }), today);
    expect(at('2026-03-11')).toBe('overdue');
    expect(at(today)).toBe('today');
    expect(at('2026-03-13')).toBe('week');
    expect(at('2026-03-15')).toBe('week');
    expect(at('2026-03-16')).toBe('later');
    expect(at(null)).toBe('undated');
  });

  it('leaves nothing for this week on a Sunday', () => {
    expect(sectionOf(task({ due_date: '2026-03-16' }), '2026-03-15')).toBe('later');
  });

  it('shows a finished task only on the day it was finished', () => {
    expect(sectionOf(task({ done_on: today }), today)).toBe('done');
    expect(sectionOf(task({ done_on: '2026-03-11' }), today)).toBeNull();
  });

  it('returns the non-empty sections in screen order, sorted', () => {
    const list = [
      task({ id: 'none', due_date: null }),
      task({ id: 'early', done_on: today, done_at: '2026-03-12T08:00:00.000Z' }),
      task({ id: 'late', done_on: today, done_at: '2026-03-12T09:00:00.000Z' }),
      task({ id: 'b', due_date: '2026-03-11' }),
      task({ id: 'a', due_date: '2026-03-02' }),
    ];
    expect(sectionTasks(list, today).map((s) => [s.title, s.tasks.map((t) => t.id)])).toEqual([
      ['Atrasadas', ['a', 'b']],
      ['Sin fecha', ['none']],
      ['Hechas hoy', ['late', 'early']],
    ]);
  });
});

describe('counts', () => {
  const list = [
    task({ id: 'today' }),
    task({ id: 'overdue', due_date: '2026-03-01' }),
    task({ id: 'tomorrow', due_date: '2026-03-13' }),
    task({ id: 'undated', due_date: null }),
    task({ id: 'done', done_on: today }),
    task({ id: 'theirs', assignee_id: 'other' }),
    task({ id: 'anyone', assignee_id: null }),
  ];

  it('counts every task that is not finished as pending', () => {
    expect(pendingTasks(list)).toHaveLength(6);
  });

  it('counts for today only my pending tasks that are overdue or due today', () => {
    expect(dueForToday(list, 'me', today).map((t) => t.id)).toEqual(['overdue', 'today']);
  });
});

describe('labels', () => {
  it('names a day relative to today', () => {
    expect(dayLabel(today, today)).toBe('Hoy');
    expect(dayLabel('2026-03-13', today)).toBe('Mañana');
    expect(dayLabel('2026-03-11', today)).toBe('Era ayer');
    expect(dayLabel('2026-03-14', today)).toBe('Sábado');
    expect(dayLabel('2026-03-16', today)).toBe('Lunes 16 de marzo');
    expect(dayLabel('2026-03-02', today)).toBe('Era el 2 de marzo');
    expect(dayLabel('2027-01-04', today)).toBe('Lunes 4 de enero de 2027');
  });

  it('joins the day, the repetition and the unassigned note', () => {
    expect(taskMeta(task({ repeat: 'daily' }), today)).toBe('Hoy · Se repite cada día');
    expect(taskMeta(task({ due_date: null, repeat: 'monthly' }), today)).toBe('Se repite cada mes');
    expect(taskMeta(task({ due_date: null, assignee_id: null }), today)).toBe(UNASSIGNED_NOTE);
    expect(taskMeta(task({ due_date: null }), today)).toBe('');
  });
});
