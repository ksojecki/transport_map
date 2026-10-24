import { useCallback, useEffect, useRef, useState } from 'react';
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

async function lookup(
  address: string,
  known: AddressPoint | undefined,
  signal: AbortSignal,
): Promise<Lookup> {
  if (known) {
    return { found: known };
  }

  try {
    const found = (await searchAddresses(address, signal))[0];
    return isValidAddress(found) ? { found } : { status: { type: 'notFound' } };
  } catch (error) {
    return { status: { type: 'error', error } };
  }
}

/** Debounced Photon suggestions for the address input. */
function useSuggestions(initialInput: string) {
  const [input, setInput] = useState(initialInput);
  const [suggestions, setSuggestions] = useState<AddressPoint[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | undefined>(undefined);

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    controller.current?.abort();
    controller.current = undefined;
  }, []);

  useEffect(() => cancel, [cancel]);

  const request = useCallback((query: string) => {
    const current = new AbortController();
    controller.current = current;
    suggestAddresses(query, current.signal)
      .then((results) =>
        current.signal.aborted ? undefined : setSuggestions(results.filter(isValidAddress)),
      )
      .catch(() => {
        // Suggestions are optional; the explicit search remains available.
      });
  }, []);

  const schedule = useCallback(
    (value: string) => {
      cancel();
      setSuggestions([]);
      const query = value.trim();
      if (query.length >= MIN_QUERY_LENGTH) {
        timer.current = setTimeout(() => request(query), SUGGESTION_DELAY_MS);
      }
    },
    [cancel, request],
  );

  const begin = useCallback(() => {
    cancel();
    const current = new AbortController();
    controller.current = current;
    return current;
  }, [cancel]);

  const changeInput = (value: string) => {
    setInput(value);
    schedule(value);
  };

  return { begin, cancel, changeInput, input, setInput, suggestions };
}

/** Address entry, suggestions, explicit "set address" lookup and the saved-address history. */
// oxlint-disable-next-line max-lines-per-function -- One hook owns the address state machine.
export function useAddressPicker() {
  const [initial] = useState(initialState);
  const [history, setHistory] = useState(initial.history);
  const [point, setPoint] = useState<AddressPoint | null>(initial.point);
  const [status, setStatus] = useState<AddressStatus>(initial.status);
  const [busy, setBusy] = useState(false);
  const { begin, cancel, changeInput, input, setInput, suggestions } = useSuggestions(
    initial.point?.address ?? '',
  );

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

  const submit = useCallback(async () => {
    const address = input.trim();
    if (!address) {
      return;
    }

    const current = begin();
    setBusy(true);
    setStatus({ type: 'searching' });
    const known = [...suggestions, ...history].find((item) => item.address === address);
    const outcome = await lookup(address, known, current.signal);
    if (!current.signal.aborted) {
      finish(outcome);
    }
  }, [begin, finish, history, input, suggestions]);

  const selectSaved = useCallback(
    (address: string) => {
      const saved = readAddressHistory().find((item) => item.address === address);
      if (saved) {
        cancel();
        setBusy(false);
        select(saved, 'restored');
      }
    },
    [cancel, select],
  );

  const selectSuggestion = useCallback(
    (suggestion: AddressPoint) => {
      cancel();
      finish({ found: suggestion });
    },
    [cancel, finish],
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
