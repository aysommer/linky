import { Button } from '../../controls/button';
import { Dialog } from '../../controls/dialog';
import '../../controls/form';
import type { ThemePreference } from '../../types/theme';
import { BackupActions } from './BackupActions';

import './settings.css';

type SettingsProps = {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
};

export function Settings({ theme, onThemeChange }: SettingsProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button />}>Settings</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Viewport className="dialog-viewport">
          <Dialog.Popup className="dialog-popup settings-window">
            <header className="dialog-header settings-header">
              <Dialog.Title className="dialog-title">Settings</Dialog.Title>
            </header>
            <div className="dialog-body settings-body">
              <section className="settings-card" aria-labelledby="appearance-heading">
                <header className="settings-card-header">
                  <h2 id="appearance-heading">Appearance</h2>
                </header>
                <div className="settings-row">
                  <div>
                    <label className="form-label" htmlFor="theme-preference">Theme</label>
                    <p id="theme-description" className="settings-description">
                      Follow your device or choose light or dark.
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
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </div>
              </section>
              <BackupActions />
            </div>
            <footer className="dialog-footer">
              <Dialog.Close render={<Button variant="primary" />}>Done</Dialog.Close>
            </footer>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
