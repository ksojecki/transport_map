import { useTranslation } from 'react-i18next';
import type { AddressPoint } from '../api';
import { ROUTING_NS } from '../i18n';
import { AddressCombobox } from './AddressCombobox';

export interface AddressPanelProps {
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

export function AddressPanel(combobox: AddressPanelProps) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">{t('address.title')}</span>
      <AddressCombobox {...combobox} />
    </div>
  );
}
