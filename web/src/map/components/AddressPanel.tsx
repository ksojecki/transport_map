import { useTranslation } from 'react-i18next';
import { Button } from '@ksojecki/platform-ui/actions';
import { Heading } from '@ksojecki/platform-ui/typography';
import type { AddressPoint } from '../api';
import { MAP_NS } from '../i18n';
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

export function AddressPanel({ busy, disabled, ...combobox }: AddressPanelProps) {
  const { t } = useTranslation(MAP_NS);

  return (
    <div className="grid gap-2">
      <Heading level={2} size="label">
        {t('address.title')}
      </Heading>
      <AddressCombobox {...combobox} disabled={disabled} />
      <Button
        disabled={disabled || !combobox.input.trim()}
        fullWidth
        isLoading={busy}
        onClick={combobox.onSubmit}
        size="sm"
        tone="primary"
      >
        {t('address.submit')}
      </Button>
    </div>
  );
}
