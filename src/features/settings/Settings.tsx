import { Heading, Portal, Text } from '@chakra-ui/react';

import { Button } from '../../controls/button';
import { Dialog } from '../../controls/dialog';
import { Field, NativeSelect } from '../../controls/form';
import type { ThemePreference } from '../../types/theme';
import { BackupActions } from './BackupActions';

import './settings.css';

type SettingsProps = {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
};

export function Settings({ theme, onThemeChange }: SettingsProps) {
  return (
    <Dialog.Root placement="center" scrollBehavior="inside" lazyMount unmountOnExit>
      <Dialog.Trigger asChild>
        <Button size="sm" variant="outline">Settings</Button>
      </Dialog.Trigger>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content className="settings-window">
            <Dialog.Header className="settings-header">
              <Dialog.Title>Settings</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body className="settings-body">
              <section className="settings-card" aria-labelledby="appearance-heading">
                <header className="settings-card-header">
                  <Heading id="appearance-heading" as="h2" size="md">Appearance</Heading>
                </header>
                <Field.Root className="settings-row">
                  <div>
                    <Field.Label htmlFor="theme-preference">Theme</Field.Label>
                    <Text id="theme-description" className="settings-description">
                      Follow your device or choose light or dark.
                    </Text>
                  </div>
                  <NativeSelect.Root className="settings-theme" size="sm">
                    <NativeSelect.Field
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
                    </NativeSelect.Field>
                    <NativeSelect.Indicator />
                  </NativeSelect.Root>
                </Field.Root>
              </section>
              <BackupActions />
            </Dialog.Body>
            <Dialog.Footer className="settings-footer">
              <Dialog.CloseTrigger asChild>
                <Button size="sm">Done</Button>
              </Dialog.CloseTrigger>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
