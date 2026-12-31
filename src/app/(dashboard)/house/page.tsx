'use client';

import { useCallback, useEffect, useState } from 'react';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { Avatar } from '@/components/Avatar';
import { ConfirmDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { AccessSheet, AddMemberSheet, MemberSheet, PasswordSheet, RenameHouseSheet, type Access } from '@/components/house/HouseSheets';
import { ChevronRightIcon, PencilIcon } from '@/components/Icons';
import { TopBar, useShell } from '@/components/Shell';
import { cardClass, iconButtonClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { memberActionError, type House, type HouseMember } from '@/lib/house';
import { useAutoRefresh } from '@/lib/useAutoRefresh';

type Open =
  | { kind: 'rename' | 'add' }
  | { kind: 'member' | 'password' | 'remove'; member: HouseMember }
  | { kind: 'access'; title: string; access: Access };

const rowClass = 'flex min-h-[60px] w-full items-center gap-3 px-3 py-2.5 text-left';

function MemberRow({ member, self }: { member: HouseMember; self: boolean }) {
  return (
    <>
      <Avatar name={member.full_name || member.email} />
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold leading-tight">
          {member.full_name}
          {self && ' (tú)'}
        </span>
        <span className="block truncate text-sm text-muted">{member.email}</span>
        {member.role === 'owner' && (
          <span className="mt-1 inline-block rounded-lg bg-tint px-2 py-0.5 text-xs font-semibold text-primary">
            Administra la casa
          </span>
        )}
      </span>
    </>
  );
}

export default function HousePage() {
  const { user } = useShell();
  const [house, setHouse] = useState<House | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const loadHouse = useCallback(async () => {
    try {
      setHouse(await api.house.get());
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudo cargar la casa: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    loadHouse();
  }, [loadHouse]);

  useAutoRefresh(loadHouse);

  const close = () => setOpen(null);
  const reloadAndClose = () => {
    close();
    loadHouse();
  };
  const showAccess = (title: string) => (access: Access) => {
    setOpen({ kind: 'access', title, access });
    loadHouse();
  };

  const handleRemove = async (member: HouseMember) => {
    setRemoving(true);
    setRemoveError(null);
    try {
      await api.house.removeMember(member.id);
      reloadAndClose();
    } catch (error) {
      setRemoveError(errorMessage(error));
    }
    setRemoving(false);
  };

  if (loading) {
    return <LoadingScreen title="Casa" label="Cargando la casa..." />;
  }

  const members = house?.members ?? [];
  // Only hides controls: the server checks the role on every change.
  const isOwner = user.role === 'owner';
  const openAdd = () => setOpen({ kind: 'add' });

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Casa">
        {isOwner && (
          <span className="max-lg:hidden">
            <AddButton label="Añadir a alguien" onClick={openAdd} />
          </span>
        )}
      </TopBar>

      {loadError && <ErrorBanner message={loadError} />}

      {house && (
        <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start lg:gap-5 lg:px-7 lg:pt-4">
          <div className={`${cardClass} flex items-center gap-2 py-3 pl-4 pr-2`}>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">Nombre de la casa</p>
              <p className="break-words font-display text-[22px] font-bold leading-tight">{house.name}</p>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={() => setOpen({ kind: 'rename' })}
                aria-label="Cambiar nombre de la casa"
                className={`text-primary ${iconButtonClass}`}
              >
                <PencilIcon />
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-[19px] font-bold">Miembros</h2>
              <span className="text-sm text-muted">
                {members.length} {members.length === 1 ? 'persona' : 'personas'}
              </span>
            </div>
            <ul className={`${cardClass} divide-y divide-soft overflow-hidden`}>
              {members.map((member) => (
                <li key={member.id}>
                  {memberActionError(user, member.id) === null ? (
                    <button
                      type="button"
                      onClick={() => setOpen({ kind: 'member', member })}
                      aria-label={`Gestionar a ${member.full_name}`}
                      className={`hover:bg-tint ${rowClass}`}
                    >
                      <MemberRow member={member} self={false} />
                      <ChevronRightIcon size={18} />
                    </button>
                  ) : (
                    <div className={rowClass}>
                      <MemberRow member={member} self={member.id === user.id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <p className="text-[15px] leading-normal text-muted">
              Solo quien administra la casa puede añadir o quitar personas.
            </p>
          </div>
        </div>
      )}

      {isOwner && <FloatingAddButton label="Añadir a alguien" onClick={openAdd} />}

      {open?.kind === 'rename' && house && <RenameHouseSheet name={house.name} onSaved={reloadAndClose} onClose={close} />}
      {open?.kind === 'add' && <AddMemberSheet onAdded={showAccess('Cuenta creada')} onClose={close} />}
      {open?.kind === 'member' && (
        <MemberSheet
          member={open.member}
          onPassword={() => setOpen({ kind: 'password', member: open.member })}
          onRemove={() => {
            setRemoveError(null);
            setOpen({ kind: 'remove', member: open.member });
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'password' && (
        <PasswordSheet member={open.member} onSaved={showAccess('Contraseña cambiada')} onClose={close} />
      )}
      {open?.kind === 'access' && <AccessSheet title={open.title} access={open.access} onClose={close} />}
      {open?.kind === 'remove' && (
        <ConfirmDialog
          title={`¿Quitar a ${open.member.full_name}?`}
          confirmLabel="Quitar"
          danger
          busy={removing}
          error={removeError}
          onConfirm={() => handleRemove(open.member)}
          onCancel={close}
        >
          Ya no podrá entrar. Todo lo de la casa se queda; las comidas y tareas de las que se encargaba quedarán sin responsable. Su lista de deseos se borrará y habrá que repetir los sorteos de amigo invisible en los que participaba.
        </ConfirmDialog>
      )}
    </div>
  );
}
