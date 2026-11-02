import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@ksojecki/platform-ui/actions';
import { TbSearch } from '@ksojecki/platform-ui/icons';
import type { AddressPoint } from '../api';
import { ROUTING_NS } from '../i18n';

interface Option {
  item: AddressPoint;
  saved: boolean;
}

interface AddressComboboxProps {
  busy: boolean;
  disabled?: boolean;
  history: AddressPoint[];
  input: string;
  onInputChange: (value: string) => void;
  onSelectSaved: (address: string) => void;
  onSelectSuggestion: (suggestion: AddressPoint) => void;
  onSubmit: () => void;
  point: AddressPoint | null;
  suggestions: AddressPoint[];
}

/** Saved addresses first (filtered by the typed text), then remote suggestions. */
function buildOptions({ history, input, point, suggestions }: AddressComboboxProps) {
  const query = input.trim().toLowerCase();
  const showAllSaved = !query || input === point?.address;
  const saved: Option[] = history
    .filter((item) => showAllSaved || item.address.toLowerCase().includes(query))
    .map((item) => ({ item, saved: true }));
  const savedAddresses = new Set(saved.map((option) => option.item.address));
  const remote: Option[] = suggestions
    .filter((item) => !savedAddresses.has(item.address))
    .map((item) => ({ item, saved: false }));
  return { saved, remote };
}

function OptionGroup({
  active,
  heading,
  id,
  offset,
  onChoose,
  options,
}: {
  active: number;
  heading: string;
  id: string;
  offset: number;
  onChoose: (option: Option) => void;
  options: Option[];
}) {
  const { t } = useTranslation(ROUTING_NS);

  if (options.length === 0) {
    return null;
  }

  return (
    <>
      <li className="menu-title" role="presentation">
        {heading}
      </li>
      {options.map((option, index) => (
        <li key={option.item.address} role="presentation">
          <button
            aria-selected={active === offset + index}
            className={active === offset + index ? 'menu-active' : undefined}
            id={`${id}-option-${offset + index}`}
            onClick={() => onChoose(option)}
            onMouseDown={(event) => event.preventDefault()}
            role="option"
            tabIndex={-1}
            type="button"
          >
            {option.item.address}
            {option.saved ? (
              <span className="badge badge-ghost badge-xs">{t('address.saved')}</span>
            ) : null}
          </button>
        </li>
      ))}
    </>
  );
}

function useComboboxState(props: AddressComboboxProps, options: Option[]) {
  const { onSelectSaved, onSelectSuggestion, onSubmit } = props;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const expanded = open && options.length > 0;

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const choose = (option: Option) => {
    close();
    if (option.saved) {
      onSelectSaved(option.item.address);
    } else {
      onSelectSuggestion(option.item);
    }
  };

  const move = (step: number) => {
    setOpen(true);
    setActive((current) => (current + step + options.length) % options.length);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Escape') {
      close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const highlighted = expanded ? options[active] : undefined;
      if (highlighted) {
        choose(highlighted);
      } else {
        setOpen(false);
        onSubmit();
      }
    }
  };

  return {
    active,
    choose,
    close,
    expanded,
    onKeyDown,
    open: () => setOpen(true),
    resetActive: () => setActive(-1),
  };
}

function SearchButton({ busy, disabled, input, onSubmit }: AddressComboboxProps) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <IconButton
      className="join-item"
      disabled={disabled || busy || !input.trim()}
      icon={
        busy ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <TbSearch className="size-5" />
        )
      }
      label={t('address.search')}
      onClick={onSubmit}
      purpose="confirm"
      size="sm"
    />
  );
}

export function AddressCombobox(props: AddressComboboxProps) {
  const { t } = useTranslation(ROUTING_NS);
  const id = useId();
  const { saved, remote } = buildOptions(props);
  const state = useComboboxState(props, [...saved, ...remote]);
  const listId = `${id}-list`;

  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className={`dropdown w-full ${state.expanded ? 'dropdown-open' : ''}`}>
        <div className="join w-full">
          <div className="input input-sm join-item w-full">
            <input
              aria-activedescendant={
                state.expanded && state.active >= 0 ? `${id}-option-${state.active}` : undefined
              }
              aria-autocomplete="list"
              aria-controls={state.expanded ? listId : undefined}
              aria-expanded={state.expanded}
              aria-label={t('address.label')}
              autoComplete="off"
              className="grow"
              disabled={props.disabled}
              id={`${id}-input`}
              onBlur={state.close}
              onChange={(event) => {
                props.onInputChange(event.target.value);
                state.resetActive();
                state.open();
              }}
              onFocus={state.open}
              onKeyDown={state.onKeyDown}
              placeholder={t('address.placeholder')}
              role="combobox"
              type="text"
              value={props.input}
            />
          </div>
          <SearchButton {...props} />
        </div>
        {state.expanded && !props.disabled ? (
          <div
            aria-label={t('address.listLabel')}
            className="dropdown-content menu z-10 mt-1 max-h-72 w-full flex-nowrap overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1 shadow-md"
            id={listId}
            role="listbox"
          >
            <OptionGroup
              active={state.active}
              heading={t('address.saved')}
              id={id}
              offset={0}
              onChoose={state.choose}
              options={saved}
            />
            <OptionGroup
              active={state.active}
              heading={t('address.suggestions')}
              id={id}
              offset={saved.length}
              onChoose={state.choose}
              options={remote}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
