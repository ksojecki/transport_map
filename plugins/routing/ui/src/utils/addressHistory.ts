import type { AddressPoint } from '../api';

export const ADDRESS_HISTORY_KEY = 'gdansk-transit-addresses';
export const LEGACY_ADDRESS_KEY = 'gdansk-transit-start';

const sameAddress = (a: string, b: string) =>
  a.toLocaleLowerCase('pl-PL') === b.toLocaleLowerCase('pl-PL');

export function isValidAddress(point: unknown): point is AddressPoint {
  const candidate = point as Partial<AddressPoint> | null | undefined;
  return (
    typeof candidate?.address === 'string' &&
    candidate.address.trim() !== '' &&
    Number.isFinite(candidate.latitude) &&
    candidate.latitude! >= -90 &&
    candidate.latitude! <= 90 &&
    Number.isFinite(candidate.longitude) &&
    candidate.longitude! >= -180 &&
    candidate.longitude! <= 180
  );
}

/** Reads the history and migrates the legacy single-address key into it. */
export function readAddressHistory(): AddressPoint[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ADDRESS_HISTORY_KEY) ?? '[]');
    const history = Array.isArray(stored) ? stored.filter(isValidAddress) : [];
    const legacy: unknown = JSON.parse(localStorage.getItem(LEGACY_ADDRESS_KEY) ?? 'null');

    if (
      isValidAddress(legacy) &&
      !history.some((item) => sameAddress(item.address, legacy.address))
    ) {
      history.unshift(legacy);
    }

    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify(history));
    localStorage.removeItem(LEGACY_ADDRESS_KEY);
    return history;
  } catch {
    return [];
  }
}

/** Moves the address to the front of the history and returns the new list. */
export function saveAddress(point: AddressPoint): AddressPoint[] {
  const next = [
    point,
    ...readAddressHistory().filter((item) => !sameAddress(item.address, point.address)),
  ];

  try {
    localStorage.setItem(ADDRESS_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // The address stays usable for this session when storage is unavailable.
  }

  return next;
}
