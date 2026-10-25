import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { searchAddresses, suggestAddresses, type AddressPoint } from '../api';
import { isValidAddress, readAddressHistory, saveAddress } from '../utils/addressHistory';

export type AddressStatus =
  | { type: 'initial' }
  | { type: 'searching' }
  | { type: 'selected'; mode: 'set' | 'restored'; address: string }
  | { type: 'notFound' }
  | { type: 'error'; error: unknown };

export const SUGGESTION_DELAY_MS = 350;
const MIN_QUERY_LENGTH = 3;

function initialState() {
  const history = readAddressHistory();
  const restored = history[0] ?? null;
  const status: AddressStatus = restored
    ? { type: 'selected', mode: 'restored', address: restored.address }
    : { type: 'initial' };
  return { history, point: restored, status };
}

type Lookup = { found: AddressPoint } | { found?: undefined; status: AddressStatus };

/** Debounced Photon suggestions for the address input. */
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

/** Address entry, suggestions, explicit "set address" lookup and the saved-address history. */
// oxlint-disable-next-line max-lines-per-function, max-statements -- One hook owns the address state machine.
export function useAddressPicker() {
  const [initial] = useState(initialState);
  const [history, setHistory] = useState(initial.history);
  const [point, setPoint] = useState<AddressPoint | null>(initial.point);
  const [status, setStatus] = useState<AddressStatus>(initial.status);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const [submitted, setSubmitted] = useState<{ address: string; nonce: number } | null>(null);
  const searchNonce = useRef(0);
  const { begin, cancel, changeInput, input, setInput, suggestions } = useSuggestions(
    initial.point?.address ?? '',
  );
  const searchQuery = useQuery({
    queryKey: ['transport-heat-map', 'address-search', submitted?.address, submitted?.nonce],
    queryFn: async ({ signal }) => {
      try {
        const found = (await searchAddresses(submitted!.address, signal))[0];
        return isValidAddress(found) ? { found } : { status: { type: 'notFound' as const } };
      } catch (error) {
        return { status: { type: 'error' as const, error } };
      }
    },
    enabled: submitted !== null,
    retry: false,
  });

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

  useEffect(() => {
    if (searchQuery.data && submitted) {
      // oxlint-disable-next-line react/set-state-in-effect -- Apply the completed query to address state.
      finish(searchQuery.data);
      setSubmitted(null);
    }
  }, [finish, searchQuery.data, submitted]);

  const submit = useCallback(() => {
    const address = input.trim();
    if (!address) {
      return;
    }

    begin();
    void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'address-search'] });
    setSubmitted(null);
    setBusy(true);
    setStatus({ type: 'searching' });
    const known = [...suggestions, ...history].find((item) => item.address === address);
    if (known) {
      finish({ found: known });
    } else {
      setSubmitted({ address, nonce: ++searchNonce.current });
    }
  }, [begin, finish, history, input, queryClient, suggestions]);

  const selectSaved = useCallback(
    (address: string) => {
      const saved = readAddressHistory().find((item) => item.address === address);
      if (saved) {
        cancel();
        void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'address-search'] });
        setSubmitted(null);
        setBusy(false);
        select(saved, 'restored');
      }
    },
    [cancel, queryClient, select],
  );

  const selectSuggestion = useCallback(
    (suggestion: AddressPoint) => {
      cancel();
      void queryClient.cancelQueries({ queryKey: ['transport-heat-map', 'address-search'] });
      setSubmitted(null);
      finish({ found: suggestion });
    },
    [cancel, finish, queryClient],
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
