import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { taskPatchSchema } from '@/server/http/schemas';
import { notifyIfAssigned } from '@/server/push/assigned';
import { deleteTask, getAssigneeId, updateTask } from '@/server/repos/tasks';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof taskPatchSchema, { id: string }>(
  { id: 'uuid', body: taskPatchSchema },
  async ({ db, user, params, body }) => {
    // Only a change of assignee notifies, so the previous one is read only then.
    const previous = body.assignee_id ? await getAssigneeId(db, user.tenant_id, params.id) : null;
    const task = await updateTask(db, user.tenant_id, params.id, body);
    if (!task) throw notFound();
    // Not awaited: a slow or failing push service must not hold up the request.
    if (body.assignee_id) void notifyIfAssigned(db, user, previous, task);
    return json(task);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await deleteTask(db, user.tenant_id, params.id))) throw notFound();
  return noContent();
});
