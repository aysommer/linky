import { useRef, useState } from 'react';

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
        <h2 id="backup-heading">Backup &amp; restore</h2>
      </header>
      <div className="settings-row">
        <div>
          <h3>Export backup</h3>
          <p className="settings-description">Download all relationships as a JSON file.</p>
        </div>
        <Button variant="outline" onClick={exportBackup}>Export JSON</Button>
      </div>
      <div className="settings-row">
        <div>
          <h3>Restore backup</h3>
          <p className="settings-description">Replace the current graph with a Linky JSON backup.</p>
        </div>
        <Button ref={importButton} variant="outline" onClick={() => fileInput.current?.click()}>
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
          {backup.kind === 'error' && <p role="alert">{backup.message}</p>}
          {backup.kind === 'reading' && <p role="status">Reading backup...</p>}
          {backup.kind === 'imported' && <p role="status">Imported {relationshipCount(backup.count)}.</p>}
          {backup.kind === 'ready' && (
            <>
              <p role="status">
                <strong>{backup.name}</strong> contains {relationshipCount(backup.people.length)}.
                Replacing the graph will remove all current relationships.
              </p>
              <div className="settings-import-actions">
                <Button variant="outline" onClick={() => {
                  setBackup(null);
                  importButton.current?.focus();
                }}>Cancel</Button>
                <Button variant="danger" onClick={() => importBackup(backup.people)}>
                  Replace graph
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
