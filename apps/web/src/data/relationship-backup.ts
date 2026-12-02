import { canLinkFamilyBranch, isKinshipType, isMeetingYear } from '../features/relationships/relationships.ts';
import type { MessageKey } from '../i18n/en';
import { createTranslator } from '../i18n/language.ts';
import type { MessageValues } from '../i18n/language';
import type { Person } from '../types/relationships';

const BACKUP_VERSION = 3;

type BackupErrorKey = Extract<MessageKey, `backupError${string}`>;

export class BackupError extends Error {
  readonly key: BackupErrorKey;
  readonly values: MessageValues | undefined;

  constructor(key: BackupErrorKey, values?: MessageValues) {
    super(createTranslator('en')(key, values));
    this.key = key;
    this.values = values;
  }
}

export function serializeBackup(people: readonly Person[]): string {
  return JSON.stringify({ version: BACKUP_VERSION, people }, null, 2) + '\n';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function parseBackup(text: string): Person[] {
  let backup: unknown;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new BackupError('backupErrorJson');
  }

  if (!isRecord(backup) || !Object.hasOwn(backup, 'version')) {
    throw new BackupError('backupErrorMissingVersion');
  }
  if (backup.version !== 1 && backup.version !== 2 && backup.version !== BACKUP_VERSION) {
    throw new BackupError('backupErrorVersion');
  }
  if (!Array.isArray(backup.people)) {
    throw new BackupError('backupErrorPeople');
  }

  const ids = new Set<string>();
  const parents = new Set<string>();
  const people = backup.people.map((value: unknown, index: number): Person => {
    const row = index + 1;
    if (!isRecord(value) || !isNonBlank(value.id) || !isNonBlank(value.displayName)) {
      throw new BackupError('backupErrorPerson', { row: row });
    }
    const { id, displayName, category, kinshipLabel, kinshipType, lineageViaId, meetingYear } = value;
    if (ids.has(id)) {
      throw new BackupError('backupErrorDuplicate', { row: row });
    }
    ids.add(id);

    if (category === 'relative') {
      if (meetingYear !== undefined) throw new BackupError('backupErrorRelativeYear', { row: row });
      if (kinshipLabel !== undefined && !isNonBlank(kinshipLabel)) {
        throw new BackupError('backupErrorKinshipLabel', { row: row });
      }
      if (kinshipType !== undefined && !isKinshipType(kinshipType)) {
        throw new BackupError('backupErrorKinshipType', { row: row });
      }
      if (lineageViaId !== undefined && !isNonBlank(lineageViaId)) {
        throw new BackupError('backupErrorBranchId', { row: row });
      }
      if (kinshipType === 'Father' || kinshipType === 'Mother') {
        if (parents.has(kinshipType)) throw new BackupError(kinshipType === 'Father' ? 'backupErrorFather' : 'backupErrorMother');
        parents.add(kinshipType);
      }
      return {
        id, displayName, category,
        ...(kinshipLabel === undefined ? {} : { kinshipLabel }),
        ...(kinshipType === undefined ? {} : { kinshipType }),
        ...(lineageViaId === undefined ? {} : { lineageViaId }),
      };
    }
    if (category !== 'friend' && category !== 'acquaintance') {
      throw new BackupError('backupErrorCategory', { row: row });
    }
    if (kinshipLabel !== undefined || kinshipType !== undefined) {
      throw new BackupError('backupErrorSocialKinship', { row: row });
    }
    if (lineageViaId !== undefined) throw new BackupError('backupErrorSocialBranch', { row: row });
    if (meetingYear !== undefined && !isMeetingYear(meetingYear)) {
      throw new BackupError('backupErrorYear', { row: row });
    }
    return { id, displayName, category, ...(meetingYear === undefined ? {} : { meetingYear }) };
  });
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const [index, person] of people.entries()) {
    if (person.lineageViaId === undefined) continue;
    const via = byId.get(person.lineageViaId);
    if (!via || !canLinkFamilyBranch(person, via)) {
      throw new BackupError('backupErrorBranch', { row: index + 1 });
    }
  }
  return people;
}
