import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { searchAddresses, suggestAddresses, type AddressPoint } from '../api';
import { isValidAddress, readAddressHistory, saveAddress } from './addressHistory';

export type AddressStatus =
  | { type: 'initial' }
  | { type: 'searching' }
  | { type: 'selected'; mode: 'set' | 'restored'; address: string }
  | { type: 'notFound' }
  | { type: 'error'; error: unknown };

export const SUGGESTION_DELAY_MS = 500;
const MIN_QUERY_LENGTH = 4;

function initialState() {
  const history = readAddressHistory();
  const restored = history[0] ?? null;
  const status: AddressStatus = restored
    ? { type: 'selected', mode: 'restored', address: restored.address }
    : { type: 'initial' };
  return { history, point: restored, status };
}

type Lookup = { found: AddressPoint } | { found?: undefined; status: AddressStatus };

/** Debounced address suggestions for the address input; typing never triggers a search. */
function useSuggestions(initialInput: string) {
  const [input, setInput] = useState(initialInput);
  const [query, setQuery] = useState('');
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const suggestionsQuery = useQuery({
    queryKey: ['transport-heat-map', 'address-suggestions', query],
    queryFn: ({ signal }) => suggestAddresses(query, signal),
    enabled: query.length >= MIN_QUERY_LENGTH && query === input.trim(),
    staleTime: 60 * 1000,
    retry: false,
  });

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'address-suggestions'] });
  }, [queryClient]);

  useEffect(() => cancel, [cancel]);

  const schedule = useCallback(
    (value: string) => {
      cancel();
      const trimmed = value.trim();
      if (trimmed.length >= MIN_QUERY_LENGTH) {
        timer.current = setTimeout(() => {
          setQuery(trimmed);
        }, SUGGESTION_DELAY_MS);
      } else {
        setQuery('');
      }
    },
    [cancel],
  );

  const begin = useCallback(() => {
    cancel();
  }, [cancel]);

  const changeInput = (value: string) => {
    setInput(value);
    schedule(value);
  };

  return {
    begin,
    cancel,
    changeInput,
    input,
    setInput,
    suggestions: (query === input.trim() ? (suggestionsQuery.data ?? []) : []).filter(
      isValidAddress,
    ),
  };
}

async function lookupAddress(address: string, signal: AbortSignal): Promise<Lookup> {
  try {
    const found = (await searchAddresses(address, signal))[0];
    return isValidAddress(found) ? { found } : { status: { type: 'notFound' } };
  } catch (error) {
    return { status: { type: 'error', error } };
  }
}

/** Explicit "set address" lookup; cancelling it or starting another discards the pending result. */
function useAddressLookup(onOutcome: (outcome: Lookup) => void) {
  const pending = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);
  const start = useCallback(
    (address: string) => {
      const controller = new AbortController();
      pending.current = controller;
      const settle = async () => {
        const outcome = await lookupAddress(address, controller.signal);
        if (pending.current === controller) {
          pending.current = null;
          onOutcome(outcome);
        }
      };
      void settle();
    },
    [onOutcome],
  );
  return { cancel, start };
}

/** The chosen address, its lookup status and the saved-address history. */
function useAddressState(
  initial: ReturnType<typeof initialState>,
  setInput: (value: string) => void,
) {
  const [history, setHistory] = useState(initial.history);
  const [point, setPoint] = useState<AddressPoint | null>(initial.point);
  const [status, setStatus] = useState<AddressStatus>(initial.status);
  const [busy, setBusy] = useState(false);

  const select = useCallback(
    (next: AddressPoint, mode: 'set' | 'restored') => {
      setPoint({ ...next });
      setInput(next.address);
      setStatus({ type: 'selected', mode, address: next.address });
    },
    [setInput],
  );

  const finish = useCallback(
    (outcome: Lookup) => {
      setBusy(false);
      if (outcome.found) {
        setHistory(saveAddress(outcome.found));
        select(outcome.found, 'set');
      } else {
        setStatus(outcome.status);
      }
    },
    [select],
  );

  return { busy, finish, history, point, select, setBusy, setStatus, status };
}

/** Address entry, suggestions, explicit "set address" lookup and the saved-address history. */
export function useAddressPicker() {
  const [initial] = useState(initialState);
  const { begin, cancel, changeInput, input, setInput, suggestions } = useSuggestions(
    initial.point?.address ?? '',
  );
  const { busy, finish, history, point, select, setBusy, setStatus, status } = useAddressState(
    initial,
    setInput,
  );
  const { cancel: cancelLookup, start: startLookup } = useAddressLookup(finish);

  const submit = useCallback(() => {
    const address = input.trim();
    if (!address) {
      return;
    }

    begin();
    cancelLookup();
    setBusy(true);
    setStatus({ type: 'searching' });
    const known = [...suggestions, ...history].find((item) => item.address === address);
    if (known) {
      finish({ found: known });
    } else {
      startLookup(address);
    }
  }, [begin, cancelLookup, finish, history, input, setBusy, setStatus, startLookup, suggestions]);

  const selectSaved = useCallback(
    (address: string) => {
      const saved = readAddressHistory().find((item) => item.address === address);
      if (saved) {
        cancel();
        cancelLookup();
        setBusy(false);
        select(saved, 'restored');
      }
    },
    [cancel, cancelLookup, select, setBusy],
  );

  const selectSuggestion = useCallback(
    (suggestion: AddressPoint) => {
      cancel();
      cancelLookup();
      finish({ found: suggestion });
    },
    [cancel, cancelLookup, finish],
  );

  return {
    busy,
    changeInput,
    history,
    input,
    point,
    selectSaved,
    selectSuggestion,
    status,
    submit,
    suggestions,
  };
}
