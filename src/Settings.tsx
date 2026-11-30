import { Button, Field, NativeSelect, Popover, Portal, Stack } from '@chakra-ui/react';

import { exportBackup } from './BackupActions';
import type { ThemePreference } from './system-theme';

type SettingsProps = {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
};

export function Settings({ theme, onThemeChange }: SettingsProps) {
  return (
    <Popover.Root positioning={{ placement: 'bottom-end' }}>
      <Popover.Trigger asChild>
        <Button size="sm" variant="outline">Settings</Button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content>
            <Popover.Header><Popover.Title>Settings</Popover.Title></Popover.Header>
            <Popover.Body>
              <Stack gap="4">
                <Field.Root>
                  <Field.Label htmlFor="theme-preference">Appearance</Field.Label>
                  <NativeSelect.Root>
                    <NativeSelect.Field id="theme-preference" value={theme} onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'system' || value === 'light' || value === 'dark') onThemeChange(value);
                    }}>
                      <option value="system">System</option>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </NativeSelect.Field>
                    <NativeSelect.Indicator />
                  </NativeSelect.Root>
                </Field.Root>
                <Button variant="outline" onClick={exportBackup}>Export JSON</Button>
              </Stack>
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}
