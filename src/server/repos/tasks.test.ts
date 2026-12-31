import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '../../lib/tasks';
import { users } from '../db/schema';
import { taskCompleteSchema, taskCreateSchema, taskListSchema, taskPatchSchema } from '../http/schemas';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { completeTask, createTask, deleteTask, listTasks, uncompleteTask, updateTask, type TaskInput } from './tasks';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let a: { tenantId: string; userId: string };
let b: { tenantId: string; userId: string };

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  a = await createTenantWithUser(ctx.db, 'A');
  b = await createTenantWithUser(ctx.db, 'B');
});

const today = '2026-03-12';
const input = (patch: Partial<TaskInput> = {}): TaskInput => ({
  title: 'Sacar la basura',
  assignee_id: null,
  due_date: today,
  repeat: 'none',
  ...patch,
});
const create = (patch: Partial<TaskInput> = {}) => createTask(ctx.db, a.tenantId, a.userId, input(patch));
const complete = (id: string) => completeTask(ctx.db, a.tenantId, a.userId, id, today);
const list = (day = today) => listTasks(ctx.db, a.tenantId, day);
const invalidAssignee = { code: 'INVALID_ASSIGNEE', status: 400 };

async function addMember(tenantId: string) {
  const [user] = await ctx.db
    .insert(users)
    .values({ tenantId, email: `${crypto.randomUUID()}@example.test`, passwordHash: '!', fullName: 'Marta' })
    .returning();
  return user.id;
}

describe('tasks', () => {
  it('records the creator and lists what is pending plus what was finished that day', async () => {
    const task = await create();
    expect(task).toMatchObject({ created_by: a.userId, done_at: null, done_on: null });

    await complete(task.id);

    expect((await list()).map((t) => t.id)).toEqual([task.id]);
    expect(await list('2026-03-13')).toEqual([]);
  });

  it('keeps another tenant from listing, updating, ticking or deleting a task', async () => {
    const task = await create({ repeat: 'daily' });

    expect(await listTasks(ctx.db, b.tenantId, today)).toEqual([]);
    expect(await updateTask(ctx.db, b.tenantId, task.id, { title: 'Robada' })).toBeNull();
    expect(await completeTask(ctx.db, b.tenantId, b.userId, task.id, today)).toBeNull();
    expect(await deleteTask(ctx.db, b.tenantId, task.id)).toBe(false);
    expect(await list()).toEqual([task]);

    await complete(task.id);
    expect(await uncompleteTask(ctx.db, b.tenantId, task.id)).toBeNull();
    expect((await list())[0].done_on).toBe(today);
  });

  it('rejects an assignee of another tenant on create and on update', async () => {
    await expect(create({ assignee_id: b.userId })).rejects.toMatchObject(invalidAssignee);
    expect(await list()).toEqual([]);
    const task = await create({ assignee_id: a.userId });
    await expect(updateTask(ctx.db, a.tenantId, task.id, { assignee_id: b.userId })).rejects.toMatchObject(
      invalidAssignee
    );
  });

  it('changes only the fields named by a patch', async () => {
    const task = await create({ assignee_id: a.userId, repeat: 'weekly' });

    expect(await updateTask(ctx.db, a.tenantId, task.id, { due_date: null })).toEqual({ ...task, due_date: null });
  });

  it('leaves a task unassigned when its assignee is deleted', async () => {
    const member = await addMember(a.tenantId);
    await create({ assignee_id: member });

    await ctx.db.delete(users).where(eq(users.id, member));

    expect((await list())[0].assignee_id).toBeNull();
  });
});

describe('completing', () => {
  it('gives an unassigned task to whoever ticks it and returns it when un-ticked', async () => {
    const task = await create();

    expect(await complete(task.id)).toMatchObject({ assignee_id: a.userId, done_by: a.userId, done_on: today });
    expect(await uncompleteTask(ctx.db, a.tenantId, task.id)).toEqual(task);
  });

  it('does not take a task away from its assignee', async () => {
    const member = await addMember(a.tenantId);
    const task = await create({ assignee_id: member });

    expect(await complete(task.id)).toMatchObject({ assignee_id: member, done_by: a.userId });
    expect(await uncompleteTask(ctx.db, a.tenantId, task.id)).toEqual(task);
  });

  it('keeps an assignee chosen after the tick', async () => {
    const task = await create();
    await complete(task.id);
    await updateTask(ctx.db, a.tenantId, task.id, { assignee_id: a.userId });

    expect((await uncompleteTask(ctx.db, a.tenantId, task.id))?.assignee_id).toBe(a.userId);
  });

  it('creates one next occurrence with the original assignee, even when ticked twice', async () => {
    const task = await create({ repeat: 'weekly', due_date: '2026-03-14' });

    await Promise.all([complete(task.id), complete(task.id)]);

    const rows = await list();
    expect(rows).toHaveLength(2);
    expect(rows.find((t) => t.done_on === null)).toMatchObject({
      title: task.title,
      assignee_id: null,
      due_date: '2026-03-21',
      repeat: 'weekly',
      created_by: a.userId,
    });
  });

  it('counts the next occurrence of an overdue task from today', async () => {
    const task = await create({ repeat: 'daily', due_date: '2026-03-01' });
    await complete(task.id);

    expect((await list()).find((t) => t.done_on === null)?.due_date).toBe(addDays(today, 1));
  });

  it('removes the pending occurrence when un-ticked', async () => {
    const task = await create({ repeat: 'monthly' });
    await complete(task.id);

    await uncompleteTask(ctx.db, a.tenantId, task.id);
    expect(await list()).toEqual([task]);

    await complete(task.id);
    expect(await list()).toHaveLength(2);
  });

  it('keeps a finished occurrence when un-ticked and does not create it again', async () => {
    const task = await create({ repeat: 'daily' });
    await complete(task.id);
    const next = (await list()).find((t) => t.done_on === null)!;
    await complete(next.id);

    await uncompleteTask(ctx.db, a.tenantId, task.id);
    await complete(task.id);

    // The two finished ones and the occurrence that follows the second.
    expect(await list()).toHaveLength(3);
  });

  it('ends a repetition when the pending occurrence is deleted', async () => {
    const task = await create({ repeat: 'daily' });
    await complete(task.id);
    const next = (await list()).find((t) => t.done_on === null)!;

    expect(await deleteTask(ctx.db, a.tenantId, next.id)).toBe(true);
    expect((await list()).map((t) => t.id)).toEqual([task.id]);
  });
});

describe('validation', () => {
  const now = new Date().toISOString().slice(0, 10);

  it('requires a title and a known repetition', () => {
    expect(taskCreateSchema.safeParse(input()).success).toBe(true);
    expect(taskCreateSchema.safeParse(input({ title: '  ' })).success).toBe(false);
    expect(taskCreateSchema.safeParse({ ...input(), repeat: 'yearly' }).success).toBe(false);
    expect(taskCreateSchema.safeParse(input({ due_date: '2026-02-30' })).success).toBe(false);
    expect(taskPatchSchema.safeParse({}).success).toBe(false);
    expect(taskPatchSchema.parse({ due_date: null })).toEqual({ due_date: null });
  });

  it('accepts only a today close to the server clock', () => {
    for (const offset of [-1, 0, 1]) {
      expect(taskListSchema.safeParse({ today: addDays(now, offset) }).success).toBe(true);
    }
    expect(taskCompleteSchema.safeParse({ today: addDays(now, 5) }).success).toBe(false);
    expect(taskCompleteSchema.safeParse({ today: addDays(now, -5) }).success).toBe(false);
    expect(taskListSchema.safeParse({}).success).toBe(false);
  });
});
