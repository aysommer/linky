import { useRef, useState } from 'react';
import { Button, Dialog, Field, Flex, Portal, Stack } from '@chakra-ui/react';

import { parseBackup, serializeBackup } from './relationship-backup';
import { useRelationshipStore } from './relationship-store';
import type { Person } from './relationships';

export function BackupActions() {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [reading, setReading] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingRead = useRef(0);

  function changeOpen(nextOpen: boolean) {
    pendingRead.current += 1;
    setOpen(nextOpen);
    setPeople(null);
    setError('');
    setReading(false);
    if (nextOpen) setStatus('');
  }

  async function readBackup(file: File | undefined) {
    const readId = ++pendingRead.current;
    setPeople(null);
    setError('');
    setReading(Boolean(file));
    if (!file) return;

    try {
      const contents = await file.text().catch(() => {
        throw new Error('The file could not be read. Choose the backup again.');
      });
      if (readId === pendingRead.current) setPeople(parseBackup(contents));
    } catch (failure) {
      if (readId === pendingRead.current) {
        setError(failure instanceof Error ? failure.message : 'Choose a valid Linky backup.');
      }
    } finally {
      if (readId === pendingRead.current) setReading(false);
    }
  }

  function exportBackup() {
    const content = serializeBackup(useRelationshipStore.getState().people);
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'linky-backup.json';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importBackup() {
    if (!people) return;
    useRelationshipStore.getState().replacePeople(people);
    changeOpen(false);
    setStatus(`Imported ${people.length} ${people.length === 1 ? 'relationship' : 'relationships'}.`);
  }

  return (
    <Flex gap="2" wrap="wrap" role="group" aria-label="Graph backup">
      <Button ref={importButton} variant="ghost" size="sm" onClick={() => changeOpen(true)}>
        Import JSON
      </Button>
      <Button variant="outline" size="sm" onClick={exportBackup}>Export JSON</Button>
      <span className="visually-hidden" role="status">{status}</span>
      <Dialog.Root
        open={open}
        placement="center"
        size="sm"
        scrollBehavior="inside"
        initialFocusEl={() => fileInput.current}
        finalFocusEl={() => importButton.current}
        onOpenChange={({ open: nextOpen }) => changeOpen(nextOpen)}
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header><Dialog.Title>Import JSON</Dialog.Title></Dialog.Header>
              <Dialog.Body>
                <Stack gap="3">
                  <Dialog.Description>The backup will replace all current relationships.</Dialog.Description>
                  <Field.Root invalid={Boolean(error)}>
                    <Field.Label htmlFor="backup-file">Linky backup</Field.Label>
                    <input
                      ref={fileInput}
                      id="backup-file"
                      className="backup-file"
                      type="file"
                      accept=".json,application/json"
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'backup-error' : undefined}
                      onChange={(event) => {
                        void readBackup(event.currentTarget.files?.[0]);
                        event.currentTarget.value = '';
                      }}
                    />
                    {error && <Field.ErrorText id="backup-error" role="alert">{error}</Field.ErrorText>}
                  </Field.Root>
                  <div role="status">
                    {reading && 'Reading backup...'}
                    {people && `${people.length} ${people.length === 1 ? 'relationship' : 'relationships'} ready to import.`}
                  </div>
                </Stack>
              </Dialog.Body>
              <Dialog.Footer flexWrap="wrap">
                <Button variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
                <Button disabled={!people || reading} onClick={importBackup}>Replace graph</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Flex>
  );
}
