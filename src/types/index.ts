export interface Member {
  id: string;
  full_name: string;
  created_at: string;
}

export interface MealType {
  id: number;
  name: string;
}

export interface Meal {
  id: string;
  name: string;
  ingredients: string[];
  preparation: string | null;
  date: string;
  meal_type_id: number;
  responsible_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: number;
  ingredient_name: string;
  quantity: number;
  unit: string;
  /** Running low at or below this quantity. Null means no warning. */
  min_quantity: number | null;
  updated_at: string;
}

export interface ShoppingItem {
  id: number;
  ingredient_name: string;
  quantity: number;
  unit: string;
  /** Null means no store. */
  store_id: number | null;
  notes: string;
  purchased: boolean;
  date: string | null;
  /** Upload id of its photo. */
  photo_id: string | null;
  created_at: string;
}

/** A photo being edited in a form: the stored one, or a picked one still to be uploaded. */
export interface PhotoDraft {
  photo_id: string | null;
  photo: Blob | null;
}

export interface ShoppingFormData extends PhotoDraft {
  ingredient_name: string;
  quantity: number;
  unit: string;
  store_id: number | null;
  notes: string;
}

export interface MealFormData {
  name: string;
  ingredients: string[];
  preparation: string;
  date: string;
  meal_type_id: number;
  responsible_id: string;
}

export interface InventoryFormData {
  ingredient_name: string;
  quantity: number;
  unit: string;
}

export interface Store {
  id: number;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  /** Null means anyone. */
  assignee_id: string | null;
  due_date: string | null;
  repeat: 'none' | 'daily' | 'weekly' | 'monthly';
  done_at: string | null;
  /** The day it was ticked, as seen by whoever ticked it. */
  done_on: string | null;
  done_by: string | null;
  created_by: string | null;
  created_at: string;
}

/** A wish as anyone may see it: nothing about who is giving it. */
export interface Wish {
  id: string;
  kind: 'wanted' | 'avoid';
  name: string;
  description: string;
  /** Approximate, in euros. */
  price: number | null;
  url: string | null;
  photo_id: string | null;
  created_at: string;
}

/** A wish inside an occasion, seen by someone who is not its owner. */
export interface PickableWish extends Wish {
  taken: boolean;
  /** True when the one asking is who is giving it. */
  mine: boolean;
}

export interface GiftOccasion {
  id: string;
  name: string;
  kind: 'general' | 'birthday' | 'secret_santa';
  date: string | null;
  honoree_id: string | null;
  can_manage: boolean;
  /** It is the caller's own birthday: nothing inside is sent. */
  surprise: boolean;
  /** Secret santa only. */
  drawn: boolean;
  participant_ids: string[];
  /** Secret santa: who the caller gives to. */
  recipient_id: string | null;
  /** How many gifts the caller picked in this occasion. */
  my_picks: number;
}

export interface GiftOccasionDetail extends GiftOccasion {
  /** Who the caller can give to here. Never includes the caller. */
  people: { id: string; wishes: number; taken: number; my_picks: string[] }[];
}

export interface GiftOverview {
  mine: { wanted: number; avoid: number };
  /** The other members of the house. */
  members: { id: string; wishes: number }[];
  occasions: GiftOccasion[];
}

export interface MemberWishes {
  member_id: string;
  wanted: Wish[];
  avoid: Wish[];
}

export interface OccasionWishes {
  occasion: GiftOccasion;
  member_id: string;
  wanted: PickableWish[];
  avoid: Wish[];
}
