'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/Dialog';
import { TrashIcon } from '@/components/Icons';
import { PageFooter } from '@/components/Shell';
import { dangerOutlineButtonClass, fieldClass, labelClass, pillClass, primaryButtonClass } from '@/components/ui';
import type { TaskInput } from '@/lib/api';
import { cleanName } from '@/lib/format';
import { addDays, REPEAT_OPTIONS, TASK_REPEATS } from '@/lib/tasks';
import type { Member } from '@/types';

function Pill({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className={`max-w-full truncate ${pillClass(selected)}`}>
      {children}
    </button>
  );
}

function PillGroup({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-labelledby={id}>
      <span id={id} className={labelClass}>{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function TaskForm({
  editing,
  initial,
  members,
  userId,
  today,
  busy,
  onSubmit,
  onDelete,
  onClose,
}: {
  editing: boolean;
  initial: TaskInput;
  members: Member[];
  userId: string;
  today: string;
  busy: boolean;
  onSubmit: (data: TaskInput) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [data, setData] = useState(initial);
  const tomorrow = addDays(today, 1);
  // "Elegir día" stays selected while the typed date happens to be today or tomorrow.
  const [picking, setPicking] = useState(
    initial.due_date !== null && initial.due_date !== today && initial.due_date !== tomorrow
  );

  const setDate = (due_date: string | null) => {
    setPicking(false);
    setData({ ...data, due_date });
  };

  // Me first, as "Yo"; the rest in the order of the household list.
  const people = [...members].sort((a, b) => Number(b.id === userId) - Number(a.id === userId));
  // Someone may have left the house since the task was saved.
  const assignee = people.some((member) => member.id === data.assignee_id) ? data.assignee_id : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const title = cleanName(data.title);
    if (title) onSubmit({ ...data, title, assignee_id: members.length > 0 ? assignee : data.assignee_id });
  };

  return (
    <FormDialog title={editing ? 'Editar tarea' : 'Nueva tarea'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-1 flex-col">
        <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
          <div>
            <label htmlFor="task_title" className={labelClass}>¿Qué hay que hacer?</label>
            <input
              id="task_title"
              type="text"
              value={data.title}
              onChange={(e) => setData({ ...data, title: e.target.value })}
              maxLength={200}
              required
              className={fieldClass}
            />
          </div>

          <PillGroup id="task_who" label="¿Quién?">
            {people.map((member) => (
              <Pill key={member.id} selected={assignee === member.id} onClick={() => setData({ ...data, assignee_id: member.id })}>
                {member.id === userId ? 'Yo' : member.full_name}
              </Pill>
            ))}
            <Pill selected={assignee === null} onClick={() => setData({ ...data, assignee_id: null })}>
              Cualquiera
            </Pill>
          </PillGroup>

          <PillGroup id="task_when" label="¿Cuándo?">
            <Pill selected={!picking && data.due_date === today} onClick={() => setDate(today)}>Hoy</Pill>
            <Pill selected={!picking && data.due_date === tomorrow} onClick={() => setDate(tomorrow)}>Mañana</Pill>
            <Pill
              selected={picking}
              onClick={() => {
                setPicking(true);
                setData({ ...data, due_date: data.due_date ?? today });
              }}
            >
              Elegir día
            </Pill>
            <Pill selected={!picking && data.due_date === null} onClick={() => setDate(null)}>Sin fecha</Pill>
            {picking && (
              <input
                type="date"
                aria-label="Fecha"
                value={data.due_date ?? ''}
                onChange={(e) => setData({ ...data, due_date: e.target.value || null })}
                required
                className={fieldClass}
              />
            )}
          </PillGroup>

          <PillGroup id="task_repeat" label="Se repite">
            {TASK_REPEATS.map((repeat) => (
              <Pill key={repeat} selected={data.repeat === repeat} onClick={() => setData({ ...data, repeat })}>
                {REPEAT_OPTIONS[repeat]}
              </Pill>
            ))}
          </PillGroup>
        </div>

        <PageFooter className="lg:rounded-b-3xl">
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {editing ? 'Guardar cambios' : 'Guardar tarea'}
          </button>
          {editing && (
            <button type="button" onClick={onDelete} className={dangerOutlineButtonClass}>
              <TrashIcon />
              Eliminar tarea
            </button>
          )}
        </PageFooter>
      </form>
    </FormDialog>
  );
}
