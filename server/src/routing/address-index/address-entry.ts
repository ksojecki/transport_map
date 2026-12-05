/** One searchable place. `housenumber` is empty for streets and places. */
export type AddressEntry = {
  kind: 'address' | 'street' | 'place';
  /** Street, or the place name for addresses in streetless villages. */
  street: string;
  housenumber: string;
  city: string;
  latitude: number;
  longitude: number;
};

export function formatAddress(entry: AddressEntry): string {
  const line = [entry.street, entry.housenumber].filter(Boolean).join(' ');
  return [line, entry.city === line ? '' : entry.city].filter(Boolean).join(', ');
}
