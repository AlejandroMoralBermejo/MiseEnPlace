'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { NextOccasionCard } from '@/components/gifts/NextOccasionCard';
import { BoxIcon, CalendarIcon, CartIcon, TasksIcon, UserIcon } from '@/components/Icons';
import { MealChip } from '@/components/MealChip';
import { TopBar, useShell } from '@/components/Shell';
import { cardClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateKey, formatDayTitle } from '@/lib/dates';
import { lowStock } from '@/lib/inventory';
import { mealsForDay, memberName } from '@/lib/meals';
import { countForMeals } from '@/lib/shopping';
import { dueForToday } from '@/lib/tasks';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { type InventoryItem, type Meal, type MealType, type Member, type ShoppingItem, type Task } from '@/types';

const shortcuts = [
  { href: '/calendar?new=1', label: 'Añadir una comida', Icon: CalendarIcon },
  { href: '/shopping?new=1', label: 'Apuntar algo en la compra', Icon: CartIcon },
  { href: '/inventory', label: 'Ver el inventario', Icon: BoxIcon },
  { href: '/account', label: 'Ver mi cuenta', Icon: UserIcon },
  { href: '/tasks?new=1', label: 'Apuntar una tarea', Icon: TasksIcon },
];

interface HomeData {
  today: Date;
  meals: Meal[];
  pending: ShoppingItem[];
  mealTypes: MealType[];
  members: Member[];
  low: InventoryItem[];
  tasks: Task[];
}

export default function HomePage() {
  const { user } = useShell();
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    // Read on every load so an app left open overnight moves to the new day.
    const today = new Date();
    const dateKey = formatDateKey(today);
    try {
      const [meals, pending, mealTypes, members, inventory, tasks] = await Promise.all([
        api.meals.list(dateKey, dateKey),
        api.shopping.list(false),
        api.mealTypes.list(),
        api.members.list(),
        api.inventory.list(),
        api.tasks.list(dateKey),
      ]);
      setData({ today, meals: mealsForDay(meals, dateKey), pending, mealTypes, members, low: lowStock(inventory), tasks: dueForToday(tasks, user.id, dateKey) });
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudo cargar el inicio: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    loadData();
  }, [loadData]);

  useAutoRefresh(loadData);

  const firstName = user.full_name.trim().split(/\s+/)[0];
  const title = firstName ? `Hola, ${firstName}` : 'Inicio';

  if (loading) {
    return <LoadingScreen title={title} label="Cargando..." />;
  }

  const forToday = data ? countForMeals(data.pending, data.meals.map((meal) => meal.name)) : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={title} />
      {loadError && <ErrorBanner message={loadError} />}

      {/* A dashboard from tablet width up. An odd last card takes the whole row, so there are no holes. */}
      <div className="flex w-full flex-col gap-3.5 px-4 pb-6 pt-1 md:px-6 lg:gap-5 lg:px-7 lg:pt-4">
        <div className="flex flex-col gap-3.5 md:grid md:grid-cols-2 lg:gap-5 md:[&>:last-child:nth-child(odd)]:col-span-2">
          {data && (
            <>
              <section className={`${cardClass} px-4 pb-2 pt-2`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[19px] font-bold">Hoy, {formatDayTitle(data.today).toLowerCase()}</h2>
                  <Link href="/calendar" className="flex min-h-11 flex-none items-center text-sm font-bold text-primary">
                    Ver semana
                  </Link>
                </div>
                {data.meals.map((meal) => (
                  <div key={meal.id} className="flex min-h-11 items-center gap-3 py-2">
                    <MealChip typeId={meal.meal_type_id} name={data.mealTypes.find((t) => t.id === meal.meal_type_id)?.name ?? ''} />
                    <span className="min-w-0 flex-1 break-words font-semibold">{meal.name}</span>
                    <span className="max-w-[30%] flex-none truncate text-sm text-muted">
                      {memberName(data.members, meal.responsible_id)}
                    </span>
                  </div>
                ))}
                {data.meals.length === 0 && <p className="py-3 text-muted">Sin comidas para hoy</p>}
              </section>

              <section className={`${cardClass} flex flex-col gap-3 px-4 py-3.5`}>
                <div className="flex items-center gap-3">
                  <CartIcon size={26} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[17px] font-semibold leading-snug">
                      {data.pending.length === 0
                        ? 'Nada por comprar'
                        : `${data.pending.length} ${data.pending.length === 1 ? 'artículo' : 'artículos'} por comprar`}
                    </h2>
                    {forToday > 0 && (
                      <p className="text-sm text-muted">
                        {forToday} {forToday === 1 ? 'es' : 'son'} para las comidas de hoy
                      </p>
                    )}
                  </div>
                </div>
                <Link href="/shopping" className={`${primaryButtonClass} md:mt-auto md:w-full md:max-w-sm md:self-start`}>
                  Abrir la lista de la compra
                </Link>
              </section>

              {data.low.length > 0 && (
                <section className={`${cardClass} flex flex-col gap-3 px-4 py-3.5`}>
                  <div className="flex items-center gap-3">
                    <BoxIcon size={26} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] font-semibold leading-snug">
                        {data.low.length === 1 ? '1 ingrediente se acaba' : `${data.low.length} ingredientes se acaban`}
                      </h2>
                      <p className="break-words text-sm text-muted">
                        {data.low.slice(0, 3).map((item) => item.ingredient_name).join(', ')}
                        {data.low.length > 3 && ` y ${data.low.length - 3} más`}
                      </p>
                    </div>
                  </div>
                  <Link href="/inventory?filter=low" className={`${secondaryButtonClass} md:mt-auto md:w-full md:max-w-sm md:self-start`}>
                    Ver lo que se acaba
                  </Link>
                </section>
              )}

              {data.tasks.length > 0 && (
                <section className={`${cardClass} flex flex-col gap-3 px-4 py-3.5`}>
                  <div className="flex items-center gap-3">
                    <TasksIcon size={26} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] font-semibold leading-snug">
                        {data.tasks.length === 1 ? '1 tarea tuya para hoy' : `${data.tasks.length} tareas tuyas para hoy`}
                      </h2>
                      <p className="break-words text-sm text-muted">
                        {data.tasks.slice(0, 2).map((task) => task.title).join(', ')}
                        {data.tasks.length > 2 && ` y ${data.tasks.length - 2} más`}
                      </p>
                    </div>
                  </div>
                  <Link href="/tasks" className={`${secondaryButtonClass} md:mt-auto md:w-full md:max-w-sm md:self-start`}>
                    Ver mis tareas
                  </Link>
                </section>
              )}
            </>
          )}

          <NextOccasionCard />
        </div>

        <h2 className="font-display text-[19px] font-bold">Atajos</h2>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5 lg:-mt-2">
          {shortcuts.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={`${cardClass} flex flex-col gap-2.5 p-3.5 text-[15px] font-semibold leading-tight hover:bg-tint`}>
              <Icon size={24} />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
