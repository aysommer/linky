import { Button } from '../../controls/button';
import { desktopVersion } from '../../data/platform-storage';
import { useTranslation } from '../../i18n/context';
import type { MessageKey } from '../../i18n/en';
import type { PwaUpdate } from './usePwaUpdate';

const STATUS_MESSAGES: Record<PwaUpdate['status'], MessageKey> = {
  initializing: 'pwaInitializing',
  unavailable: 'pwaUnavailable',
  idle: 'pwaDescription',
  checking: 'pwaChecking',
  current: 'pwaCurrent',
  available: 'pwaAvailable',
  applying: 'pwaApplying',
  error: 'pwaUpdateError',
};

export function PwaUpdateSettings({ status, check, apply }: PwaUpdate) {
  const t = useTranslation();
  const version = desktopVersion();
  const available = status === 'available' || status === 'applying';

  return (
    <section className="settings-card" aria-labelledby="pwa-update-heading">
      <header className="settings-card-header">
        <h2 id="pwa-update-heading">{t('pwaUpdates')}</h2>
      </header>
      <div className="settings-row">
        <div>
          {version === undefined ? null : <p className="settings-description">{t('installedVersion', { version })}</p>}
          <p className="settings-description" role="status">{t(version === undefined ? STATUS_MESSAGES[status] : 'desktopUpdatesUnavailable')}</p>
        </div>
        {available ? (
          <Button variant="primary" disabled={status === 'applying'} onClick={() => void apply()}>
            {t('pwaApplyUpdate')}
          </Button>
        ) : (
          <Button
            disabled={status === 'initializing' || status === 'checking' || status === 'unavailable'}
            onClick={() => void check()}
          >
            {t('pwaCheckUpdates')}
          </Button>
        )}
      </div>
    </section>
  );
}
