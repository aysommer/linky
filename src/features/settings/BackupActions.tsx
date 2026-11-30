import { useRef, useState } from 'react';

import { Button } from '../../controls/button';
import { BackupError, parseBackup, serializeBackup } from '../../data/relationship-backup';
import { useRelationshipStore } from '../../data/relationship-store';
import { useTranslation } from '../../i18n/context';
import type { Person } from '../../types/relationships';

type ImportState =
  | { kind: 'reading' }
  | { kind: 'error'; error: BackupError }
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

export function BackupActions() {
  const t = useTranslation();
  const [backup, setBackup] = useState<ImportState | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const pendingRead = useRef(0);

  async function readBackup(file: File) {
    const readId = ++pendingRead.current;
    setBackup({ kind: 'reading' });

    try {
      const contents = await file.text().catch(() => {
        throw new BackupError('backupErrorRead');
      });
      if (readId === pendingRead.current) {
        setBackup({ kind: 'ready', name: file.name, people: parseBackup(contents) });
      }
    } catch (failure) {
      if (readId === pendingRead.current) {
        setBackup({
          kind: 'error',
          error: failure instanceof BackupError ? failure : new BackupError('backupErrorUnknown'),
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
        <h2 id="backup-heading">{t('backupRestore')}</h2>
      </header>
      <div className="settings-row">
        <div>
          <h3>{t('exportBackup')}</h3>
          <p className="settings-description">{t('exportDescription')}</p>
        </div>
        <Button variant="outline" onClick={exportBackup}>{t('exportJson')}</Button>
      </div>
      <div className="settings-row">
        <div>
          <h3>{t('restoreBackup')}</h3>
          <p className="settings-description">{t('restoreDescription')}</p>
        </div>
        <Button ref={importButton} variant="outline" onClick={() => fileInput.current?.click()}>
          {t('importJson')}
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
          {backup.kind === 'error' && <p role="alert">{t(backup.error.key, backup.error.values)}</p>}
          {backup.kind === 'reading' && <p role="status">{t('readingBackup')}</p>}
          {backup.kind === 'imported' && <p role="status">{t('imported', { count: backup.count })}</p>}
          {backup.kind === 'ready' && (
            <>
              <p role="status">
                <strong>{backup.name}</strong>{' '}
                {t('backupCount', { count: backup.people.length })}{' '}
                {t('replaceWarning')}
              </p>
              <div className="settings-import-actions">
                <Button variant="outline" onClick={() => {
                  setBackup(null);
                  importButton.current?.focus();
                }}>{t('cancel')}</Button>
                <Button variant="danger" onClick={() => importBackup(backup.people)}>
                  {t('replaceGraph')}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
