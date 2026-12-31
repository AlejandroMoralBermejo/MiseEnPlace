import { useState } from 'react';
import { Sheet } from '@/components/Dialog';
import {
  dangerOutlineButtonClass,
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { cleanName } from '@/lib/format';
import type { HouseMember } from '@/lib/house';
import { CopyButton, TemporaryPasswordField } from './TemporaryPasswordField';

/** Sends one change and keeps the sheet open, with the reason, if it fails. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent, send: () => Promise<unknown>, done: () => void) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await send();
      done();
    } catch (sendError) {
      setError(errorMessage(sendError));
    }
    setBusy(false);
  };

  return { busy, error, submit };
}

function FormButtons({
  label,
  busy,
  disabled = false,
  onCancel,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      <button type="submit" disabled={busy || disabled} className={primaryButtonClass}>
        {busy ? 'Guardando...' : label}
      </button>
      <button type="button" onClick={onCancel} disabled={busy} className={secondaryButtonClass}>
        Cancelar
      </button>
    </>
  );
}

function FormError({ message }: { message: string | null }) {
  return (
    message && (
      <p role="alert" className="break-words text-sm font-medium text-danger">
        {message}
      </p>
    )
  );
}

export function RenameHouseSheet({ name, onSaved, onClose }: { name: string; onSaved: () => void; onClose: () => void }) {
  const [value, setValue] = useState(name);
  const { busy, error, submit } = useSubmit();

  return (
    <Sheet title="Nombre de la casa">
      <form onSubmit={(e) => submit(e, () => api.house.rename(cleanName(value)), onSaved)} className="flex flex-col gap-3">
        <div>
          <label htmlFor="house-name" className={labelClass}>Nombre</label>
          <input
            id="house-name"
            type="text"
            required
            maxLength={200}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={fieldClass}
          />
        </div>
        <FormError message={error} />
        <FormButtons label="Guardar" busy={busy} disabled={!cleanName(value)} onCancel={onClose} />
      </form>
    </Sheet>
  );
}

const emptyMember = { full_name: '', email: '', password: '' };

export function AddMemberSheet({
  onAdded,
  onClose,
}: {
  onAdded: (access: Access) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(emptyMember);
  const { busy, error, submit } = useSubmit();
  const input = { ...form, full_name: cleanName(form.full_name), email: form.email.trim() };

  return (
    <Sheet title="Añadir a alguien">
      <p className="text-[15px] text-muted">Tendrá acceso a todo lo de la casa.</p>
      <form
        onSubmit={(e) =>
          submit(e, () => api.house.addMember(input), () => onAdded({ email: input.email, password: input.password }))
        }
        className="flex flex-col gap-3"
      >
        <div>
          <label htmlFor="member-name" className={labelClass}>Nombre</label>
          <input
            id="member-name"
            type="text"
            autoComplete="off"
            required
            maxLength={200}
            placeholder="Cómo le veréis en casa"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="member-email" className={labelClass}>Correo</label>
          <input
            id="member-email"
            type="email"
            autoComplete="off"
            required
            maxLength={254}
            placeholder="nombre@ejemplo.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className={fieldClass}
          />
        </div>
        <TemporaryPasswordField value={form.password} onChange={(password) => setForm((prev) => ({ ...prev, password }))} />
        <FormError message={error} />
        <FormButtons label="Crear su cuenta" busy={busy} onCancel={onClose} />
      </form>
    </Sheet>
  );
}

export function MemberSheet({
  member,
  onPassword,
  onRemove,
  onClose,
}: {
  member: HouseMember;
  onPassword: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={member.full_name}>
      <p className="break-all text-[15px] text-muted">{member.email}</p>
      <button type="button" onClick={onPassword} className={secondaryButtonClass}>
        Nueva contraseña temporal
      </button>
      <button type="button" onClick={onRemove} className={dangerOutlineButtonClass}>
        Quitar de la casa
      </button>
      <button type="button" onClick={onClose} className={secondaryButtonClass}>
        Cerrar
      </button>
    </Sheet>
  );
}

export function PasswordSheet({
  member,
  onSaved,
  onClose,
}: {
  member: HouseMember;
  onSaved: (access: Access) => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit();

  return (
    <Sheet title="Nueva contraseña temporal">
      <p className="break-words text-[15px] text-muted">
        Para {member.full_name}. Se cerrará su sesión en todos sus dispositivos.
      </p>
      <form
        onSubmit={(e) =>
          submit(e, () => api.house.setMemberPassword(member.id, password), () => onSaved({ email: member.email, password }))
        }
        className="flex flex-col gap-3"
      >
        <TemporaryPasswordField value={password} onChange={setPassword} />
        <FormError message={error} />
        <FormButtons label="Cambiar su contraseña" busy={busy} onCancel={onClose} />
      </form>
    </Sheet>
  );
}

export interface Access {
  email: string;
  password: string;
}

/** The last chance to pass the password on: it cannot be read again. */
export function AccessSheet({ title, access, onClose }: { title: string; access: Access; onClose: () => void }) {
  return (
    <Sheet title={title}>
      <p className="text-[15px] text-muted">Dale estos datos para entrar. La contraseña no se volverá a mostrar.</p>
      <dl className="flex flex-col gap-2">
        <div>
          <dt className="text-sm text-muted">Correo</dt>
          <dd className="break-all font-semibold">{access.email}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Contraseña temporal</dt>
          <dd className="break-all font-mono font-semibold">{access.password}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2.5">
        <CopyButton text={access.password} />
      </div>
      <button type="button" onClick={onClose} className={primaryButtonClass}>
        Hecho
      </button>
    </Sheet>
  );
}
