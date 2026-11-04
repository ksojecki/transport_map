import { useTranslation } from 'react-i18next';
import { ConsentBanner, ConsentSettings } from '@ksojecki/platform-ui/overlays';
import { projectConfig } from '../projectConfig';
import { useConsentState } from './ConsentContext';

interface ConsentControlsProps {
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
}

/** Consent banner for undecided visitors and the preferences dialog, whose open state the layout owns. */
export function ConsentControls({ settingsOpen, onSettingsOpenChange }: ConsentControlsProps) {
  const { t } = useTranslation('privacy');
  const { choice, accept, reject } = useConsentState();
  const policyLink = { label: t('policyLink'), to: projectConfig.routes.privacy };

  function save(rum: boolean) {
    if (rum) {
      accept();
    } else {
      reject();
    }
    onSettingsOpenChange(false);
  }

  function acceptAll() {
    accept();
    onSettingsOpenChange(false);
  }

  return (
    <>
      {choice === 'undecided' ? (
        <ConsentBanner
          acceptLabel={t('banner.accept')}
          body={t('banner.body')}
          onAccept={acceptAll}
          onReject={reject}
          onSettings={() => onSettingsOpenChange(true)}
          policyLink={policyLink}
          rejectLabel={t('banner.reject')}
          settingsLabel={t('banner.settings')}
          title={t('banner.title')}
        />
      ) : null}
      <ConsentSettings
        acceptAllLabel={t('settings.acceptAll')}
        closeLabel={t('settings.close')}
        intro={t('settings.intro')}
        necessaryDescription={t('settings.necessaryDescription')}
        necessaryLabel={t('settings.necessary')}
        onAcceptAll={acceptAll}
        onClose={() => onSettingsOpenChange(false)}
        onSave={save}
        open={settingsOpen}
        policyLink={policyLink}
        rumDescription={t('settings.rumDescription')}
        rumEnabled={choice === 'accepted'}
        rumLabel={t('settings.rum')}
        saveLabel={t('settings.save')}
        title={t('settings.title')}
      />
    </>
  );
}
