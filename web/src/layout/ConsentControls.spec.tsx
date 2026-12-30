import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { reactRouter } from '@ksojecki/purpose-ui/react-router';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import { vi } from 'vitest';
import i18n from '../i18n/i18n';
import { projectConfig } from '../projectConfig';
import { ConsentControls } from './ConsentControls';
import { ConsentProvider } from './ConsentContext';

function renderControls(settingsOpen = false) {
  const onSettingsOpenChange = vi.fn<(open: boolean) => void>();
  render(
    <PurposeUIProvider icons={tablerIcons} router={reactRouter}>
      <MemoryRouter>
        <ConsentProvider>
          <ConsentControls
            onSettingsOpenChange={onSettingsOpenChange}
            settingsOpen={settingsOpen}
          />
        </ConsentProvider>
      </MemoryRouter>
    </PurposeUIProvider>,
  );
  return { onSettingsOpenChange };
}

describe('ConsentControls', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });
  beforeEach(() => localStorage.clear());

  it('shows the banner until the visitor decides', () => {
    renderControls();

    expect(screen.getByRole('region', { name: 'Your privacy' })).not.toBeNull();
  });

  it('hides the banner after rejecting optional statistics and stores the decision', () => {
    renderControls();

    fireEvent.click(screen.getByRole('button', { name: 'Reject optional' }));

    expect(screen.queryByRole('region', { name: 'Your privacy' })).toBeNull();
    expect(
      JSON.parse(localStorage.getItem(projectConfig.consentStorageKey) ?? 'null'),
    ).toMatchObject({ rum: false, v: 1 });
  });

  it('hides the banner after accepting and persists the acceptance under the consent key', () => {
    renderControls();

    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));

    expect(screen.queryByRole('region', { name: 'Your privacy' })).toBeNull();
    expect(
      JSON.parse(localStorage.getItem(projectConfig.consentStorageKey) ?? 'null'),
    ).toMatchObject({ rum: true, v: 1 });
  });

  it('asks the layout to open the preferences from the banner', () => {
    const { onSettingsOpenChange } = renderControls();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    expect(onSettingsOpenChange).toHaveBeenCalledWith(true);
  });

  it('does not show the banner again once a decision is stored', () => {
    localStorage.setItem(
      projectConfig.consentStorageKey,
      JSON.stringify({ at: new Date().toISOString(), rum: false, v: 1 }),
    );
    renderControls();

    expect(screen.queryByRole('region', { name: 'Your privacy' })).toBeNull();
  });
});
