import { useRef, useState } from 'react';

import { Button } from '../../controls/button';
import { BackupError, parseBackup, serializeBackup } from '../../data/relationship-backup';
import { desktopVersion, openDesktopBackup, saveDesktopBackup } from '../../data/platform-storage';
import { restorePeople, useRelationshipStore } from '../../data/relationship-store';
import { useTranslation } from '../../i18n/context';
import type { Person } from '../../types/relationships';

type ImportState =
  | { kind: 'reading' }
  | { kind: 'exported' }
  | { kind: 'error'; error: BackupError }
  | { kind: 'ready'; name: string; people: Person[] }
  | { kind: 'imported'; count: number };

function downloadBackup(content: string) {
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
  const [busy, setBusy] = useState(false);
  const desktop = desktopVersion() !== undefined;

  async function readBackup(read: () => Promise<{ name: string; contents: string } | null>) {
    setBusy(true);
    setBackup({ kind: 'reading' });
    try {
      const file = await read().catch(() => { throw new BackupError('backupErrorRead'); });
      setBackup(file ? { kind: 'ready', name: file.name, people: parseBackup(file.contents.replace(/^\uFEFF/, '')) } : backup);
    } catch (failure) {
      setBackup({ kind: 'error', error: failure instanceof BackupError ? failure : new BackupError('backupErrorUnknown') });
    } finally {
      setBusy(false);
    }
  }

  async function exportBackup() {
    const content = serializeBackup(useRelationshipStore.getState().people);
    if (!desktop) {
      downloadBackup(content);
      return;
    }
    setBusy(true);
    try {
      if (await saveDesktopBackup(content)) setBackup({ kind: 'exported' });
    } catch {
      setBackup({ kind: 'error', error: new BackupError('backupErrorWrite') });
    } finally {
      setBusy(false);
    }
  }

  async function importBackup(people: Person[]) {
    setBusy(true);
    try {
      await restorePeople(people);
      setBackup({ kind: 'imported', count: people.length });
    } catch {
      setBackup({ kind: 'error', error: new BackupError('backupErrorWrite') });
    } finally {
      setBusy(false);
      requestAnimationFrame(() => importButton.current?.focus());
    }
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
        <Button variant="outline" disabled={busy} onClick={() => void exportBackup()}>{t('exportJson')}</Button>
      </div>
      <div className="settings-row">
        <div>
          <h3>{t('restoreBackup')}</h3>
          <p className="settings-description">{t('restoreDescription')}</p>
        </div>
        <Button ref={importButton} variant="outline" disabled={busy} onClick={() => {
          if (desktop) void readBackup(openDesktopBackup);
          else fileInput.current?.click();
        }}>
          {t('importJson')}
        </Button>
        {desktop ? null : <input
          ref={fileInput}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void readBackup(async () => ({ name: file.name, contents: await file.text() }));
          }}
        />}
      </div>
      {backup && (
        <div className="settings-import">
          {backup.kind === 'error' && <p role="alert">{t(backup.error.key, backup.error.values)}</p>}
          {backup.kind === 'reading' && <p role="status">{t('readingBackup')}</p>}
          {backup.kind === 'exported' && <p role="status">{t('exportedBackup')}</p>}
          {backup.kind === 'imported' && <p role="status">{t('imported', { count: backup.count })}</p>}
          {backup.kind === 'ready' && (
            <>
              <p role="status">
                <strong>{backup.name}</strong>{' '}
                {t('backupCount', { count: backup.people.length })}{' '}
                {t('replaceWarning')}
              </p>
              <div className="settings-import-actions">
                <Button variant="outline" disabled={busy} onClick={() => {
                  setBackup(null);
                  importButton.current?.focus();
                }}>{t('cancel')}</Button>
                <Button variant="danger" disabled={busy} onClick={() => void importBackup(backup.people)}>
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
