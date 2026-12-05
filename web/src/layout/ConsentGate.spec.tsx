import { fireEvent, render, screen } from '@testing-library/react';
import i18n from '../i18n/i18n';
import { projectConfig } from '../projectConfig';
import { ConsentGate } from './ConsentGate';
import { ConsentProvider, useConsentState } from './ConsentContext';

function Decide() {
  const { reject } = useConsentState();
  return <button onClick={reject}>decide</button>;
}

function renderGate() {
  render(
    <ConsentProvider>
      <Decide />
      <ConsentGate>
        <p>map</p>
      </ConsentGate>
    </ConsentProvider>,
  );
}

describe('ConsentGate', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });
  beforeEach(() => localStorage.clear());

  it('keeps the content inert behind a notice until a choice is made', () => {
    renderGate();

    expect(screen.getByText('map').closest('[inert]')).not.toBeNull();
    expect(screen.getByText('One step before the map')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'decide' }));

    expect(screen.getByText('map').closest('[inert]')).toBeNull();
    expect(screen.queryByText('One step before the map')).toBeNull();
  });

  it('renders the content when a choice is already stored', () => {
    localStorage.setItem(
      projectConfig.consentStorageKey,
      JSON.stringify({ v: 1, rum: false, at: '2026-01-01T00:00:00.000Z' }),
    );
    renderGate();

    expect(screen.getByText('map')).not.toBeNull();
  });
});
