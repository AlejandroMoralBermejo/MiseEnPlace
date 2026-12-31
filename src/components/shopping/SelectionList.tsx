import { PhotoThumb } from '@/components/PhotoThumb';
import { cardClass } from '@/components/ui';
import { formatQuantity } from '@/lib/format';
import { selectionState, type SelectionState, type StoreGroup } from '@/lib/shopping';
import { StoreTag } from './StoreTag';

const checkboxClass = 'h-6 w-6 flex-none accent-primary';

function GroupCheckbox({ state, label, onChange }: { state: SelectionState; label: string; onChange: () => void }) {
  return (
    <input
      type="checkbox"
      checked={state === 'all'}
      // "Some selected" only exists as a DOM property.
      ref={(input) => {
        if (input) input.indeterminate = state === 'some';
      }}
      onChange={onChange}
      aria-label={label}
      className={checkboxClass}
    />
  );
}

/** The pending list while selecting: a box for everything, one per store and one per item. */
export function SelectionList({
  groups,
  selected,
  onToggle,
}: {
  groups: StoreGroup[];
  selected: ReadonlySet<number>;
  onToggle: (ids: number[]) => void;
}) {
  const allIds = groups.flatMap((group) => group.items.map((item) => item.id));
  const allLabel = `Seleccionar todo (${allIds.length})`;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border border-primary bg-surface px-3 font-bold text-primary">
        <GroupCheckbox state={selectionState(selected, allIds)} label={allLabel} onChange={() => onToggle(allIds)} />
        {allLabel}
      </label>
      {groups.map((group) => {
        const ids = group.items.map((item) => item.id);
        const label = group.store ? `Seleccionar todo lo de ${group.store.name}` : 'Seleccionar todo lo que está sin tienda';
        return (
          <div key={group.store?.id ?? 'none'} className={`${cardClass} overflow-hidden`}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5">
              <GroupCheckbox state={selectionState(selected, ids)} label={label} onChange={() => onToggle(ids)} />
              <span className="flex min-w-0 flex-1">
                <StoreTag store={group.store} />
              </span>
              <span className="text-sm text-muted">{ids.length}</span>
            </label>
            <ul>
              {group.items.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center gap-1 border-t border-soft ${selected.has(item.id) ? 'bg-tint' : ''}`}
                >
                  <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={() => onToggle([item.id])}
                      aria-label={`Seleccionar ${item.ingredient_name}`}
                      className={checkboxClass}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-semibold leading-tight">{item.ingredient_name}</span>
                      <span className="truncate text-sm text-muted">
                        {[formatQuantity(item.quantity, item.unit), item.notes].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </label>
                  {/* Outside the label, so looking at the photo does not tick the item. */}
                  {item.photo_id && (
                    <span className="flex flex-none py-0.5 pr-3">
                      <PhotoThumb id={item.photo_id} name={item.ingredient_name} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
