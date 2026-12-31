import { useId, useState } from 'react';
import { fieldClass, labelClass, secondaryButtonClass } from '@/components/ui';
import { generatePassword } from '@/lib/house';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/lib/password-form';

export function CopyButton({ text }: { text: string }) {
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  // The message belongs to what was copied: it goes away when the text changes.
  const current = status?.text === text ? status : null;

  const copy = async () => {
    try {
      // Missing outside a secure context.
      await navigator.clipboard.writeText(text);
      setStatus({ text, ok: true });
    } catch {
      setStatus({ text, ok: false });
    }
  };

  return (
    <>
      <button type="button" onClick={copy} disabled={!text} className={`flex-1 ${secondaryButtonClass}`}>
        Copiar
      </button>
      {current && (
        <p role="status" className={`order-last w-full text-sm font-semibold ${current.ok ? 'text-success' : 'text-danger'}`}>
          {current.ok ? 'Contraseña copiada' : 'No se pudo copiar. Cópiala a mano.'}
        </p>
      )}
    </>
  );
}

/** In clear on purpose: whoever types it has to pass it on. */
export function TemporaryPasswordField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>Contraseña temporal</label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-hint`}
        className={`font-mono ${fieldClass}`}
      />
      <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted">
        Dásela tú. Mínimo {MIN_PASSWORD_LENGTH} caracteres; podrá cambiarla desde Mi cuenta.
      </p>
      <div className="mt-2 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => onChange(generatePassword())} className={`flex-1 ${secondaryButtonClass}`}>
          Generar
        </button>
        <CopyButton text={value} />
      </div>
    </div>
  );
}
