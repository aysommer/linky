import { Button } from '../../controls/button';
import { Dialog } from '../../controls/dialog';
import '../../controls/form';
import { useTranslation } from '../../i18n/context';
import type { Language } from '../../i18n/language';
import type { ThemePreference } from '../../types/theme';
import { PwaUpdateSettings } from '../pwa/PwaUpdateSettings';
import type { PwaUpdate } from '../pwa/usePwaUpdate';
import { BackupActions } from './BackupActions';

import './settings.css';

type SettingsProps = {
  theme: ThemePreference;
  pwaUpdate: PwaUpdate;
  language: Language;
  onLanguageChange: (language: Language) => void;
  onThemeChange: (theme: ThemePreference) => void;
};

export function Settings({ theme, language, pwaUpdate, onThemeChange, onLanguageChange }: SettingsProps) {
  const t = useTranslation();
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button />}>{t('settings')}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Viewport className="dialog-viewport">
          <Dialog.Popup className="dialog-popup settings-window">
            <header className="dialog-header settings-header">
              <Dialog.Title className="dialog-title">{t('settings')}</Dialog.Title>
            </header>
            <div className="dialog-body settings-body">
              <section className="settings-card" aria-labelledby="appearance-heading">
                <header className="settings-card-header">
                  <h2 id="appearance-heading">{t('appearance')}</h2>
                </header>
                <div className="settings-row">
                  <div>
                    <label className="form-label" htmlFor="theme-preference">{t('theme')}</label>
                    <p id="theme-description" className="settings-description">
                      {t('themeDescription')}
                    </p>
                  </div>
                  <select
                    className="form-input form-select settings-theme"
                    id="theme-preference"
                    aria-describedby="theme-description"
                    value={theme}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'system' || value === 'light' || value === 'dark') onThemeChange(value);
                    }}
                  >
                    <option value="system">{t('themeSystem')}</option>
                    <option value="light">{t('themeLight')}</option>
                    <option value="dark">{t('themeDark')}</option>
                  </select>
                </div>
                <div className="settings-row">
                  <div>
                    <label className="form-label" htmlFor="language-preference">{t('language')}</label>
                  </div>
                  <select
                    className="form-input form-select settings-theme"
                    id="language-preference"
                    value={language}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'en' || value === 'ru') onLanguageChange(value);
                    }}
                  >
                    <option value="en" lang="en">{t('english')}</option>
                    <option value="ru" lang="ru">{t('russian')}</option>
                  </select>
                </div>
              </section>
              <PwaUpdateSettings {...pwaUpdate} />
              <BackupActions />
            </div>
            <footer className="dialog-footer">
              <Dialog.Close render={<Button variant="primary" />}>{t('done')}</Dialog.Close>
            </footer>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
