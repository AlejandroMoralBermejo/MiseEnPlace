'use client';

import { useEffect, useState, useCallback } from 'react';
import { ConfirmDialog, FormDialog, LoadingScreen } from '@/components/Dialog';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, PlusIcon, TrashIcon } from '@/components/Icons';
import { MealChip } from '@/components/MealChip';
import { PageFooter, TopBar } from '@/components/Shell';
import {
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  iconButtonClass,
  labelClass,
  pillClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from '@/components/ui';
import {
  MONTH_NAMES,
  formatDateKey,
  formatDayTitle,
  getMonthDays,
  getVisibleRange,
  getWeekDays,
  isSameDay,
  shiftMonth,
  type ViewMode,
} from '@/lib/dates';
import { api, errorMessage } from '@/lib/api';
import { addIngredients, buildChecklist, parseIngredients, toShoppingRows, type ChecklistItem } from '@/lib/ingredients';
import { mealCountLabel, mealTypeColor, memberName } from '@/lib/meals';
import { type Meal, type MealType, type Member } from '@/types';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { useNewShortcut } from '@/lib/useNewShortcut';

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const emptyForm = (date: string) => ({
  name: '',
  ingredients: [] as string[],
  preparation: '',
  date,
  meal_type_id: 1,
  responsible_id: '',
});

export default function CalendarPage() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [mealTypes, setMealTypes] = useState<MealType[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  // Also the selected day on mobile, so moving between weeks or months keeps a day in view.
  const [currentDate, setCurrentDate] = useState(new Date());
  const [showMealForm, setShowMealForm] = useState(false);
  const [mealToEdit, setMealToEdit] = useState<Meal | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{show: boolean; id: string | null; name: string}>({show: false, id: null, name: ''});
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[] | null>(null);
  const [checklistBusy, setChecklistBusy] = useState(false);
  const [checklistError, setChecklistError] = useState<string | null>(null);
  const [shoppingNotice, setShoppingNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const [formData, setFormData] = useState(emptyForm(''));
  // Typed in the ingredient field but not yet turned into a tag.
  const [ingredientDraft, setIngredientDraft] = useState('');

  const { start, end } = getVisibleRange(currentDate, viewMode);

  // The spinner only covers the first load: background refreshes must not blank the page.
  const loadData = useCallback(async () => {
    try {
      const [mealList, mealTypeList, memberList] = await Promise.all([
        api.meals.list(start, end),
        api.mealTypes.list(),
        api.members.list(),
      ]);
      setMeals(mealList);
      setMealTypes(mealTypeList);
      setMembers(memberList);
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudo cargar el calendario: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, [start, end]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    loadData();
  }, [loadData]);

  useAutoRefresh(loadData);

  const getAllMealsForDay = (date: Date): Meal[] => {
    const dateStr = formatDateKey(date);
    return meals.filter((meal) => meal.date === dateStr);
  };

  const getMealTypeName = (meal: Meal): string =>
    mealTypes.find((type) => type.id === meal.meal_type_id)?.name || '';

  const getResponsibleName = (meal: Meal): string => {
    const name = memberName(members, meal.responsible_id);
    return name ? `Cocina ${name}` : 'Sin asignar';
  };

  const toggleDayExpand = (dateKey: string) => {
    setExpandedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) {
        next.delete(dateKey);
      } else {
        next.add(dateKey);
      }
      return next;
    });
  };

  const openAddMeal = (date: Date) => {
    setMealToEdit(null);
    setFormData(emptyForm(formatDateKey(date)));
    setIngredientDraft('');
    setShowMealForm(true);
  };

  const openEditMeal = (meal: Meal) => {
    setMealToEdit(meal);
    setFormData({
      name: meal.name,
      ingredients: meal.ingredients || [],
      preparation: meal.preparation || '',
      date: meal.date,
      meal_type_id: meal.meal_type_id,
      responsible_id: meal.responsible_id || '',
    });
    setIngredientDraft('');
    setShowMealForm(true);
  };

  const closeMealForm = () => {
    setShowMealForm(false);
    setMealToEdit(null);
    setShoppingNotice(null);
  };

  useNewShortcut(() => openAddMeal(new Date()));

  const commitIngredientDraft = () => {
    setFormData({ ...formData, ingredients: addIngredients(formData.ingredients, ingredientDraft) });
    setIngredientDraft('');
  };

  const removeIngredient = (index: number) => {
    setFormData({ ...formData, ingredients: formData.ingredients.filter((_, i) => i !== index) });
  };

  const allIngredients = () => addIngredients(formData.ingredients, ingredientDraft);

  const openShoppingChecklist = async () => {
    setShoppingNotice(null);
    setChecklistError(null);
    try {
      const pendingItems = await api.shopping.list(false);
      const pending = pendingItems.map((item) => item.ingredient_name);
      setChecklist(buildChecklist(parseIngredients(allIngredients().join(',')), pending));
    } catch (fetchError) {
      // Shown next to the button: the page banner sits behind the full-screen form on a phone.
      setShoppingNotice({ text: `No se pudo leer la lista de la compra: ${errorMessage(fetchError)}`, isError: true });
    }
  };

  const toggleChecklistItem = (index: number) => {
    setChecklist((prev) =>
      prev && prev.map((item, i) => (i === index ? { ...item, checked: !item.checked } : item))
    );
  };

  const addChecklistToShopping = async () => {
    if (!checklist) return;
    const names = checklist.filter((item) => item.checked).map((item) => item.name);
    if (names.length === 0) {
      setChecklist(null);
      return;
    }
    setChecklistBusy(true);
    try {
      await api.shopping.add(toShoppingRows(names, formData.name, formatDateKey(new Date())));
    } catch (insertError) {
      // The checklist stays open on failure so the selection is not lost.
      setChecklistError(`No se pudo añadir a la compra: ${errorMessage(insertError)}`);
      return;
    } finally {
      setChecklistBusy(false);
    }
    setChecklist(null);
    setShoppingNotice({
      text: names.length === 1 ? '1 ingrediente añadido a la compra' : `${names.length} ingredientes añadidos a la compra`,
      isError: false,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ingredients = allIngredients();

    const meal = {
      name: formData.name,
      ingredients,
      preparation: formData.preparation || null,
      date: formData.date,
      meal_type_id: formData.meal_type_id,
      responsible_id: formData.responsible_id || null,
    };
    try {
      if (mealToEdit) {
        await api.meals.update(mealToEdit.id, meal);
      } else {
        await api.meals.create(meal);
      }
    } catch (saveError) {
      // The form stays open on failure so nothing the user typed is lost.
      setError(`No se pudo guardar la comida: ${errorMessage(saveError)}`);
      return;
    }

    setShowMealForm(false);
    setFormData(emptyForm(''));
    setIngredientDraft('');
    setMealToEdit(null);
    loadData();
  };

  const confirmDelete = async () => {
    if (!deleteConfirm.id) return;
    const idToDelete = deleteConfirm.id;
    setDeleteError(null);
    try {
      await api.meals.remove(idToDelete);
    } catch (error) {
      console.error('Error al eliminar comida:', error);
      setDeleteError(`No se pudo eliminar: ${errorMessage(error)}`);
      return;
    }
    setMeals((prev) => prev.filter((m) => m.id !== idToDelete));
    setDeleteConfirm({ show: false, id: null, name: '' });
    closeMealForm();
    loadData();
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const navigate = (direction: 1 | -1) => {
    if (viewMode === 'month') {
      setCurrentDate(shiftMonth(currentDate, direction));
      return;
    }
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 7 * direction);
    setCurrentDate(newDate);
  };

  const getMonthLabel = (): string => {
    return `${MONTH_NAMES[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  };

  const getWeekLabel = (): string => {
    const days = getWeekDays(currentDate);
    const first = days[0];
    const last = days[6];
    return `${first.getDate()} ${MONTH_SHORT[first.getMonth()]} – ${last.getDate()} ${MONTH_SHORT[last.getMonth()]}`;
  };

  if (loading) {
    return <LoadingScreen title="Calendario" label="Cargando calendario..." />;
  }

  const today = new Date();
  const selectedDayTitle = formatDayTitle(currentDate);
  const selectedDayMeals = getAllMealsForDay(currentDate);
  const unit = viewMode === 'week' ? 'Semana' : 'Mes';
  const periodLabel = viewMode === 'week' ? getWeekLabel() : getMonthLabel();
  const emptyDay = selectedDayMeals.length === 0 && !loadError;

  const periodNavigator = (
    <div className="flex items-center justify-between gap-1 lg:gap-2">
      <button type="button" onClick={() => navigate(-1)} aria-label={`${unit} anterior`} className={iconButtonClass}>
        <ChevronLeftIcon />
      </button>
      <p className="whitespace-nowrap font-bold">{periodLabel}</p>
      <button type="button" onClick={() => navigate(1)} aria-label={`${unit} siguiente`} className={iconButtonClass}>
        <ChevronRightIcon />
      </button>
    </div>
  );

  const todayButton = (
    <button type="button" onClick={goToToday} className="min-h-11 flex-none rounded-xl px-2 text-[15px] font-bold text-primary hover:bg-tint">
      Hoy
    </button>
  );

  const viewSwitch = (
    <div className="mr-2 flex flex-none gap-0.5 rounded-xl border border-line bg-surface p-0.5 lg:mr-0">
      {(['week', 'month'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => setViewMode(mode)}
          aria-pressed={viewMode === mode}
          className={`min-h-11 rounded-[9px] px-3 text-sm font-bold lg:min-h-10 ${
            viewMode === mode ? 'bg-tint text-primary' : 'text-muted'
          }`}
        >
          {mode === 'week' ? 'Semana' : 'Mes'}
        </button>
      ))}
    </div>
  );

  const selectedDayHeading = (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="font-display text-[19px] font-bold">{selectedDayTitle}</h2>
      <p className="text-sm text-muted">{mealCountLabel(selectedDayMeals.length)}</p>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Calendario">
        <div className="hidden items-center gap-2 lg:flex">
          {periodNavigator}
          {todayButton}
        </div>
        {viewSwitch}
        <span className="max-lg:hidden">
          <AddButton label="Añadir comida" onClick={() => openAddMeal(currentDate)} />
        </span>
      </TopBar>

      {error ? (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      ) : (
        loadError && <ErrorBanner message={loadError} />
      )}

      <div className="flex items-center justify-between px-2 lg:hidden">
        <div className="min-w-0 flex-1">{periodNavigator}</div>
        {todayButton}
      </div>

      {viewMode === 'week' ? (
        <>
          {/* Mobile: one day at a time */}
          <div className="grid grid-cols-7 gap-1.5 px-4 pb-3 pt-1 lg:hidden">
            {getWeekDays(currentDate).map((day, index) => {
              const selected = isSameDay(day, currentDate);
              const isToday = isSameDay(day, today);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => setCurrentDate(day)}
                  aria-pressed={selected}
                  aria-label={formatDayTitle(day)}
                  className={`flex h-[68px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[14px] border ${
                    selected
                      ? 'border-primary bg-primary text-on-primary'
                      : `border-line bg-surface ${isToday ? 'text-primary' : ''}`
                  }`}
                >
                  <span className="text-xs font-semibold">{DAY_LETTERS[index]}</span>
                  <span className="font-display text-lg font-bold">{day.getDate()}</span>
                  <span aria-hidden="true" className="flex h-[5px] gap-0.5">
                    {getAllMealsForDay(day).slice(0, 3).map((meal) => (
                      <span key={meal.id} className={`h-[5px] w-[5px] rounded-full ${selected ? 'bg-on-primary' : 'bg-primary'}`}></span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 px-4 pb-4 lg:hidden">
            {selectedDayHeading}
            {selectedDayMeals.map((meal) => (
              <article key={meal.id} className={`${cardClass} flex items-center gap-2 py-3 pl-4 pr-2`}>
                <button
                  type="button"
                  onClick={() => openEditMeal(meal)}
                  className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left"
                >
                  <MealChip typeId={meal.meal_type_id} name={getMealTypeName(meal)} />
                  <span className="max-w-full break-words font-display text-[19px] font-semibold leading-tight">{meal.name}</span>
                  <span className="max-w-full truncate text-sm text-muted">{getResponsibleName(meal)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm({ show: true, id: meal.id, name: meal.name })}
                  aria-label={`Eliminar ${meal.name}`}
                  className={`text-danger ${iconButtonClass}`}
                >
                  <TrashIcon />
                </button>
              </article>
            ))}
            {emptyDay && <p className="py-6 text-center text-muted">Sin comidas este día</p>}
          </div>

          {/* Desktop: the whole week */}
          <div className="hidden grid-cols-7 gap-2 px-7 py-4 lg:grid xl:gap-2.5">
            {getWeekDays(currentDate).map((day) => {
              const isToday = isSameDay(day, today);
              return (
                <section key={day.toISOString()} className="flex min-w-0 flex-col gap-2">
                  <h2
                    className={`rounded-[10px] px-2 py-1.5 font-display text-[15px] font-bold ${
                      isToday ? 'bg-primary text-on-primary' : ''
                    }`}
                  >
                    {formatDayTitle(day)}
                  </h2>
                  {getAllMealsForDay(day).map((meal) => (
                    <button
                      key={meal.id}
                      type="button"
                      onClick={() => openEditMeal(meal)}
                      className="flex min-w-0 flex-col items-start gap-1 rounded-xl border border-soft bg-surface p-2 text-left hover:bg-tint"
                    >
                      <MealChip typeId={meal.meal_type_id} name={getMealTypeName(meal)} />
                      <span className="w-full break-words font-display text-[15px] font-semibold leading-tight">{meal.name}</span>
                      <span className="w-full truncate text-[13px] text-muted">{memberName(members, meal.responsible_id) ?? 'Sin asignar'}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => openAddMeal(day)}
                    aria-label={`Añadir comida el ${formatDayTitle(day)}`}
                    className="flex min-h-11 items-center justify-center rounded-xl border border-dashed border-line text-primary hover:bg-surface"
                  >
                    <PlusIcon />
                  </button>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Mobile: dots per day, selected day below */}
          <section aria-label={getMonthLabel()} className={`${cardClass} mx-4 mb-3 grid grid-cols-7 gap-x-0.5 gap-y-1 px-2 py-3 lg:hidden`}>
            {DAY_LETTERS.map((letter) => (
              <span key={letter} className="text-center text-xs font-bold text-muted">{letter}</span>
            ))}
            {getMonthDays(currentDate).map((day, index) => {
              if (!day) return <span key={`empty-${index}`}></span>;
              const dayMeals = getAllMealsForDay(day);
              const selected = isSameDay(day, currentDate);
              const isToday = isSameDay(day, today);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => setCurrentDate(day)}
                  aria-pressed={selected}
                  aria-label={`${day.getDate()} de ${MONTH_NAMES[day.getMonth()]}, ${mealCountLabel(dayMeals.length)}`}
                  className={`flex h-[46px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[15px] font-semibold ${
                    selected ? 'bg-primary text-on-primary' : isToday ? 'text-primary' : ''
                  }`}
                >
                  {day.getDate()}
                  <span aria-hidden="true" className="flex h-[5px] gap-0.5">
                    {dayMeals.slice(0, 3).map((meal) => (
                      <span key={meal.id} className={`h-[5px] w-[5px] rounded-full ${selected ? 'bg-on-primary' : 'bg-primary'}`}></span>
                    ))}
                  </span>
                </button>
              );
            })}
          </section>

          <div className="flex flex-col gap-2.5 px-4 pb-4 lg:hidden">
            {selectedDayHeading}
            {selectedDayMeals.length > 0 && (
              <div className={`${cardClass} px-4 py-1.5`}>
                {selectedDayMeals.map((meal) => (
                  <button
                    key={meal.id}
                    type="button"
                    onClick={() => openEditMeal(meal)}
                    className="flex min-h-11 w-full items-center gap-3 py-2 text-left"
                  >
                    <MealChip typeId={meal.meal_type_id} name={getMealTypeName(meal)} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{meal.name}</span>
                    <span className="max-w-[30%] flex-none truncate text-sm text-muted">
                      {memberName(members, meal.responsible_id)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {emptyDay && <p className="py-4 text-center text-muted">Sin comidas este día</p>}
          </div>

          {/* Desktop: full month grid */}
          <div className="hidden grid-cols-7 gap-1.5 px-7 py-4 lg:grid">
            {DAY_NAMES.map((name) => (
              <span key={name} className="px-2 py-0.5 text-sm font-bold text-muted">{name}</span>
            ))}
            {getMonthDays(currentDate).map((day, index) => {
              if (!day) return <span key={`empty-${index}`}></span>;
              const dayMeals = getAllMealsForDay(day);
              const dateKey = formatDateKey(day);
              const isExpanded = expandedDays.has(dateKey);
              const visibleMeals = isExpanded ? dayMeals : dayMeals.slice(0, 3);
              const isToday = isSameDay(day, today);
              return (
                <div
                  key={day.toISOString()}
                  className={`flex min-h-[116px] min-w-0 flex-col gap-1 rounded-xl border bg-surface p-1.5 ${
                    isToday ? 'border-2 border-primary' : 'border-soft'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openAddMeal(day)}
                    aria-label={`Añadir comida el ${day.getDate()} de ${MONTH_NAMES[day.getMonth()]}`}
                    title="Añadir comida"
                    className={`rounded px-0.5 text-left font-display text-[15px] font-bold hover:bg-tint ${isToday ? 'text-primary' : ''}`}
                  >
                    {day.getDate()}
                  </button>
                  {visibleMeals.map((meal) => (
                    <button
                      key={meal.id}
                      type="button"
                      onClick={() => openEditMeal(meal)}
                      className={`rounded-md px-1.5 py-0.5 text-left text-xs font-semibold ${mealTypeColor(meal.meal_type_id)} ${
                        isExpanded ? 'whitespace-normal break-words leading-snug' : 'truncate'
                      }`}
                    >
                      {meal.name}
                    </button>
                  ))}
                  {dayMeals.length > 3 && (
                    <button
                      type="button"
                      onClick={() => toggleDayExpand(dateKey)}
                      aria-expanded={isExpanded}
                      className="p-0.5 text-left text-xs font-semibold"
                    >
                      {isExpanded ? '− menos' : `+${dayMeals.length - 3} más`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <FloatingAddButton label="Añadir comida" onClick={() => openAddMeal(currentDate)} />

      {showMealForm && (
        <FormDialog title={mealToEdit ? 'Editar comida' : 'Nueva comida'} onClose={closeMealForm}>
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
            <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
              <div>
                <label htmlFor="meal-name" className={labelClass}>¿Qué se come?</label>
                <input
                  id="meal-name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className={fieldClass}
                />
              </div>

              <fieldset>
                <legend className={labelClass}>Tipo</legend>
                <div className="flex flex-wrap gap-2.5">
                  {mealTypes.map((type) => {
                    const selected = formData.meal_type_id === type.id;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, meal_type_id: type.id })}
                        aria-pressed={selected}
                        className={`min-h-11 rounded-xl px-3.5 text-sm font-semibold ${mealTypeColor(type.id)} ${
                          selected ? 'ring-2 ring-ink' : ''
                        }`}
                      >
                        {type.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <label htmlFor="meal-date" className={labelClass}>Día</label>
                <input
                  id="meal-date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                  className={fieldClass}
                />
              </div>

              <fieldset>
                <legend className={labelClass}>¿Quién cocina?</legend>
                <div className="flex flex-wrap gap-2">
                  {[...members, { id: '', full_name: 'Sin asignar' }].map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, responsible_id: member.id })}
                      aria-pressed={formData.responsible_id === member.id}
                      className={`max-w-full truncate ${pillClass(formData.responsible_id === member.id)}`}
                    >
                      {member.full_name}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="flex flex-col gap-2">
                <label htmlFor="meal-ingredient" className="text-sm font-semibold">Ingredientes</label>
                {formData.ingredients.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {formData.ingredients.map((ingredient, index) => (
                      <li key={`${ingredient}-${index}`} className="flex max-w-full items-center rounded-full bg-tint pl-3 text-sm font-semibold">
                        <span className="min-w-0 break-words">{ingredient}</span>
                        <button
                          type="button"
                          onClick={() => removeIngredient(index)}
                          aria-label={`Quitar ${ingredient}`}
                          className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-muted"
                        >
                          <CloseIcon size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  <input
                    id="meal-ingredient"
                    type="text"
                    aria-label="Nuevo ingrediente"
                    placeholder="Escribe un ingrediente"
                    value={ingredientDraft}
                    onChange={(e) => setIngredientDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      // Enter adds the ingredient instead of saving the meal.
                      e.preventDefault();
                      commitIngredientDraft();
                    }}
                    className={fieldClass}
                  />
                  <AddButton label="Añadir ingrediente" onClick={commitIngredientDraft} disabled={!ingredientDraft.trim()} />
                </div>
              </div>

              <div>
                <label htmlFor="meal-preparation" className={labelClass}>Preparación (opcional)</label>
                <textarea
                  id="meal-preparation"
                  rows={3}
                  value={formData.preparation}
                  onChange={(e) => setFormData({ ...formData, preparation: e.target.value })}
                  placeholder="Pasos de la receta"
                  className={textareaClass}
                />
              </div>

              {mealToEdit && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirm({ show: true, id: mealToEdit.id, name: mealToEdit.name })}
                  className={dangerOutlineButtonClass}
                >
                  <TrashIcon />
                  Eliminar comida
                </button>
              )}
            </div>

            <PageFooter className="lg:rounded-b-3xl">
              {shoppingNotice && (
                <p
                  role={shoppingNotice.isError ? 'alert' : 'status'}
                  className={`break-words text-center text-sm font-semibold ${shoppingNotice.isError ? 'text-danger' : 'text-success'}`}
                >
                  {shoppingNotice.text}
                </p>
              )}
              <button type="submit" className={primaryButtonClass}>
                {mealToEdit ? 'Guardar cambios' : 'Añadir comida'}
              </button>
              <button
                type="button"
                onClick={openShoppingChecklist}
                disabled={allIngredients().length === 0}
                className={secondaryButtonClass}
              >
                Añadir a la compra
              </button>
            </PageFooter>
          </form>
        </FormDialog>
      )}

      {checklist && (
        <ConfirmDialog
          sheet
          title="Añadir a la compra"
          confirmLabel={`Añadir ${checklist.filter((item) => item.checked).length}`}
          busy={checklistBusy}
          error={checklistError}
          onConfirm={addChecklistToShopping}
          onCancel={() => setChecklist(null)}
        >
          <p className="mb-2">
            {formData.name.trim() ? `Para ${formData.name.trim()}. ` : ''}Desmarca lo que no haga falta.
          </p>
          <ul className="flex max-h-[45dvh] flex-col overflow-y-auto">
            {checklist.map((item, index) => (
              <li key={item.name}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => toggleChecklistItem(index)}
                    className="h-6 w-6 flex-none accent-primary"
                  />
                  <span className="min-w-0 flex-1 break-words text-base font-semibold text-ink">{item.name}</span>
                  {item.alreadyListed && (
                    <span className="flex-none rounded-lg bg-ground px-2 py-0.5 text-xs font-semibold">Ya en la lista</span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        </ConfirmDialog>
      )}

      {deleteConfirm.show && (
        <ConfirmDialog
          title="¿Eliminar comida?"
          confirmLabel="Eliminar"
          danger
          error={deleteError}
          onConfirm={confirmDelete}
          onCancel={() => { setDeleteConfirm({ show: false, id: null, name: '' }); setDeleteError(null); }}
        >
          Se quitará <span className="font-semibold text-ink">{deleteConfirm.name}</span> del calendario. Lo ya apuntado en
          la compra no se borra.
        </ConfirmDialog>
      )}
    </div>
  );
}
