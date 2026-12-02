import assert from 'node:assert/strict';
import test from 'node:test';

import { BackupError, parseBackup } from '../src/data/relationship-backup.ts';
import { createTranslator, readLanguage, saveLanguage } from '../src/i18n/language.ts';
import { KINSHIP_TYPES } from '../src/features/relationships/options.ts';

test('uses the browser language until the user saves a preference', () => {
  const values = new Map();
  globalThis.window = {
    navigator: { language: 'ru-RU' },
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  };
  assert.equal(readLanguage(), 'ru');
  saveLanguage('en');
  assert.equal(readLanguage(), 'en');
  saveLanguage('ru');
  window.navigator.language = 'en-US';
  assert.equal(readLanguage(), 'ru');
});

test('translates kinship labels and backup errors without changing identifiers', () => {
  const translate = createTranslator('ru');
  for (const type of KINSHIP_TYPES) {
    assert.match(translate(type), /\p{Script=Cyrillic}/u);
  }
  assert.throws(() => parseBackup('{"version":3,"people":[{}]}'), (error) => {
    assert.ok(error instanceof BackupError);
    assert.equal(error.key, 'backupErrorPerson');
    assert.match(translate(error.key, error.values), /\p{Script=Cyrillic}/u);
    assert.match(translate(error.key, error.values), /1/);
    return true;
  });
  assert.equal(parseBackup('{"version":3,"people":[{"id":"one","displayName":"Alex","category":"relative","kinshipType":"Father"}]}')[0].kinshipType, 'Father');
});
