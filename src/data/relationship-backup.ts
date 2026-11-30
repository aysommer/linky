import { canLinkFamilyBranch, isKinshipType, isMeetingYear } from '../features/relationships/relationships.ts';
import type { Person } from '../types/relationships';

const BACKUP_VERSION = 3;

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
    throw new Error('This file is not valid JSON. Choose a Linky backup file.');
  }

  if (!isRecord(backup) || !Object.hasOwn(backup, 'version')) {
    throw new Error('The backup is missing its version. Choose a Linky backup file.');
  }
  if (backup.version !== 1 && backup.version !== 2 && backup.version !== BACKUP_VERSION) {
    throw new Error('This backup version is unsupported. Choose a version 1, 2, or 3 backup.');
  }
  if (!Array.isArray(backup.people)) {
    throw new Error('The backup must contain a people array.');
  }

  const ids = new Set<string>();
  const parents = new Set<string>();
  const people = backup.people.map((value: unknown, index: number): Person => {
    const row = `Person ${index + 1}`;
    if (!isRecord(value) || !isNonBlank(value.id) || !isNonBlank(value.displayName)) {
      throw new Error(`${row} must have a non-empty ID and display name.`);
    }
    const { id, displayName, category, kinshipLabel, kinshipType, lineageViaId, meetingYear } = value;
    if (ids.has(id)) {
      throw new Error(`${row} has a duplicate ID. Each person must have a unique ID.`);
    }
    ids.add(id);

    if (category === 'relative') {
      if (meetingYear !== undefined) throw new Error(`${row} is a relative and cannot have a meeting year.`);
      if (kinshipLabel !== undefined && !isNonBlank(kinshipLabel)) {
        throw new Error(`${row} has an invalid kinship label. Provide text or omit the label.`);
      }
      if (kinshipType !== undefined && !isKinshipType(kinshipType)) {
        throw new Error(`${row} has an invalid kinship type. Choose a type from Linky.`);
      }
      if (lineageViaId !== undefined && !isNonBlank(lineageViaId)) {
        throw new Error(`${row} has an invalid family branch ID.`);
      }
      if (kinshipType === 'Father' || kinshipType === 'Mother') {
        if (parents.has(kinshipType)) throw new Error(`The backup contains more than one ${kinshipType.toLowerCase()}.`);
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
      throw new Error(`${row} must be a relative, friend, or acquaintance.`);
    }
    if (kinshipLabel !== undefined || kinshipType !== undefined) {
      throw new Error(`${row} has a kinship label. Only relatives can have one.`);
    }
    if (lineageViaId !== undefined) throw new Error(`${row} is not a relative and cannot have a family branch.`);
    if (meetingYear !== undefined && !isMeetingYear(meetingYear)) {
      throw new Error(`${row} has an invalid meeting year. Enter a four-digit year up to the current year.`);
    }
    return { id, displayName, category, ...(meetingYear === undefined ? {} : { meetingYear }) };
  });
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const [index, person] of people.entries()) {
    if (person.lineageViaId === undefined) continue;
    const via = byId.get(person.lineageViaId);
    if (!via || !canLinkFamilyBranch(person, via)) {
      throw new Error(`Person ${index + 1} has an invalid family branch. Choose a relative in the intervening generation.`);
    }
  }
  return people;
}
