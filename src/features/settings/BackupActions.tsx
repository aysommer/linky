import { useRef, useState } from 'react';
import { Flex, Heading, Text } from '@chakra-ui/react';

import { Button } from '../../controls/button';
import { parseBackup, serializeBackup } from '../../data/relationship-backup';
import { useRelationshipStore } from '../../data/relationship-store';
import type { Person } from '../../types/relationships';

type ImportState =
  | { kind: 'reading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; name: string; people: Person[] }
  | { kind: 'imported'; count: number };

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

function relationshipCount(count: number) {
  return `${count} ${count === 1 ? 'relationship' : 'relationships'}`;
}

export function BackupActions() {
  const [backup, setBackup] = useState<ImportState | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const pendingRead = useRef(0);

  async function readBackup(file: File) {
    const readId = ++pendingRead.current;
    setBackup({ kind: 'reading' });

    try {
      const contents = await file.text().catch(() => {
        throw new Error('The file could not be read. Choose the backup again.');
      });
      if (readId === pendingRead.current) {
        setBackup({ kind: 'ready', name: file.name, people: parseBackup(contents) });
      }
    } catch (failure) {
      if (readId === pendingRead.current) {
        setBackup({
          kind: 'error',
          message: failure instanceof Error ? failure.message : 'Choose a valid Linky backup.',
        });
      }
    }
  }

  function importBackup(people: Person[]) {
    useRelationshipStore.getState().replacePeople(people);
    setBackup({ kind: 'imported', count: people.length });
    importButton.current?.focus();
  }

  return (
    <section className="settings-card" aria-labelledby="backup-heading">
      <header className="settings-card-header">
        <Heading id="backup-heading" as="h2" size="md">Backup &amp; restore</Heading>
      </header>
      <div className="settings-row">
        <div>
          <Heading as="h3" size="sm">Export backup</Heading>
          <Text className="settings-description">Download all relationships as a JSON file.</Text>
        </div>
        <Button variant="outline" size="sm" onClick={exportBackup}>Export JSON</Button>
      </div>
      <div className="settings-row">
        <div>
          <Heading as="h3" size="sm">Restore backup</Heading>
          <Text className="settings-description">Replace the current graph with a Linky JSON backup.</Text>
        </div>
        <Button ref={importButton} variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
          Import JSON
        </Button>
        <input
          ref={fileInput}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void readBackup(file);
          }}
        />
      </div>
      {backup && (
        <div className="settings-import">
          {backup.kind === 'error' && <Text role="alert">{backup.message}</Text>}
          {backup.kind === 'reading' && <Text role="status">Reading backup...</Text>}
          {backup.kind === 'imported' && <Text role="status">Imported {relationshipCount(backup.count)}.</Text>}
          {backup.kind === 'ready' && (
            <>
              <Text role="status">
                <strong>{backup.name}</strong> contains {relationshipCount(backup.people.length)}.
                Replacing the graph will remove all current relationships.
              </Text>
              <Flex gap="2" wrap="wrap" justify="flex-end">
                <Button variant="outline" size="sm" onClick={() => {
                  setBackup(null);
                  importButton.current?.focus();
                }}>Cancel</Button>
                <Button colorPalette="red" size="sm" onClick={() => importBackup(backup.people)}>
                  Replace graph
                </Button>
              </Flex>
            </>
          )}
        </div>
      )}
    </section>
  );
}
