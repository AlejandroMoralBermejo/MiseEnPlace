import { authRoute, json, parse } from '@/server/http/route';
import { taskCreateSchema, taskListSchema } from '@/server/http/schemas';
import { notifyIfAssigned } from '@/server/push/assigned';
import { createTask, listTasks } from '@/server/repos/tasks';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ request, db, user }) => {
  const { today } = parse(taskListSchema, Object.fromEntries(new URL(request.url).searchParams));
  return json(await listTasks(db, user.tenant_id, today));
});

export const POST = authRoute({ body: taskCreateSchema }, async ({ db, user, body }) => {
  const task = await createTask(db, user.tenant_id, user.id, body);
  // Not awaited: a slow or failing push service must not hold up the request.
  void notifyIfAssigned(db, user, null, task);
  return json(task, 201);
});
