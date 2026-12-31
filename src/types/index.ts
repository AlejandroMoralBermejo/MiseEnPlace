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
