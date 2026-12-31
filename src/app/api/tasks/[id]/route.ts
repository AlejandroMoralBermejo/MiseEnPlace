import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { taskPatchSchema } from '@/server/http/schemas';
import { deleteTask, updateTask } from '@/server/repos/tasks';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof taskPatchSchema, { id: string }>(
  { id: 'uuid', body: taskPatchSchema },
  async ({ db, user, params, body }) => {
    const task = await updateTask(db, user.tenant_id, params.id, body);
    if (!task) throw notFound();
    return json(task);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await deleteTask(db, user.tenant_id, params.id))) throw notFound();
  return noContent();
});
