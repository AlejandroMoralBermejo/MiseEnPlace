'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AddButton } from '@/components/AddButton';
import { ConfirmDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { PageFooter, TopBar, useShell } from '@/components/Shell';
import { TaskForm } from '@/components/tasks/TaskForm';
import { TaskRow } from '@/components/tasks/TaskRow';
import { cardClass, fieldClass, pillClass } from '@/components/ui';
import { api, errorMessage, type TaskInput } from '@/lib/api';
import { formatDateKey } from '@/lib/dates';
import { cleanName } from '@/lib/format';
import { pendingTasks, sectionTasks } from '@/lib/tasks';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useNewShortcut } from '@/lib/useNewShortcut';
import { type Member, type Task } from '@/types';

type Tab = 'mine' | 'all';

export default function TasksPage() {
  const { user } = useShell();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [today, setToday] = useState(() => formatDateKey(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('mine');
  // Desktop shows both lists at once, so the tab no longer says who a new task is for.
  const desktop = useIsDesktop();
  const target: Tab = desktop ? 'mine' : tab;
  const [person, setPerson] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  // `task` is null while creating one.
  const [form, setForm] = useState<{ task: Task | null; initial: TaskInput } | null>(null);
  const [toDelete, setToDelete] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);

  // Ticks in flight: a reload that overlaps one would undo it on screen.
  const toggling = useRef(new Set<string>());
  const revision = useRef(0);

  const loadTasks = useCallback(async () => {
    // Read on every load so an app left open overnight moves to the new day.
    const dateKey = formatDateKey(new Date());
    const startedAt = revision.current;
    try {
      const [list, memberList] = await Promise.all([api.tasks.list(dateKey), api.members.list()]);
      if (startedAt !== revision.current || toggling.current.size > 0) return;
      setTasks(list);
      setMembers(memberList);
      setToday(dateKey);
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudieron cargar las tareas: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    loadTasks();
  }, [loadTasks]);

  useAutoRefresh(loadTasks);

  const others = members.filter((member) => member.id !== user.id);
  // A filtered person who left the house falls back to "Todos".
  const activePerson = others.some((member) => member.id === person) ? person : null;
  const mine = tasks.filter((task) => task.assignee_id === user.id);
  const theirs = activePerson === null ? tasks : tasks.filter((task) => task.assignee_id === activePerson);
  const columns: Tab[] = desktop ? ['mine', 'all'] : [tab];

  const openNew = (assignee_id = target === 'mine' ? user.id : activePerson) => {
    // What was already typed in the quick field moves into the full form.
    setForm({
      task: null,
      initial: { title: cleanName(quickTitle), assignee_id, due_date: formatDateKey(new Date()), repeat: 'none' },
    });
    setQuickTitle('');
  };

  useNewShortcut(() => openNew());

  const openTask = (task: Task) =>
    setForm({
      task,
      initial: { title: task.title, assignee_id: task.assignee_id, due_date: task.due_date, repeat: task.repeat },
    });

  const quickAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const title = cleanName(quickTitle);
    if (!title || saving) return;
    setSaving(true);
    try {
      await api.tasks.create({
        title,
        assignee_id: target === 'mine' ? user.id : null,
        due_date: formatDateKey(new Date()),
        repeat: 'none',
      });
      setQuickTitle('');
      // The new task is anyone's, so a person filter would hide it.
      setPerson(null);
      revision.current += 1;
      await loadTasks();
    } catch (saveError) {
      // The text stays in the field so it can be sent again.
      setError(`No se pudo guardar la tarea: ${errorMessage(saveError)}`);
    }
    setSaving(false);
  };

  const save = async (data: TaskInput) => {
    if (saving) return;
    setSaving(true);
    try {
      if (form?.task) await api.tasks.update(form.task.id, data);
      else await api.tasks.create(data);
      setForm(null);
      revision.current += 1;
      await loadTasks();
    } catch (saveError) {
      // The form stays open on failure so nothing the user typed is lost.
      setError(`No se pudo guardar la tarea: ${errorMessage(saveError)}`);
    }
    setSaving(false);
  };

  const replaceTask = (next: Task) => setTasks((current) => current.map((task) => (task.id === next.id ? next : task)));

  // The row changes at once; the server's answer then brings the next occurrence.
  const toggle = async (task: Task) => {
    if (toggling.current.has(task.id)) return;
    toggling.current.add(task.id);
    revision.current += 1;
    const dateKey = formatDateKey(new Date());
    const done = task.done_on !== null;
    replaceTask(
      done
        ? { ...task, done_at: null, done_on: null, done_by: null }
        : {
            ...task,
            done_at: new Date().toISOString(),
            done_on: dateKey,
            done_by: user.id,
            assignee_id: task.assignee_id ?? user.id,
          }
    );
    try {
      replaceTask(await (done ? api.tasks.uncomplete(task.id) : api.tasks.complete(task.id, dateKey)));
    } catch (toggleError) {
      replaceTask(task);
      setError(`No se pudo actualizar la tarea: ${errorMessage(toggleError)}`);
    }
    toggling.current.delete(task.id);
    revision.current += 1;
    loadTasks();
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await api.tasks.remove(toDelete.id);
      setForm(null);
    } catch (deleteError) {
      setError(`No se pudo eliminar la tarea: ${errorMessage(deleteError)}`);
    }
    setToDelete(null);
    revision.current += 1;
    loadTasks();
  };

  if (loading) {
    return <LoadingScreen title="Tareas" label="Cargando tareas..." />;
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'mine', label: `Mías · ${pendingTasks(mine).length}` },
    { id: 'all', label: `De todos · ${pendingTasks(tasks).length}` },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Tareas" />
      {error ? (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      ) : (
        loadError && <ErrorBanner message={loadError} />
      )}

      <div role="tablist" aria-label="Qué tareas ver" className="mx-4 flex flex-none border-b border-soft lg:hidden">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 flex-1 border-b-[3px] font-bold ${
              tab === id ? 'border-primary text-primary' : 'border-transparent text-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="order-1 grid w-full grid-cols-1 items-start gap-5 px-4 pb-4 pt-3 lg:grid-cols-2 lg:px-7">
        {columns.map((column) => {
          const label = column === 'mine' ? 'Mías' : 'De todos';
          const visible = column === 'mine' ? mine : theirs;
          const sections = sectionTasks(visible, today);
          const SectionTitle = desktop ? 'h3' : 'h2';
          return (
            <div key={column} role={desktop ? 'region' : 'tabpanel'} aria-label={label} className="flex min-w-0 flex-col gap-2">
              {desktop && (
                <div className="flex min-h-11 items-center justify-between gap-2">
                  <h2 className="font-display text-[19px] font-bold">{tabs.find(({ id }) => id === column)?.label}</h2>
                  {column === 'all' && <AddButton compact label="Añadir tarea para otra persona" onClick={() => openNew(activePerson)} />}
                </div>
              )}
              {column === 'all' && others.length > 0 && (
                <div role="group" aria-label="Filtrar por persona" className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPerson(null)} aria-pressed={activePerson === null} className={pillClass(activePerson === null)}>
                    Todos
                  </button>
                  {others.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setPerson(member.id)}
                      aria-pressed={activePerson === member.id}
                      className={`max-w-full truncate ${pillClass(activePerson === member.id)}`}
                    >
                      {member.full_name}
                    </button>
                  ))}
                </div>
              )}

              {sections.map((section) => (
                <section key={section.id} aria-labelledby={`tasks_${column}_${section.id}`} className="flex flex-col gap-2">
                  <SectionTitle
                    id={`tasks_${column}_${section.id}`}
                    className={`px-1 pt-1 text-[13px] font-bold uppercase tracking-wider ${
                      section.id === 'overdue' ? 'text-danger' : 'text-muted'
                    }`}
                  >
                    {section.title}
                  </SectionTitle>
                  <ul className={`${cardClass} overflow-hidden`}>
                    {section.tasks.map((task) => (
                      <TaskRow key={task.id} task={task} members={members} today={today} onToggle={toggle} onOpen={openTask} />
                    ))}
                  </ul>
                </section>
              ))}

              {sections.length === 0 && !loadError && (
                <p className="py-10 text-center text-[15px] text-muted">Nada pendiente. Apunta una tarea.</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Below the list on a phone, under the tabs on desktop. */}
      <PageFooter className="order-2 lg:static lg:order-none lg:mt-0 lg:border-0 lg:px-7 lg:pb-0 lg:pt-4">
        <form onSubmit={quickAdd} className="flex gap-2 lg:max-w-md">
          <input
            type="text"
            aria-label={target === 'mine' ? 'Apuntar tarea para mí' : 'Apuntar tarea'}
            placeholder={target === 'mine' ? 'Apuntar tarea para mí…' : 'Apuntar tarea…'}
            enterKeyHint="done"
            maxLength={200}
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            className={`${fieldClass} rounded-full!`}
          />
          <AddButton label="Añadir con más detalles" onClick={() => openNew()} />
        </form>
      </PageFooter>

      {form && (
        <TaskForm
          editing={form.task !== null}
          initial={form.initial}
          members={members}
          userId={user.id}
          today={today}
          busy={saving}
          onSubmit={save}
          onDelete={() => setToDelete(form.task)}
          onClose={() => setForm(null)}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title="¿Eliminar tarea?"
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        >
          <span className="break-words font-semibold text-ink">{toDelete.title}</span> se eliminará.
          {toDelete.repeat !== 'none' && toDelete.done_on === null && ' Ya no se repetirá.'}
        </ConfirmDialog>
      )}
    </div>
  );
}
