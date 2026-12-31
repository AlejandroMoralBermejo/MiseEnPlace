import { and, asc, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { nextDueDate, type TaskRepeat } from '../../lib/tasks';
import type { Db } from '../db/client';
import { tasks, users } from '../db/schema';
import { AppError } from '../errors';

export interface TaskInput {
  title: string;
  assignee_id: string | null;
  due_date: string | null;
  repeat: TaskRepeat;
}

function toTask(row: typeof tasks.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    assignee_id: row.assigneeId,
    due_date: row.dueDate,
    repeat: row.repeat,
    done_at: row.doneAt?.toISOString() ?? null,
    done_on: row.doneOn,
    done_by: row.doneBy,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString(),
  };
}

const byId = (tenantId: string, id: string) => and(eq(tasks.tenantId, tenantId), eq(tasks.id, id));

/** The foreign key alone would accept a user of another tenant. */
async function assertAssignee(db: Db, tenantId: string, id: string | null | undefined) {
  if (!id) return;
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.id, id)));
  if (!user) throw new AppError(400, 'INVALID_ASSIGNEE', 'Persona no válida');
}

/** Everything pending, plus what was finished on the caller's `today`. */
export async function listTasks(db: Db, tenantId: string, today: string) {
  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.tenantId, tenantId), or(isNull(tasks.doneOn), eq(tasks.doneOn, today))))
    .orderBy(asc(tasks.dueDate), asc(tasks.createdAt), asc(tasks.id));
  return rows.map(toTask);
}

/** Null when the task does not exist or nobody has it. */
export async function getAssigneeId(db: Db, tenantId: string, id: string): Promise<string | null> {
  const [row] = await db.select({ assigneeId: tasks.assigneeId }).from(tasks).where(byId(tenantId, id));
  return row?.assigneeId ?? null;
}

/** Across every tenant, for the daily summary: pending tasks with an assignee, due `today` or before. */
export async function listDueAssigned(db: Db, today: string) {
  const rows = await db
    .select()
    .from(tasks)
    .where(and(isNull(tasks.doneOn), isNotNull(tasks.assigneeId), lte(tasks.dueDate, today)))
    .orderBy(asc(tasks.dueDate), asc(tasks.createdAt), asc(tasks.id));
  return rows.map((row) => ({ tenantId: row.tenantId, task: toTask(row) }));
}

export async function createTask(db: Db, tenantId: string, userId: string, input: TaskInput) {
  await assertAssignee(db, tenantId, input.assignee_id);
  const [row] = await db
    .insert(tasks)
    .values({
      tenantId,
      title: input.title,
      assigneeId: input.assignee_id,
      dueDate: input.due_date,
      repeat: input.repeat,
      createdBy: userId,
    })
    .returning();
  return toTask(row);
}

/** Null when the task does not exist in this tenant. */
export async function updateTask(db: Db, tenantId: string, id: string, patch: Partial<TaskInput>) {
  await assertAssignee(db, tenantId, patch.assignee_id);
  const [row] = await db
    .update(tasks)
    .set({
      title: patch.title,
      assigneeId: patch.assignee_id,
      dueDate: patch.due_date,
      repeat: patch.repeat,
      // An assignee chosen by hand survives un-ticking.
      claimed: patch.assignee_id === undefined ? undefined : false,
    })
    .where(byId(tenantId, id))
    .returning();
  return row ? toTask(row) : null;
}

/**
 * Ticks a task for `userId`, who also keeps it if it had no assignee. A repeating task gets its next
 * occurrence in the same transaction, with the assignee it had before being ticked. Ticking twice is a no-op.
 */
export async function completeTask(db: Db, tenantId: string, userId: string, id: string, today: string) {
  return db.transaction(async (tx) => {
    // The lock stops two people ticking at once from creating two occurrences.
    const [task] = await tx.select().from(tasks).where(byId(tenantId, id)).for('update');
    if (!task) return null;
    if (task.doneAt) return toTask(task);

    let nextTaskId = task.nextTaskId;
    if (task.repeat !== 'none' && nextTaskId === null) {
      const [next] = await tx
        .insert(tasks)
        .values({
          tenantId,
          title: task.title,
          assigneeId: task.assigneeId,
          dueDate: nextDueDate(task.dueDate, task.repeat, today),
          repeat: task.repeat,
          createdBy: task.createdBy,
        })
        .returning({ id: tasks.id });
      nextTaskId = next.id;
    }

    const [row] = await tx
      .update(tasks)
      .set({
        doneAt: new Date(),
        doneOn: today,
        doneBy: userId,
        assigneeId: task.assigneeId ?? userId,
        claimed: task.assigneeId === null,
        nextTaskId,
      })
      .where(byId(tenantId, id))
      .returning();
    return toTask(row);
  });
}

/**
 * Reverts a tick, including the claim it made. The generated occurrence is removed while it is still pending;
 * once finished it stays, and ticking this task again does not create another one.
 */
export async function uncompleteTask(db: Db, tenantId: string, id: string) {
  return db.transaction(async (tx) => {
    const [task] = await tx.select().from(tasks).where(byId(tenantId, id)).for('update');
    if (!task) return null;
    if (!task.doneAt) return toTask(task);

    if (task.nextTaskId) {
      // Its foreign key clears `nextTaskId` on this task.
      await tx.delete(tasks).where(and(byId(tenantId, task.nextTaskId), isNull(tasks.doneAt)));
    }

    const [row] = await tx
      .update(tasks)
      .set({
        doneAt: null,
        doneOn: null,
        doneBy: null,
        assigneeId: task.claimed ? null : task.assigneeId,
        claimed: false,
      })
      .where(byId(tenantId, id))
      .returning();
    return toTask(row);
  });
}

export async function deleteTask(db: Db, tenantId: string, id: string): Promise<boolean> {
  const rows = await db.delete(tasks).where(byId(tenantId, id)).returning({ id: tasks.id });
  return rows.length > 0;
}
