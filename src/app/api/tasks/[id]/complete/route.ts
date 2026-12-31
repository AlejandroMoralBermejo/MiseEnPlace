import { notFound } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { taskCompleteSchema } from '@/server/http/schemas';
import { completeTask, uncompleteTask } from '@/server/repos/tasks';

export const dynamic = 'force-dynamic';

export const POST = authRoute<typeof taskCompleteSchema, { id: string }>(
  { id: 'uuid', body: taskCompleteSchema },
  async ({ db, user, params, body }) => {
    const task = await completeTask(db, user.tenant_id, user.id, params.id, body.today);
    if (!task) throw notFound();
    return json(task);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  const task = await uncompleteTask(db, user.tenant_id, params.id);
  if (!task) throw notFound();
  return json(task);
});
