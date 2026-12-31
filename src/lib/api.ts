import type { SessionUser } from '@/server/auth/types';
import type { House, HouseMember } from '@/lib/house';
import { type InventoryItem, type Meal, type MealType, type Member, type ShoppingItem, type Store } from '@/types';
import type { Task } from '@/types';
import type { GiftOccasion, GiftOccasionDetail, GiftOverview, MemberWishes, OccasionWishes, Wish } from '@/types';

const NETWORK_ERROR = 'No se pudo conectar con el servidor. Revisa tu conexión.';
const RESPONSE_ERROR = 'El servidor no respondió correctamente. Inténtalo de nuevo.';

export class ApiError extends Error {
  // Status 0 means the request never got an answer.
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : RESPONSE_ERROR);

export type MealInput = Pick<Meal, 'name' | 'ingredients' | 'preparation' | 'date' | 'meal_type_id' | 'responsible_id'>;
export type InventoryInput = Pick<InventoryItem, 'ingredient_name' | 'quantity' | 'unit'> &
  Partial<Pick<InventoryItem, 'min_quantity'>>;
export type ShoppingInput = Pick<ShoppingItem, 'ingredient_name' | 'quantity' | 'unit' | 'store_id' | 'notes' | 'date'> &
  Partial<Pick<ShoppingItem, 'photo_id'>>;
export type ShoppingPatch = Partial<
  Pick<ShoppingItem, 'ingredient_name' | 'quantity' | 'unit' | 'store_id' | 'notes' | 'purchased' | 'photo_id'>
>;

export type StoreInput = Pick<Store, 'name' | 'color'>;
export type TaskInput = Pick<Task, 'title' | 'assignee_id' | 'due_date' | 'repeat'>;
export type PushPreferences = { notify_assigned: boolean; notify_daily: boolean };
export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };
export type HouseMemberInput = { full_name: string; email: string; password: string };

export function buildUrl(path: string, params: Record<string, string | boolean> = {}): string {
  const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)])).toString();
  return query ? `${path}?${query}` : path;
}

interface RequestOptions {
  body?: unknown;
  params?: Record<string, string | boolean>;
  // Off for the login call, where 401 means wrong credentials and not a lost session.
  redirectOn401?: boolean;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { body, params, redirectOn401 = true }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      // An image goes as it is; everything else as JSON.
      ...(body instanceof Blob
        ? { headers: { 'Content-Type': body.type }, body }
        : body !== undefined && {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }

  // A full page load on purpose: it drops whatever the dead session left on screen.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (response.status === 401 && redirectOn401) window.location.assign('/login');
  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw new ApiError(response.status, typeof data?.error === 'string' ? data.error : RESPONSE_ERROR);
  }
  if (data === undefined) throw new ApiError(response.status, RESPONSE_ERROR);
  return data as T;
}

const gift = (path: string) => `/api/gifts${path}`;
const giftId = encodeURIComponent;

export type WishInput = Pick<Wish, 'kind' | 'name' | 'description' | 'price' | 'url' | 'photo_id'>;
export interface OccasionInput {
  name: string;
  kind: GiftOccasion['kind'];
  date: string | null;
  honoree_id?: string | null;
  participant_ids?: string[];
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ user: SessionUser }>('POST', '/api/auth/login', { body: { email, password }, redirectOn401: false }),
    logout: () => request<void>('POST', '/api/auth/logout'),
    me: () => request<{ user: SessionUser }>('GET', '/api/auth/me'),
  },
  account: {
    update: (full_name: string) => request<{ user: SessionUser }>('PATCH', '/api/account', { body: { full_name } }),
    changePassword: (current_password: string, new_password: string) =>
      request<void>('POST', '/api/account/password', { body: { current_password, new_password } }),
  },
  uploads: {
    create: (image: Blob) => request<{ id: string }>('POST', '/api/uploads', { body: image }),
    // Only for an upload that ended up attached to nothing.
    discard: (id: string) => request<void>('DELETE', `/api/uploads/${encodeURIComponent(id)}`),
  },
  members: {
    list: () => request<Member[]>('GET', '/api/members'),
  },
  house: {
    get: () => request<House>('GET', '/api/house'),
    rename: (name: string) => request<void>('PATCH', '/api/house', { body: { name } }),
    addMember: (member: HouseMemberInput) => request<HouseMember>('POST', '/api/house/members', { body: member }),
    setMemberPassword: (id: string, password: string) =>
      request<void>('POST', `/api/house/members/${encodeURIComponent(id)}/password`, { body: { password } }),
    removeMember: (id: string) => request<void>('DELETE', `/api/house/members/${encodeURIComponent(id)}`),
  },
  mealTypes: {
    list: () => request<MealType[]>('GET', '/api/meal-types'),
  },
  meals: {
    list: (from: string, to: string) => request<Meal[]>('GET', '/api/meals', { params: { from, to } }),
    create: (meal: MealInput) => request<Meal>('POST', '/api/meals', { body: meal }),
    update: (id: string, meal: MealInput) => request<Meal>('PATCH', `/api/meals/${encodeURIComponent(id)}`, { body: meal }),
    remove: (id: string) => request<void>('DELETE', `/api/meals/${encodeURIComponent(id)}`),
  },
  inventory: {
    list: () => request<InventoryItem[]>('GET', '/api/inventory'),
    create: (item: InventoryInput) => request<InventoryItem>('POST', '/api/inventory', { body: item }),
    update: (id: number, item: InventoryInput) => request<InventoryItem>('PATCH', `/api/inventory/${id}`, { body: item }),
    remove: (id: number) => request<void>('DELETE', `/api/inventory/${id}`),
  },
  shopping: {
    list: (purchased?: boolean) =>
      request<ShoppingItem[]>('GET', '/api/shopping', { params: purchased === undefined ? {} : { purchased } }),
    add: (items: ShoppingInput[]) => request<ShoppingItem[]>('POST', '/api/shopping', { body: { items } }),
    update: (id: number, patch: ShoppingPatch) => request<ShoppingItem>('PATCH', `/api/shopping/${id}`, { body: patch }),
    remove: (id: number) => request<void>('DELETE', `/api/shopping/${id}`),
    clearPurchased: () => request<{ deleted: number }>('DELETE', '/api/shopping', { params: { purchased: true } }),
    // Moves every purchased item into the inventory in one server-side transaction.
    purchase: () => request<{ count: number }>('POST', '/api/shopping/purchase'),
    bulk: (action: 'purchase' | 'delete', ids: number[]) =>
      request<{ count: number }>('POST', '/api/shopping/bulk', { body: { action, ids } }),
  },
  tasks: {
    list: (today: string) => request<Task[]>('GET', '/api/tasks', { params: { today } }),
    create: (task: TaskInput) => request<Task>('POST', '/api/tasks', { body: task }),
    update: (id: string, patch: Partial<TaskInput>) =>
      request<Task>('PATCH', `/api/tasks/${encodeURIComponent(id)}`, { body: patch }),
    remove: (id: string) => request<void>('DELETE', `/api/tasks/${encodeURIComponent(id)}`),
    complete: (id: string, today: string) =>
      request<Task>('POST', `/api/tasks/${encodeURIComponent(id)}/complete`, { body: { today } }),
    uncomplete: (id: string) => request<Task>('DELETE', `/api/tasks/${encodeURIComponent(id)}/complete`),
  },
  stores: {
    list: () => request<Store[]>('GET', '/api/stores'),
    create: (store: StoreInput) => request<Store>('POST', '/api/stores', { body: store }),
    update: (id: number, patch: Partial<StoreInput>) => request<Store>('PATCH', `/api/stores/${id}`, { body: patch }),
    remove: (id: number) => request<void>('DELETE', `/api/stores/${id}`),
  },
  // The endpoint goes in the body, never in the URL: URLs end up in access logs.
  push: {
    config: () => request<{ public_key: string }>('GET', '/api/push'),
    status: (endpoint: string) =>
      request<{ subscription: PushPreferences | null }>('POST', '/api/push/status', { body: { endpoint } }),
    subscribe: (subscription: PushSubscriptionInput) =>
      request<PushPreferences>('PUT', '/api/push/subscription', { body: subscription }),
    setPreferences: (endpoint: string, patch: Partial<PushPreferences>) =>
      request<PushPreferences>('PATCH', '/api/push/subscription', { body: { endpoint, ...patch } }),
    // Part of signing out, which must not be derailed by a session that is already gone.
    unsubscribe: (endpoint: string) =>
      request<void>('DELETE', '/api/push/subscription', { body: { endpoint }, redirectOn401: false }),
    test: () => request<{ sent: number }>('POST', '/api/push/test'),
  },
  gifts: {
    overview: () => request<GiftOverview>('GET', gift('')),
    myWishes: () => request<Wish[]>('GET', gift('/wishes')),
    createWish: (wish: WishInput) => request<Wish>('POST', gift('/wishes'), { body: wish }),
    updateWish: (id: string, patch: Partial<Omit<WishInput, 'kind'>>) =>
      request<Wish>('PATCH', gift(`/wishes/${giftId(id)}`), { body: patch }),
    removeWish: (id: string) => request<void>('DELETE', gift(`/wishes/${giftId(id)}`)),
    memberWishes: (memberId: string) => request<MemberWishes>('GET', gift(`/members/${giftId(memberId)}`)),
    occasion: (id: string) => request<GiftOccasionDetail>('GET', gift(`/occasions/${giftId(id)}`)),
    createOccasion: (occasion: OccasionInput) => request<GiftOccasion>('POST', gift('/occasions'), { body: occasion }),
    updateOccasion: (id: string, patch: Partial<Pick<OccasionInput, 'name' | 'date' | 'participant_ids'>>) =>
      request<GiftOccasion>('PATCH', gift(`/occasions/${giftId(id)}`), { body: patch }),
    removeOccasion: (id: string) => request<void>('DELETE', gift(`/occasions/${giftId(id)}`)),
    occasionWishes: (id: string, memberId: string) =>
      request<OccasionWishes>('GET', gift(`/occasions/${giftId(id)}/members/${giftId(memberId)}`)),
    draw: (id: string, redo = false) =>
      request<GiftOccasion>('POST', gift(`/occasions/${giftId(id)}/draw`), { body: { redo } }),
    resetDraw: (id: string) => request<GiftOccasion>('DELETE', gift(`/occasions/${giftId(id)}/draw`)),
    pick: (occasionId: string, wishId: string) =>
      request<void>('POST', gift(`/occasions/${giftId(occasionId)}/picks`), { body: { wish_id: wishId } }),
    unpick: (wishId: string) => request<void>('DELETE', gift(`/wishes/${giftId(wishId)}/pick`)),
  },
};
