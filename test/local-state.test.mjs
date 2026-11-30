import assert from 'node:assert/strict';
import test from 'node:test';

import { parseBackup, serializeBackup } from '../src/relationship-backup.ts';
import { applySystemTheme } from '../src/system-theme.ts';

test('persists a confirmed replacement and keeps it after a rejected import', async () => {
  const values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  };
  const { useRelationshipStore } = await import('../src/relationship-store.ts?profile=1');
  const getState = useRelationshipStore.getState;
  getState().addPerson({ displayName: 'Existing', category: 'friend' });

  const replacement = [
    { id: 'imported', displayName: 'Alex', category: 'relative', kinshipLabel: 'Cousin' },
  ];
  getState().replacePeople(parseBackup(serializeBackup(replacement)));
  assert.deepEqual(getState().people, replacement);

  assert.throws(() => getState().replacePeople(parseBackup('{"version":2}')));
  assert.deepEqual(getState().people, replacement);

  const reopened = await import('../src/relationship-store.ts?profile=2');
  assert.deepEqual(reopened.useRelationshipStore.getState().people, replacement);
});

test('applies system theme on launch and responds to live changes', () => {
  const classes = new Set();
  const preference = new EventTarget();
  preference.matches = true;
  globalThis.window = {
    matchMedia: (query) => {
      assert.equal(query, '(prefers-color-scheme: dark)');
      return preference;
    },
  };
  globalThis.document = {
    documentElement: {
      classList: {
        toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
      },
    },
  };

  const stop = applySystemTheme();
  assert.deepEqual([...classes], ['dark']);
  preference.matches = false;
  preference.dispatchEvent(new Event('change'));
  assert.deepEqual([...classes], ['light']);
  stop();
  preference.matches = true;
  preference.dispatchEvent(new Event('change'));
  assert.deepEqual([...classes], ['light']);
});
