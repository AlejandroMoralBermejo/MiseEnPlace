import type { Task } from '../../types';
import type { SessionUser } from '../auth/types';
import type { Db } from '../db/client';
import { listSubscriptions } from '../repos/push';
import { deliver, logPushError } from './deliver';
import { assignedMessage, shouldNotifyAssigned } from './messages';
import { webPushSender, type PushSender } from './sender';

const TTL_SECONDS = 12 * 60 * 60;

/** Call after the task is saved. Never rejects. */
export async function notifyIfAssigned(
  db: Db,
  actor: SessionUser,
  previousAssigneeId: string | null,
  task: Task,
  send: PushSender | null = webPushSender(),
): Promise<void> {
  if (!send || !task.assignee_id || !shouldNotifyAssigned(actor.id, previousAssigneeId, task)) return;
  try {
    const subscriptions = await listSubscriptions(db, actor.tenant_id, task.assignee_id, 'assigned');
    const message = assignedMessage(actor.full_name || actor.email.split('@')[0], task);
    await deliver(db, subscriptions, message, TTL_SECONDS, send);
  } catch (error) {
    logPushError('Assignment notification', error);
  }
}
